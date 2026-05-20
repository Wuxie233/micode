import { afterEach, beforeEach, describe, expect, it, mock, spyOn } from "bun:test";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { PluginInput } from "@opencode-ai/plugin";

import { createCapsuleToken, hashText, renderCapsuleDocument } from "@/agents/context-capsule/format";
import { DEFAULT_CONTEXT_CAPSULE_DIRECTORY } from "@/agents/context-capsule/store";
import type { ContextCapsuleFrontmatter } from "@/agents/context-capsule/types";
import { createPreservedRegistry } from "@/tools/spawn-agent/registry";
import { createSpawnSessionRegistry } from "@/tools/spawn-agent/spawn-session-registry";
import { createSpawnAgentTool, resolveTaskCapsule } from "@/tools/spawn-agent/tool";
import { SPAWN_OUTCOMES } from "@/tools/spawn-agent/types";
import { VERIFIER_CONFIDENCE, VERIFIER_DECISIONS } from "@/tools/spawn-agent/verifier-types";

const SESSION_ID = "session_1";
const DIRECTORY = "/tmp/repo";
const AGENT = "codebase-analyzer";
const PROMPT = "inspect the code";
const DESCRIPTION = "Inspect code";
const TASK_ERROR_OUTPUT = "TEST FAILED keep this session resumable";
const SUCCESS_OUTPUT = "all done";
const NARRATIVE_OUTPUT = "The string TEST FAILED appears in docs, but the task completed.";
const NARRATIVE_MARKER_OUTPUT = "All passed. Reviewer would print 'TEST FAILED' if anything broke.";
const FINAL_MARKER_OUTPUT = "Logs:\nTEST FAILED\n";
const REVIEW_CHANGES_OUTPUT = "Reviewed task 2.3.\nCHANGES REQUESTED: rename foo to bar.";
const HARD_FAILURE_MESSAGE = "provider rejected session";
const PARENT_SESSION_ID = "parent-session";
const CONFLICT_SESSION_ID = "session_conflict";
const REVIEWER_AGENT = "reviewer";
const REVIEW_DESCRIPTION = "审查 2.3";
const IMPLEMENTER_AGENT = "implementer-backend";
const IMPLEMENT_DESCRIPTION = "实现 2.3";
const RUN_ID = "executor-issue-18";
const TASK_ID = "task-3.1";
const MAX_RESUMES = 2;
const TTL_HOURS = 1;
const TASK = { agent: AGENT, prompt: PROMPT, description: DESCRIPTION } as const;
const EXPLICIT_TASK = {
  agent: AGENT,
  prompt: `<spawn-meta task-id="${TASK_ID}" run-id="${RUN_ID}" generation="2" />\n${PROMPT}`,
  description: DESCRIPTION,
} as const;

function capsuleFrontmatter(overrides: Partial<ContextCapsuleFrontmatter> = {}): ContextCapsuleFrontmatter {
  return {
    lifecycle_issue: 112,
    branch: "issue-112-context-capsule-ref",
    head_sha: "abc123",
    worktree: DIRECTORY,
    created_at: "2026-05-21T00:00:00.000Z",
    source_files: ["src/tools/spawn-agent/tool.ts"],
    source_hashes: { "src/tools/spawn-agent/tool.ts": "tool-hash" },
    conversation_anchor: null,
    generated_by: null,
    dispatch_kind: null,
    parent_capsule: null,
    ...overrides,
  };
}

interface CreateRequest {
  readonly body: { readonly title?: string };
  readonly query: { readonly directory: string };
}

interface DeleteRequest {
  readonly path: { readonly id: string };
  readonly query: { readonly directory: string };
}

const createRegistry = () => createPreservedRegistry({ maxResumes: MAX_RESUMES, ttlHours: TTL_HOURS });
const createSpawnRegistry = () =>
  createSpawnSessionRegistry({ maxResumes: MAX_RESUMES, ttlHours: TTL_HOURS, runningTtlMs: 60_000 });

function createSessionError(message: string, sessionId: string): Error & { readonly sessionId: string } {
  return Object.assign(new Error(message), { sessionId });
}

function createCtx(output: string, deleteSession: ReturnType<typeof mock>): PluginInput {
  const create = mock(async () => ({ data: { id: SESSION_ID } }));
  const prompt = mock(async () => ({}));
  const update = mock(async () => ({}));
  const messages = mock(async () => ({
    data: [
      {
        info: { role: "assistant" },
        parts: [{ type: "text", text: output }],
      },
    ],
  }));

  return {
    client: { session: { create, prompt, messages, update, delete: deleteSession } },
    directory: DIRECTORY,
  } as never;
}

function createAssistantMessages(output: string) {
  return {
    data: [
      {
        info: { role: "assistant" },
        parts: [{ type: "text", text: output }],
      },
    ],
  };
}

function createEmptyThenFilledMessages(output: string): ReturnType<typeof mock> {
  let calls = 0;
  return mock(async () => {
    calls += 1;
    return createAssistantMessages(calls === 1 ? "" : output);
  });
}

function createAlwaysEmptyMessages(): ReturnType<typeof mock> {
  return mock(async () => createAssistantMessages(""));
}

function createCtxWithMessages(messages: ReturnType<typeof mock>, deleteSession: ReturnType<typeof mock>): PluginInput {
  const create = mock(async () => ({ data: { id: SESSION_ID } }));
  const prompt = mock(async () => ({}));
  const update = mock(async () => ({}));

  return {
    client: { session: { create, prompt, messages, update, delete: deleteSession } },
    directory: DIRECTORY,
  } as never;
}

describe("spawn-agent tool internal sessions", () => {
  let consoleLogSpy: ReturnType<typeof spyOn>;

  beforeEach(() => {
    consoleLogSpy = spyOn(console, "log").mockImplementation(() => {});
  });

  afterEach(() => {
    consoleLogSpy.mockRestore();
  });

  it("maps capsule ref resolver failures before prompt assembly", async () => {
    const ctx = createCtx(
      SUCCESS_OUTPUT,
      mock(async () => ({})),
    );

    const result = await resolveTaskCapsule(ctx, {
      ...TASK,
      contextCapsule: {
        path: join(DEFAULT_CONTEXT_CAPSULE_DIRECTORY, "missing.md"),
        sha: "missing-sha",
        token: "missing-token",
        content: "",
      },
    });

    expect(result).toEqual({
      ok: false,
      message: `capsule ref resolve failed: capsule_file_missing (Capsule file does not exist: ${join(
        DIRECTORY,
        DEFAULT_CONTEXT_CAPSULE_DIRECTORY,
        "missing.md",
      )})`,
    });
    expect(ctx.client.session.create.mock.calls).toHaveLength(0);
    expect(ctx.client.session.prompt.mock.calls).toHaveLength(0);
  });

  it("maps capsule spawn-time guard failures before prompt assembly", async () => {
    const store = join(DIRECTORY, DEFAULT_CONTEXT_CAPSULE_DIRECTORY);
    const path = join(store, "secret.md");
    const fm = capsuleFrontmatter();
    const document = renderCapsuleDocument(fm, "Authorization: Bearer abc123");
    mkdirSync(store, { recursive: true });
    writeFileSync(path, document);
    try {
      const result = await resolveTaskCapsule(
        createCtx(
          SUCCESS_OUTPUT,
          mock(async () => ({})),
        ),
        {
          ...TASK,
          contextCapsule: { path, sha: hashText(document), token: createCapsuleToken(fm), content: "" },
        },
      );

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.message).toContain("capsule spawn-time guard failed: secret_detected");
        expect(result.message).toContain("authorization_header");
      }
    } finally {
      rmSync(store, { force: true, recursive: true });
    }
  });

  it("creates production sessions with running titles and retries delete on success", async () => {
    let deleteAttempts = 0;
    const deleteSession = mock(async () => {
      deleteAttempts += 1;
      if (deleteAttempts === 1) throw new Error("temporary delete failure");
      return {};
    });
    const ctx = createCtx(SUCCESS_OUTPUT, deleteSession);
    const registry = createRegistry();
    const tool = createSpawnAgentTool(ctx, { registry });

    const output = await tool.execute({ agents: [TASK] }, { metadata: () => {} } as never);

    const createCall = ctx.client.session.create.mock.calls[0]?.[0] as CreateRequest | undefined;
    expect(output).toContain(SUCCESS_OUTPUT);
    expect(createCall?.body.title).toBe("执行中: Inspect code");
    expect(deleteSession).toHaveBeenCalledTimes(2);
    expect(ctx.client.session.update.mock.calls).toHaveLength(0);
    expect(registry.size()).toBe(0);
  });

  it("recovers when the first assistant read is empty and a reread has output", async () => {
    const deleteSession = mock(async () => ({}));
    const messages = createEmptyThenFilledMessages(SUCCESS_OUTPUT);
    const ctx = createCtxWithMessages(messages, deleteSession);
    const registry = createRegistry();
    const tool = createSpawnAgentTool(ctx, { registry });

    const output = await tool.execute({ agents: [TASK] }, { metadata: () => {} } as never);

    expect(output).toContain(SPAWN_OUTCOMES.SUCCESS);
    expect(output).toContain(SUCCESS_OUTPUT);
    expect(messages.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it("returns hard_failure when assistant output stays empty after rereads", async () => {
    const deleteSession = mock(async () => ({}));
    const messages = createAlwaysEmptyMessages();
    const ctx = createCtxWithMessages(messages, deleteSession);
    const registry = createRegistry();
    const tool = createSpawnAgentTool(ctx, { registry });

    const output = await tool.execute({ agents: [TASK] }, { metadata: () => {} } as never);

    expect(output).toContain(SPAWN_OUTCOMES.HARD_FAILURE);
    expect(output).toContain("empty assistant output after");
    expect(output).not.toContain("empty response");
    expect(messages.mock.calls).toHaveLength(3);
  });

  it("deletes task_error sessions without preserving them", async () => {
    const deleteSession = mock(async () => ({}));
    const ctx = createCtx(TASK_ERROR_OUTPUT, deleteSession);
    const registry = createRegistry();
    const tool = createSpawnAgentTool(ctx, { registry });

    const output = await tool.execute({ agents: [TASK] }, { metadata: () => {} } as never);

    expect(output).toContain(TASK_ERROR_OUTPUT);
    expect(output).not.toContain("SessionID");
    expect(output).not.toContain(SESSION_ID);
    expect(deleteSession).toHaveBeenCalled();
    expect(ctx.client.session.update.mock.calls).toHaveLength(0);
    expect(registry.get(SESSION_ID)).toBeNull();
  });

  it("emits review_changes_requested for reviewer CHANGES REQUESTED without failure outcomes", async () => {
    const deleteSession = mock(async () => ({}));
    const ctx = createCtx(REVIEW_CHANGES_OUTPUT, deleteSession);
    const registry = createRegistry();
    const spawnRegistry = createSpawnRegistry();
    const tool = createSpawnAgentTool(ctx, { registry, spawnRegistry });

    const output = await tool.execute(
      { agents: [{ agent: REVIEWER_AGENT, prompt: "review 2.3", description: REVIEW_DESCRIPTION }] },
      { metadata: () => {}, sessionID: PARENT_SESSION_ID } as never,
    );

    expect(output).toContain(SPAWN_OUTCOMES.REVIEW_CHANGES_REQUESTED);
    expect(output).toContain("CHANGES REQUESTED");
    expect(output).not.toContain("**Outcome**: task_error");
    expect(output).not.toContain("**Outcome**: hard_failure");
    expect(registry.size()).toBe(0);
  });

  it("deletes reviewer CHANGES REQUESTED sessions without retitling or preserving them", async () => {
    const deleteSession = mock(async () => ({}));
    const ctx = createCtx(REVIEW_CHANGES_OUTPUT, deleteSession);
    const registry = createRegistry();
    const spawnRegistry = createSpawnRegistry();
    const tool = createSpawnAgentTool(ctx, { registry, spawnRegistry });

    await tool.execute({ agents: [{ agent: REVIEWER_AGENT, prompt: "review 2.3", description: REVIEW_DESCRIPTION }] }, {
      metadata: () => {},
      sessionID: PARENT_SESSION_ID,
    } as never);

    expect(ctx.client.session.update.mock.calls).toHaveLength(0);
    expect(spawnRegistry.size()).toBe(0);
    expect(spawnRegistry.get(SESSION_ID)).toBeNull();
    expect(deleteSession).toHaveBeenCalled();
  });

  it("deletes implementer CHANGES REQUESTED task_error sessions without preserving them", async () => {
    const deleteSession = mock(async () => ({}));
    const ctx = createCtx(REVIEW_CHANGES_OUTPUT, deleteSession);
    const registry = createRegistry();
    const tool = createSpawnAgentTool(ctx, { registry });

    await tool.execute(
      { agents: [{ agent: IMPLEMENTER_AGENT, prompt: "do task", description: IMPLEMENT_DESCRIPTION }] },
      { metadata: () => {} } as never,
    );

    expect(ctx.client.session.update.mock.calls).toHaveLength(0);
    expect(registry.get(SESSION_ID)).toBeNull();
    expect(deleteSession).toHaveBeenCalled();
  });

  it("blocks duplicate generations before creating a session", async () => {
    const deleteSession = mock(async () => ({}));
    const ctx = createCtx(SUCCESS_OUTPUT, deleteSession);
    const registry = createRegistry();
    const spawnRegistry = createSpawnRegistry();
    const runSession = mock(async () => ({ sessionId: SESSION_ID, output: SUCCESS_OUTPUT }));

    spawnRegistry.registerRunning({
      sessionId: CONFLICT_SESSION_ID,
      agent: AGENT,
      description: DESCRIPTION,
      ownerSessionId: PARENT_SESSION_ID,
      runId: RUN_ID,
      generation: 1,
      taskIdentity: TASK_ID,
    });

    const tool = createSpawnAgentTool(ctx, { registry, spawnRegistry, executeAgentSession: runSession });

    const output = await tool.execute({ agents: [EXPLICIT_TASK] }, {
      metadata: () => {},
      sessionID: PARENT_SESSION_ID,
    } as never);

    expect(output).toContain(SPAWN_OUTCOMES.BLOCKED);
    expect(output).toContain("Generation fence");
    expect(output).toContain(CONFLICT_SESSION_ID);
    expect(output).toContain("fence=duplicate_running");
    expect(runSession).not.toHaveBeenCalled();
    expect(ctx.client.session.create.mock.calls).toHaveLength(0);
  });

  it("does not preserve a session whose marker is narrative and verifier says narrative", async () => {
    const deleteSession = mock(async () => ({}));
    const ctx = createCtx(SUCCESS_OUTPUT, deleteSession);
    const registry = createRegistry();
    const spawnRegistry = createSpawnRegistry();
    const verifier = mock(async () => ({
      decision: VERIFIER_DECISIONS.NARRATIVE,
      confidence: VERIFIER_CONFIDENCE.HIGH,
      reason: "narrative",
    }));
    const runSession = mock(async () => ({ sessionId: SESSION_ID, output: NARRATIVE_MARKER_OUTPUT }));
    const tool = createSpawnAgentTool(ctx, { registry, spawnRegistry, verifier, executeAgentSession: runSession });

    const output = await tool.execute({ agents: [EXPLICIT_TASK] }, {
      metadata: () => {},
      sessionID: PARENT_SESSION_ID,
    } as never);

    expect(output).toContain(NARRATIVE_MARKER_OUTPUT);
    expect(output).toContain("verifier=narrative");
    expect(output).not.toContain("Resume count");
    expect(deleteSession).toHaveBeenCalled();
    expect(registry.size()).toBe(0);
    expect(spawnRegistry.listPreserved()).toHaveLength(0);
  });

  it("deletes a session when marker is final without verifier consultation", async () => {
    const deleteSession = mock(async () => ({}));
    const ctx = createCtx(SUCCESS_OUTPUT, deleteSession);
    const registry = createRegistry();
    const spawnRegistry = createSpawnRegistry();
    const verifier = mock(async () => ({
      decision: VERIFIER_DECISIONS.NARRATIVE,
      confidence: VERIFIER_CONFIDENCE.HIGH,
      reason: "would be ignored for final markers",
    }));
    const runSession = mock(async () => ({ sessionId: SESSION_ID, output: FINAL_MARKER_OUTPUT }));
    const tool = createSpawnAgentTool(ctx, { registry, spawnRegistry, verifier, executeAgentSession: runSession });

    const output = await tool.execute({ agents: [EXPLICIT_TASK] }, {
      metadata: () => {},
      sessionID: PARENT_SESSION_ID,
    } as never);

    expect(output).toContain(SPAWN_OUTCOMES.TASK_ERROR);
    expect(output).toContain(FINAL_MARKER_OUTPUT);
    expect(verifier).not.toHaveBeenCalled();
    expect(output).not.toContain("SessionID");
    expect(deleteSession).toHaveBeenCalled();
    expect(spawnRegistry.listPreserved()).toHaveLength(0);
    expect(spawnRegistry.size()).toBe(0);
  });

  it("uses verifier narrative verdicts to clean up ambiguous marker sessions", async () => {
    const deleteSession = mock(async () => ({}));
    const ctx = createCtx(NARRATIVE_OUTPUT, deleteSession);
    const registry = createRegistry();
    const spawnRegistry = createSpawnRegistry();
    const verifier = mock(async () => ({
      decision: VERIFIER_DECISIONS.NARRATIVE,
      confidence: VERIFIER_CONFIDENCE.HIGH,
      reason: "marker is quoted as documentation",
    }));
    const tool = createSpawnAgentTool(ctx, { registry, spawnRegistry, verifier });

    const output = await tool.execute({ agents: [TASK] }, { metadata: () => {} } as never);

    expect(output).toContain(NARRATIVE_OUTPUT);
    expect(output).toContain("verifier=narrative");
    expect(deleteSession).toHaveBeenCalled();
    expect(ctx.client.session.update.mock.calls).toHaveLength(0);
    expect(registry.size()).toBe(0);
    expect(spawnRegistry.size()).toBe(0);
  });

  it("uses verifier final verdicts to return task_error and delete sessions", async () => {
    const deleteSession = mock(async () => ({}));
    const ctx = createCtx(NARRATIVE_OUTPUT, deleteSession);
    const registry = createRegistry();
    const spawnRegistry = createSpawnRegistry();
    const verifier = mock(async () => ({
      decision: VERIFIER_DECISIONS.FINAL,
      confidence: VERIFIER_CONFIDENCE.HIGH,
      reason: "marker is the final status",
    }));
    const tool = createSpawnAgentTool(ctx, { registry, spawnRegistry, verifier });

    const output = await tool.execute({ agents: [TASK] }, { metadata: () => {} } as never);

    expect(output).toContain(SPAWN_OUTCOMES.TASK_ERROR);
    expect(output).toContain("verifier=final");
    expect(output).not.toContain("SessionID");
    expect(deleteSession).toHaveBeenCalled();
    expect(ctx.client.session.update.mock.calls).toHaveLength(0);
    expect(spawnRegistry.get(SESSION_ID)).toBeNull();
  });

  it("falls back to success and cleanup when verifier returns null", async () => {
    const deleteSession = mock(async () => ({}));
    const ctx = createCtx(NARRATIVE_OUTPUT, deleteSession);
    const registry = createRegistry();
    const spawnRegistry = createSpawnRegistry();
    const verifier = mock(async () => null);
    const tool = createSpawnAgentTool(ctx, { registry, spawnRegistry, verifier });

    const output = await tool.execute({ agents: [TASK] }, { metadata: () => {} } as never);

    expect(output).toContain(NARRATIVE_OUTPUT);
    expect(output).toContain("verifier=fallback");
    expect(verifier).toHaveBeenCalledTimes(1);
    const deleteCall = deleteSession.mock.calls[0]?.[0] as DeleteRequest | undefined;
    expect(deleteCall?.path.id).toBe(SESSION_ID);
    expect(ctx.client.session.update.mock.calls).toHaveLength(0);
    expect(registry.size()).toBe(0);
    expect(spawnRegistry.size()).toBe(0);
  });

  it("cleans up hard failures with session ids instead of preserving them", async () => {
    const deleteSession = mock(async () => ({}));
    const ctx = createCtx(SUCCESS_OUTPUT, deleteSession);
    const registry = createRegistry();
    const spawnRegistry = createSpawnRegistry();
    const runSession = mock(async () => {
      throw createSessionError(HARD_FAILURE_MESSAGE, SESSION_ID);
    });
    const tool = createSpawnAgentTool(ctx, { registry, spawnRegistry, executeAgentSession: runSession });

    const output = await tool.execute({ agents: [TASK] }, { metadata: () => {} } as never);

    expect(output).toContain(SPAWN_OUTCOMES.HARD_FAILURE);
    expect(output).toContain(HARD_FAILURE_MESSAGE);
    const deleteCall = deleteSession.mock.calls[0]?.[0] as DeleteRequest | undefined;
    expect(deleteCall?.path.id).toBe(SESSION_ID);
    expect(ctx.client.session.update.mock.calls).toHaveLength(0);
    expect(registry.size()).toBe(0);
    expect(spawnRegistry.size()).toBe(0);
  });

  it("uses the Chinese reviewer fallback for empty descriptions", async () => {
    const deleteSession = mock(async () => ({}));
    const ctx = createCtx(SUCCESS_OUTPUT, deleteSession);
    const registry = createRegistry();
    const tool = createSpawnAgentTool(ctx, { registry });

    await tool.execute({ agents: [{ agent: "reviewer", prompt: PROMPT, description: "" }] }, {
      metadata: () => {},
    } as never);

    const createCall = ctx.client.session.create.mock.calls[0]?.[0] as CreateRequest | undefined;
    expect(createCall?.body.title).toBe("执行中: 代码审查");
  });

  function createCtxWithTrailingToolCall(realText: string): PluginInput {
    const create = mock(async () => ({ data: { id: SESSION_ID } }));
    const prompt = mock(async () => ({}));
    const update = mock(async () => ({}));
    const deleteSession = mock(async () => ({}));
    const messages = mock(async () => ({
      data: [
        {
          info: { role: "assistant" },
          parts: [{ type: "text", text: realText }],
        },
        {
          info: { role: "assistant" },
          parts: [{ type: "tool_call" }],
        },
      ],
    }));

    return {
      client: { session: { create, prompt, messages, update, delete: deleteSession } },
      directory: DIRECTORY,
    } as never;
  }

  function createCtxWithTrailingWhitespace(realText: string): PluginInput {
    const create = mock(async () => ({ data: { id: SESSION_ID } }));
    const prompt = mock(async () => ({}));
    const update = mock(async () => ({}));
    const deleteSession = mock(async () => ({}));
    const messages = mock(async () => ({
      data: [
        {
          info: { role: "assistant" },
          parts: [{ type: "text", text: realText }],
        },
        {
          info: { role: "assistant" },
          parts: [{ type: "text", text: "   \n  " }],
        },
      ],
    }));

    return {
      client: { session: { create, prompt, messages, update, delete: deleteSession } },
      directory: DIRECTORY,
    } as never;
  }

  describe("spawn-agent reverse-scan extraction (issue #59)", () => {
    it("returns success with the prior assistant text when the last assistant is tool-call-only", async () => {
      const ctx = createCtxWithTrailingToolCall(SUCCESS_OUTPUT);
      const registry = createRegistry();
      const spawnRegistry = createSpawnRegistry();
      const tool = createSpawnAgentTool(ctx, { registry, spawnRegistry });

      const output = await tool.execute({ agents: [TASK] }, {
        metadata: () => {},
        sessionID: PARENT_SESSION_ID,
      } as never);

      expect(output).toContain(SPAWN_OUTCOMES.SUCCESS);
      expect(output).toContain(SUCCESS_OUTPUT);
      expect(ctx.client.session.messages.mock.calls).toHaveLength(1);
    });

    it("returns success with the prior assistant text when the last assistant is whitespace-only", async () => {
      const ctx = createCtxWithTrailingWhitespace(SUCCESS_OUTPUT);
      const registry = createRegistry();
      const spawnRegistry = createSpawnRegistry();
      const tool = createSpawnAgentTool(ctx, { registry, spawnRegistry });

      const output = await tool.execute({ agents: [TASK] }, {
        metadata: () => {},
        sessionID: PARENT_SESSION_ID,
      } as never);

      expect(output).toContain(SPAWN_OUTCOMES.SUCCESS);
      expect(output).toContain(SUCCESS_OUTPUT);
      expect(ctx.client.session.messages.mock.calls).toHaveLength(1);
    });

    it("still triggers the read-guard when all assistant messages are non-text", async () => {
      const create = mock(async () => ({ data: { id: SESSION_ID } }));
      const prompt = mock(async () => ({}));
      const update = mock(async () => ({}));
      const deleteSession = mock(async () => ({}));
      const messages = mock(async () => ({
        data: [
          {
            info: { role: "assistant" },
            parts: [{ type: "tool_call" }],
          },
        ],
      }));
      const ctx = {
        client: { session: { create, prompt, messages, update, delete: deleteSession } },
        directory: DIRECTORY,
      } as never;
      const registry = createRegistry();
      const spawnRegistry = createSpawnRegistry();
      const tool = createSpawnAgentTool(ctx, { registry, spawnRegistry });

      const output = await tool.execute({ agents: [TASK] }, {
        metadata: () => {},
        sessionID: PARENT_SESSION_ID,
      } as never);

      expect(output).toContain(SPAWN_OUTCOMES.HARD_FAILURE);
      expect(output).toContain("empty assistant output after");
      expect(messages.mock.calls.length).toBeGreaterThan(1);
    });
  });
});
