import { describe, expect, it } from "bun:test";
import { runWarmup, type WarmupRunnerDeps, type WarmupRunnerInput } from "@/agents/context-capsule/warmup/runner";
import { WARMUP_READY_INSTRUCTION } from "@/agents/context-capsule/warmup/types";

const FRESH_CAPSULE = {
  path: "thoughts/shared/context-capsules/x.md",
  sha: "sha-fresh-2",
  token: "tok-fresh-2",
  content: "minimal capsule body",
};

function depsStub(overrides: Partial<WarmupRunnerDeps> = {}): WarmupRunnerDeps {
  return {
    now: () => 1_000,
    createSession: async () => ({ sessionId: "warmup-session-1" }),
    deleteSession: async () => {},
    sendPrompt: async () => "READY",
    readCachedTokens: () => "unavailable",
    timeoutMs: 8000,
    sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
    ...overrides,
  };
}

function input(capsule = FRESH_CAPSULE): WarmupRunnerInput {
  return { capsule, model: { providerId: "wuxie-claude", modelId: "claude-opus-4-7" } };
}

describe("warmup runner — single best-effort upstream call", () => {
  it("returns outcome 'ready' when provider replies READY (case-insensitive trimmed first line)", async () => {
    const out = await runWarmup(input(), depsStub({ sendPrompt: async () => "  ready\n\nextra" }));
    expect(out.outcome).toBe("ready");
    expect(typeof out.latencyMs).toBe("number");
  });

  it("returns outcome 'non_ready' when provider replies with non-READY content (still fail-open)", async () => {
    const out = await runWarmup(input(), depsStub({ sendPrompt: async () => "I'm not sure what you mean." }));
    expect(out.outcome).toBe("non_ready");
  });

  it("returns outcome 'timeout' when sendPrompt exceeds timeoutMs", async () => {
    const out = await runWarmup(
      input(),
      depsStub({
        timeoutMs: 50,
        sendPrompt: () => new Promise((resolve) => setTimeout(() => resolve("READY"), 200)),
      }),
    );
    expect(out.outcome).toBe("timeout");
  });

  it("returns outcome 'error' when sendPrompt throws", async () => {
    const out = await runWarmup(
      input(),
      depsStub({
        sendPrompt: async () => {
          throw new Error("upstream boom");
        },
      }),
    );
    expect(out.outcome).toBe("error");
  });

  it("never rethrows on timeout or error (fail-open)", async () => {
    await expect(
      runWarmup(
        input(),
        depsStub({
          sendPrompt: async () => {
            throw new Error("boom");
          },
        }),
      ),
    ).resolves.toEqual(expect.objectContaining({ outcome: "error" }));
  });

  it("passes the byte-identical capsule prefix + READY-only literal to sendPrompt", async () => {
    let capturedPrompt = "";
    await runWarmup(
      input(),
      depsStub({
        sendPrompt: async (prompt) => {
          capturedPrompt = prompt;
          return "READY";
        },
      }),
    );
    expect(capturedPrompt.endsWith(WARMUP_READY_INSTRUCTION)).toBe(true);
    expect(capturedPrompt).not.toContain("<task");
    expect(capturedPrompt).not.toContain("<spawn-meta");
  });

  it("best-effort calls deleteSession after success, timeout, and error", async () => {
    let deletes = 0;
    const deps = depsStub({
      deleteSession: async () => {
        deletes += 1;
      },
    });
    await runWarmup(input(), deps);
    await runWarmup(
      input(),
      depsStub({
        ...deps,
        timeoutMs: 10,
        sendPrompt: () => new Promise((resolve) => setTimeout(() => resolve("READY"), 200)),
      }),
    );
    await runWarmup(
      input(),
      depsStub({
        ...deps,
        sendPrompt: async () => {
          throw new Error("boom");
        },
      }),
    );
    expect(deletes).toBeGreaterThanOrEqual(3);
  });

  it("records cachedTokens from deps.readCachedTokens when ready", async () => {
    const out = await runWarmup(input(), depsStub({ readCachedTokens: () => 1234 }));
    expect(out.cachedTokens).toBe(1234);
  });

  it("returns outcome 'error' for stale-hint capsules without creating or prompting a session", async () => {
    let createCalls = 0;
    let promptCalls = 0;
    const out = await runWarmup(
      input({ ...FRESH_CAPSULE, content: "minimal capsule body\n<!-- stale-hint target.md -->" }),
      depsStub({
        createSession: async () => {
          createCalls += 1;
          return { sessionId: "should-not-create" };
        },
        sendPrompt: async () => {
          promptCalls += 1;
          return "READY";
        },
      }),
    );
    expect(out.outcome).toBe("error");
    expect(createCalls).toBe(0);
    expect(promptCalls).toBe(0);
  });

  it("returns outcome 'error' for unsafe capsules without creating or prompting a session", async () => {
    let createCalls = 0;
    let promptCalls = 0;
    const out = await runWarmup(
      input({ ...FRESH_CAPSULE, content: "minimal capsule body\nAuthorization: Bearer secret-token" }),
      depsStub({
        createSession: async () => {
          createCalls += 1;
          return { sessionId: "should-not-create" };
        },
        sendPrompt: async () => {
          promptCalls += 1;
          return "READY";
        },
      }),
    );
    expect(out.outcome).toBe("error");
    expect(createCalls).toBe(0);
    expect(promptCalls).toBe(0);
  });
});
