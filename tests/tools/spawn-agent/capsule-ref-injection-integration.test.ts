import { afterEach, describe, expect, it, mock } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { PluginInput } from "@opencode-ai/plugin";

import { createCapsuleToken, hashText, renderCapsuleDocument } from "@/agents/context-capsule/format";
import { applyContextCapsulePrefix } from "@/agents/context-capsule/injector";
import { DEFAULT_CONTEXT_CAPSULE_DIRECTORY } from "@/agents/context-capsule/store";
import type { ContextCapsuleFrontmatter, ContextCapsuleRef } from "@/agents/context-capsule/types";
import { createPreservedRegistry } from "@/tools/spawn-agent/registry";
import { createSpawnAgentTool, resolveTaskCapsule } from "@/tools/spawn-agent/tool";
import { SPAWN_OUTCOMES } from "@/tools/spawn-agent/types";
import type { AgentTask } from "@/tools/spawn-agent-args";

const AGENT = "codebase-analyzer";
const PROMPT = "inspect capsule behavior";
const DESCRIPTION = "Inspect capsule";
const SESSION_ID = "session_capsule_ref";
const SUCCESS_OUTPUT = "capsule worker done";
const BODY = ["# Capsule Body", "", "This body lives on disk and should be injected into the spawned prompt."].join(
  "\n",
);

const tempDirs: string[] = [];

function createTempWorkdir(): string {
  const directory = mkdtempSync(join(tmpdir(), "micode-capsule-ref-"));
  tempDirs.push(directory);
  return directory;
}

function capsuleFrontmatter(workdir: string): ContextCapsuleFrontmatter {
  return {
    lifecycle_issue: 112,
    branch: "issue-112-context-capsule-ref",
    head_sha: "abc123",
    worktree: workdir,
    created_at: "2026-05-21T00:00:00.000Z",
    source_files: ["src/tools/spawn-agent/tool.ts"],
    source_hashes: { "src/tools/spawn-agent/tool.ts": "tool-hash" },
    conversation_anchor: null,
    generated_by: null,
    dispatch_kind: null,
    parent_capsule: null,
  };
}

function writeCapsuleFixture(workdir = createTempWorkdir()): {
  readonly workdir: string;
  readonly relativePath: string;
  readonly absolutePath: string;
  readonly document: string;
  readonly refOnly: ContextCapsuleRef;
  readonly resolved: ContextCapsuleRef;
} {
  const relativePath = join(DEFAULT_CONTEXT_CAPSULE_DIRECTORY, "capsule-ref-injection.md");
  const absolutePath = join(workdir, relativePath);
  const frontmatter = capsuleFrontmatter(workdir);
  const document = renderCapsuleDocument(frontmatter, BODY);

  mkdirSync(join(workdir, DEFAULT_CONTEXT_CAPSULE_DIRECTORY), { recursive: true });
  writeFileSync(absolutePath, document);

  const sha = hashText(document);
  const token = createCapsuleToken(frontmatter);
  return {
    workdir,
    relativePath,
    absolutePath,
    document,
    refOnly: { path: relativePath, sha, token, content: "" },
    resolved: { path: absolutePath, sha, token, content: document },
  };
}

function task(contextCapsule?: AgentTask["contextCapsule"]): AgentTask {
  return {
    agent: AGENT,
    prompt: PROMPT,
    description: DESCRIPTION,
    ...(contextCapsule ? { contextCapsule } : {}),
  };
}

function createCtx(directory: string): PluginInput {
  const create = mock(async () => ({ data: { id: SESSION_ID } }));
  const prompt = mock(async () => ({}));
  const update = mock(async () => ({}));
  const deleteSession = mock(async () => ({}));
  const messages = mock(async () => ({
    data: [
      {
        info: { role: "assistant" },
        parts: [{ type: "text", text: SUCCESS_OUTPUT }],
      },
    ],
  }));

  return {
    client: { session: { create, prompt, messages, update, delete: deleteSession } },
    directory,
  } as never;
}

afterEach(() => {
  for (const directory of tempDirs.splice(0)) {
    rmSync(directory, { force: true, recursive: true });
  }
});

describe("spawn-agent capsule ref injection integration", () => {
  it("resolveTaskCapsule returns the on-disk body for ref-only capsules", async () => {
    const fixture = writeCapsuleFixture();
    const result = await resolveTaskCapsule(createCtx(fixture.workdir), task(fixture.refOnly));

    expect(result).toEqual({ ok: true, contextCapsule: fixture.resolved, source: "ref" });
  });

  it("resolveTaskCapsule returns null when a task has no capsule", async () => {
    const directory = createTempWorkdir();

    await expect(resolveTaskCapsule(createCtx(directory), task())).resolves.toEqual({
      ok: true,
      contextCapsule: null,
      source: "none",
    });
  });

  it("resolveTaskCapsule reports a bad sha before a worker session is spawned", async () => {
    const fixture = writeCapsuleFixture();
    const ctx = createCtx(fixture.workdir);
    const result = await resolveTaskCapsule(ctx, task({ ...fixture.refOnly, sha: "bad-sha" }));

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.message).toContain("capsule ref resolve failed: sha_mismatch");
      expect(result.message).toContain("expected bad-sha");
    }
    expect(ctx.client.session.create.mock.calls).toHaveLength(0);
    expect(ctx.client.session.prompt.mock.calls).toHaveLength(0);
  });

  it("injects the resolved on-disk capsule into the final spawned prompt", async () => {
    const fixture = writeCapsuleFixture();
    const ctx = createCtx(fixture.workdir);
    const tool = createSpawnAgentTool(ctx, { registry: createPreservedRegistry({ maxResumes: 2, ttlHours: 1 }) });

    const output = await tool.execute({ agents: [task(fixture.refOnly)] }, { metadata: () => {} } as never);

    expect(output).toContain(SPAWN_OUTCOMES.SUCCESS);
    expect(output).toContain(SUCCESS_OUTPUT);
    const promptCall = ctx.client.session.prompt.mock.calls[0]?.[0] as
      | { readonly body?: { readonly parts?: readonly { readonly text?: string }[] } }
      | undefined;
    expect(promptCall?.body?.parts?.[0]?.text).toBe(applyContextCapsulePrefix(PROMPT, fixture.resolved));
  });
});
