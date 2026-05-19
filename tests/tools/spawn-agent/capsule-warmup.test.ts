import { describe, expect, it } from "bun:test";

import { runWarmupBeforeFanoutForTest, type WarmupBeforeFanoutDeps } from "@/tools/spawn-agent/tool";

const FRESH_CAPSULE = {
  path: "thoughts/shared/context-capsules/x.md",
  sha: "sha-1",
  token: "tok-1",
  content: "x".repeat(8192),
};

const PROVIDER_MODEL = { providerId: "wuxie-claude", modelId: "claude-opus-4-7" };

function task(overrides: Partial<{ agent: string; sha: string }> = {}) {
  return {
    agent: overrides.agent ?? "codebase-analyzer",
    prompt: "do work",
    description: "task",
    contextCapsule: { ...FRESH_CAPSULE, sha: overrides.sha ?? FRESH_CAPSULE.sha },
  };
}

function taskWithoutCapsule(overrides: Partial<{ agent: string }> = {}) {
  return {
    agent: overrides.agent ?? "codebase-analyzer",
    prompt: "do work",
    description: "task",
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
    resolvePerTaskProviders: (tasks) => tasks.map(() => "wuxie-claude"),
    runRunner: async () => ({ outcome: "ready", latencyMs: 100, cachedTokens: 2048, errorMessage: null }),
    now: () => 1000,
    ...overrides,
  };
}

describe("spawn-agent runWarmupBeforeFanout — integration semantics", () => {
  it("returns skip:disabled and emits no diagnostic line when config.enabled = false", async () => {
    const tasks = [task(), task(), task(), task(), task()];
    const out = await runWarmupBeforeFanoutForTest(tasks, deps({ config: { ...deps().config, enabled: false } }));
    expect(out.metrics.outcome).toBe("skipped");
    expect(out.metrics.skipReason).toBe("disabled");
    expect(out.diagnosticLine).toBe(null);
  });

  it("returns skip:fanout_below_threshold for small batches", async () => {
    const tasks = [task(), task()];
    const out = await runWarmupBeforeFanoutForTest(tasks, deps());
    expect(out.metrics.skipReason).toBe("fanout_below_threshold");
  });

  it("attempts when fresh large capsule + fanout >= threshold + single sha/provider", async () => {
    const tasks = [task(), task(), task(), task(), task()];
    const out = await runWarmupBeforeFanoutForTest(tasks, deps());
    expect(out.metrics.attempted).toBe(true);
    expect(out.metrics.outcome).toBe("ready");
    expect(out.metrics.cachedTokens).toBe(2048);
    expect(out.diagnosticLine).toContain("Capsule warmup:");
    expect(out.diagnosticLine).toContain("attempted");
  });

  it("emits skip:mixed_capsule_shas when not all tasks share one capsule SHA", async () => {
    const tasks = [task({ sha: "a" }), task({ sha: "a" }), task({ sha: "b" }), task({ sha: "a" })];
    const out = await runWarmupBeforeFanoutForTest(tasks, deps());
    expect(out.metrics.skipReason).toBe("mixed_capsule_shas");
  });

  it("returns skip:no_capsule and does not call runner when any fan-out task lacks a capsule", async () => {
    let runnerCalls = 0;
    const tasks = [task(), task(), taskWithoutCapsule(), task()];
    const out = await runWarmupBeforeFanoutForTest(
      tasks,
      deps({
        runRunner: async () => {
          runnerCalls += 1;
          return { outcome: "ready", latencyMs: 100, cachedTokens: 2048, errorMessage: null };
        },
      }),
    );
    expect(out.metrics.outcome).toBe("skipped");
    expect(out.metrics.skipReason).toBe("no_capsule");
    expect(runnerCalls).toBe(0);
  });

  it("converts WarmupUnsafeError from the prompt builder into skip:capsule_unsafe", async () => {
    const tasks = [task(), task(), task(), task(), task()];
    const out = await runWarmupBeforeFanoutForTest(
      tasks,
      deps({
        runRunner: async () => {
          throw new Error("WarmupUnsafeError: capsule failed warmup-time safety post-check");
        },
        recognizeError: (e) => (String(e).includes("Unsafe") ? "capsule_unsafe" : null),
      }),
    );
    expect(out.metrics.skipReason).toBe("capsule_unsafe");
  });

  it("never throws when runner errors (fail-open)", async () => {
    const tasks = [task(), task(), task(), task(), task()];
    const out = await runWarmupBeforeFanoutForTest(
      tasks,
      deps({
        runRunner: async () => {
          throw new Error("boom");
        },
      }),
    );
    expect(out.metrics.attempted).toBe(true);
    expect(out.metrics.outcome).toBe("error");
  });

  it("still fails open when runner errors and config.failOpen is false", async () => {
    const tasks = [task(), task(), task(), task(), task()];
    const out = await runWarmupBeforeFanoutForTest(
      tasks,
      deps({
        config: { ...deps().config, failOpen: false },
        runRunner: async () => {
          throw new Error("boom");
        },
      }),
    );
    expect(out.metrics.attempted).toBe(true);
    expect(out.metrics.outcome).toBe("error");
  });

  it("never mutates per-task prompt body or contextCapsule field", async () => {
    const tasks = [task(), task(), task(), task(), task()];
    const before = tasks.map((t) => ({ prompt: t.prompt, sha: t.contextCapsule.sha }));
    await runWarmupBeforeFanoutForTest(tasks, deps());
    expect(tasks.map((t) => ({ prompt: t.prompt, sha: t.contextCapsule.sha }))).toEqual(before);
  });
});
