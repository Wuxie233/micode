import { describe, expect, it } from "bun:test";

import { buildWarmupPrompt, WarmupStaleError, WarmupUnsafeError } from "@/agents/context-capsule/warmup/prompt";
import { runWarmup } from "@/agents/context-capsule/warmup/runner";
import { runWarmupBeforeFanoutForTest, type WarmupBeforeFanoutDeps } from "@/tools/spawn-agent/tool";

const PROVIDER_MODEL = { providerId: "wuxie-claude", modelId: "claude-opus-4-7" };

const FRESH_CAPSULE = {
  path: "thoughts/shared/context-capsules/issue-106.md",
  sha: "sha-safety-guard",
  token: "tok-safety-guard",
  content: "fresh capsule body\n".repeat(512),
};

function task(capsule = FRESH_CAPSULE) {
  return {
    agent: "codebase-analyzer",
    prompt: "do work",
    description: "task",
    contextCapsule: capsule,
  };
}

function deps(overrides: Partial<WarmupBeforeFanoutDeps> = {}): WarmupBeforeFanoutDeps {
  return {
    config: {
      enabled: true,
      fanoutThreshold: 4,
      capsuleBytesThreshold: 6144,
      timeoutMs: 8000,
      failOpen: true,
      recordCachedTokens: true,
    },
    explicitRequest: false,
    resolveTargetModel: () => PROVIDER_MODEL,
    resolvePerTaskProviders: (tasks) => tasks.map(() => PROVIDER_MODEL.providerId),
    runRunner: async ({ capsule, model, timeoutMs }) =>
      runWarmup(
        { capsule, model },
        {
          now: () => 1000,
          createSession: async () => ({ sessionId: "warmup-session" }),
          deleteSession: async () => {},
          sendPrompt: async () => "READY",
          readCachedTokens: () => 2048,
          timeoutMs,
          sleep: async () => {},
        },
      ),
    now: () => 1000,
    recognizeError: (error) => {
      const message = error instanceof Error ? error.message : String(error);
      if (error instanceof WarmupStaleError || message.includes("WarmupStaleError") || message.includes("stale-hint")) {
        return "capsule_stale";
      }
      if (
        error instanceof WarmupUnsafeError ||
        message.includes("WarmupUnsafeError") ||
        message.includes("safety post-check")
      ) {
        return "capsule_unsafe";
      }
      return null;
    },
    ...overrides,
  };
}

describe("capsule warmup safety guards", () => {
  it("rejects stale-hint capsules before building an upstream warmup prompt", () => {
    const stale = {
      ...FRESH_CAPSULE,
      content: `${FRESH_CAPSULE.content}\n<!-- stale-hint path="src/x.ts" evidence="hash-mismatch" -->\n`,
    };

    expect(() => buildWarmupPrompt(stale)).toThrow(WarmupStaleError);
  });

  it("rejects secret-bearing capsules before building an upstream warmup prompt", () => {
    const unsafe = {
      ...FRESH_CAPSULE,
      content: `${FRESH_CAPSULE.content}\nAuthorization: Bearer sk-abcdef0123456789\n`,
    };

    expect(() => buildWarmupPrompt(unsafe)).toThrow(WarmupUnsafeError);
  });

  it("reports skip:capsule_stale and creates no warmup session for stale capsules", async () => {
    let createSessionCalls = 0;
    let sendPromptCalls = 0;
    const stale = {
      ...FRESH_CAPSULE,
      content: `${FRESH_CAPSULE.content}\n<!-- stale-hint path="src/x.ts" evidence="hash-mismatch" -->\n`,
    };
    const tasks = [task(stale), task(stale), task(stale), task(stale)];

    const out = await runWarmupBeforeFanoutForTest(
      tasks,
      deps({
        runRunner: async ({ capsule, model, timeoutMs }) =>
          runWarmup(
            { capsule, model },
            {
              now: () => 1000,
              createSession: async () => {
                createSessionCalls += 1;
                return { sessionId: "should-not-create" };
              },
              deleteSession: async () => {},
              sendPrompt: async () => {
                sendPromptCalls += 1;
                return "READY";
              },
              readCachedTokens: () => 2048,
              timeoutMs,
              sleep: async () => {},
            },
          ),
      }),
    );

    expect(out.metrics.outcome).toBe("skipped");
    expect(out.metrics.skipReason).toBe("capsule_stale");
    expect(createSessionCalls).toBe(0);
    expect(sendPromptCalls).toBe(0);
  });

  it("reports skip:capsule_unsafe and creates no warmup session for secret-bearing capsules", async () => {
    let createSessionCalls = 0;
    let sendPromptCalls = 0;
    const unsafe = {
      ...FRESH_CAPSULE,
      content: `${FRESH_CAPSULE.content}\nAuthorization: Bearer sk-abcdef0123456789\n`,
    };
    const tasks = [task(unsafe), task(unsafe), task(unsafe), task(unsafe)];

    const out = await runWarmupBeforeFanoutForTest(
      tasks,
      deps({
        runRunner: async ({ capsule, model, timeoutMs }) =>
          runWarmup(
            { capsule, model },
            {
              now: () => 1000,
              createSession: async () => {
                createSessionCalls += 1;
                return { sessionId: "should-not-create" };
              },
              deleteSession: async () => {},
              sendPrompt: async () => {
                sendPromptCalls += 1;
                return "READY";
              },
              readCachedTokens: () => 2048,
              timeoutMs,
              sleep: async () => {},
            },
          ),
      }),
    );

    expect(out.metrics.outcome).toBe("skipped");
    expect(out.metrics.skipReason).toBe("capsule_unsafe");
    expect(createSessionCalls).toBe(0);
    expect(sendPromptCalls).toBe(0);
  });
});
