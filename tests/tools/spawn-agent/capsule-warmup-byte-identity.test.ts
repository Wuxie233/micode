import { afterEach, describe, expect, it } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { PluginInput } from "@opencode-ai/plugin";

import { createCapsuleToken, hashText, renderCapsuleDocument } from "@/agents/context-capsule/format";
import { DEFAULT_CONTEXT_CAPSULE_DIRECTORY } from "@/agents/context-capsule/store";
import type { ContextCapsuleFrontmatter, ContextCapsuleRef } from "@/agents/context-capsule/types";
import { type ResolvedTaskCapsule, resolveTaskCapsule } from "@/tools/spawn-agent/tool";
import type { AgentTask } from "@/tools/spawn-agent-args";

const CAPSULE_BODY = [
  "# Context Capsule",
  "",
  "Confirmed facts:",
  "- ref-only and inline content should hydrate to one byte-identical capsule body.",
  "",
  "```src/tools/spawn-agent/tool.ts",
  "export const warmupByteIdentity = true;",
  "```",
].join("\n");

const REF_ONLY_TASK_COUNT = 8;

let tempRoots: string[] = [];

function capsuleFrontmatter(worktree: string): ContextCapsuleFrontmatter {
  return {
    lifecycle_issue: 112,
    branch: "issue-112-context-capsule-ref",
    head_sha: "abc123",
    worktree,
    created_at: "2026-05-21T00:00:00.000Z",
    source_files: ["src/tools/spawn-agent/tool.ts"],
    source_hashes: { "src/tools/spawn-agent/tool.ts": "tool-hash" },
    conversation_anchor: null,
    generated_by: null,
    dispatch_kind: null,
    parent_capsule: null,
  };
}

function createFixture(): { ctx: PluginInput; capsule: ContextCapsuleRef } {
  const root = mkdtempSync(join(tmpdir(), "micode-capsule-byte-identity-"));
  tempRoots.push(root);

  const store = join(root, DEFAULT_CONTEXT_CAPSULE_DIRECTORY);
  mkdirSync(store, { recursive: true });

  const frontmatter = capsuleFrontmatter(root);
  const document = renderCapsuleDocument(frontmatter, CAPSULE_BODY);
  const capsule = {
    path: join(store, "byte-identity.md"),
    sha: hashText(document),
    token: createCapsuleToken(frontmatter),
    content: document,
  };
  writeFileSync(capsule.path, document);

  return { ctx: { directory: root } as never, capsule };
}

function task(index: number, capsule: ContextCapsuleRef): AgentTask {
  return {
    agent: "codebase-analyzer",
    prompt: `inspect task ${index}`,
    description: `task ${index}`,
    contextCapsule: capsule,
  };
}

function refOnly(capsule: ContextCapsuleRef): ContextCapsuleRef {
  return { ...capsule, content: "" };
}

function expectResolved(result: ResolvedTaskCapsule): NonNullable<AgentTask["contextCapsule"]> {
  expect(result.ok).toBe(true);
  if (!result.ok) throw new Error(result.message);
  expect(result.contextCapsule).not.toBeNull();
  if (result.contextCapsule === null) throw new Error("expected a resolved context capsule");
  return result.contextCapsule;
}

afterEach(() => {
  for (const root of tempRoots) rmSync(root, { recursive: true, force: true });
  tempRoots = [];
});

describe("spawn-agent capsule warmup — byte identity after ref resolution", () => {
  it("resolves ref-only and inline tasks for the same capsule to identical fields", async () => {
    const { ctx, capsule } = createFixture();

    const refResolved = await resolveTaskCapsule(ctx, task(1, refOnly(capsule)));
    const inlineResolved = await resolveTaskCapsule(ctx, task(2, capsule));

    expect(refResolved.ok && refResolved.source).toBe("ref");
    expect(inlineResolved.ok && inlineResolved.source).toBe("legacy");
    expect(expectResolved(refResolved)).toEqual(expectResolved(inlineResolved));
  });

  it("resolves N ref-only tasks for the same capsule to identical fields", async () => {
    const { ctx, capsule } = createFixture();
    const refCapsule = refOnly(capsule);

    const resolved = await Promise.all(
      Array.from({ length: REF_ONLY_TASK_COUNT }, (_, index) => resolveTaskCapsule(ctx, task(index, refCapsule))),
    );

    for (const result of resolved) expect(result.ok && result.source).toBe("ref");
    const capsules = resolved.map(expectResolved);
    expect(capsules).toHaveLength(REF_ONLY_TASK_COUNT);
    expect(capsules).toEqual(Array.from({ length: REF_ONLY_TASK_COUNT }, () => capsules[0]));
  });
});
