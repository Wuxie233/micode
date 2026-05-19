import { describe, expect, it } from "bun:test";

import { runWarmupBeforeFanoutForTest, type WarmupBeforeFanoutDeps } from "@/tools/spawn-agent/tool";

const CAPSULE = {
  path: "thoughts/shared/context-capsules/metrics-shape.md",
  sha: "sha-metrics-shape",
  token: "tok-metrics-shape",
  content: "x".repeat(8192),
};

const MODEL = { providerId: "wuxie-openai", modelId: "gpt-5.5" };

const EXPECTED_METRIC_KEYS = [
  "attempted",
  "skipReason",
  "latencyMs",
  "model",
  "providerId",
  "cachedTokens",
  "fanoutSize",
  "capsuleBytes",
  "capsuleTokenEstimate",
  "outcome",
] as const;

function task() {
  return {
    agent: "codebase-analyzer",
    prompt: "analyze",
    description: "metrics shape task",
    contextCapsule: CAPSULE,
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
    resolveTargetModel: () => MODEL,
    resolvePerTaskProviders: (tasks) => tasks.map(() => MODEL.providerId),
    runRunner: async () => ({ outcome: "ready", latencyMs: 10, cachedTokens: 1234, errorMessage: null }),
    now: () => 0,
    ...overrides,
  };
}

function fanoutTasks() {
  return [task(), task(), task(), task(), task()];
}

function expectMetricsShape(metrics: Record<string, unknown>) {
  expect(Object.keys(metrics).sort()).toEqual([...EXPECTED_METRIC_KEYS].sort());
}

describe("capsule warmup metrics shape", () => {
  it("always exposes every metrics field for a ready warmup", async () => {
    const out = await runWarmupBeforeFanoutForTest(fanoutTasks(), deps());

    expectMetricsShape(out.metrics as unknown as Record<string, unknown>);
    expect(out.metrics).toEqual({
      attempted: true,
      skipReason: null,
      latencyMs: 10,
      model: MODEL.modelId,
      providerId: MODEL.providerId,
      cachedTokens: 1234,
      fanoutSize: 5,
      capsuleBytes: Buffer.byteLength(CAPSULE.content, "utf8"),
      capsuleTokenEstimate: Math.ceil(Buffer.byteLength(CAPSULE.content, "utf8") / 4),
      outcome: "ready",
    });
  });

  it("keeps a concrete cachedTokens value when the provider explicitly reports 0", async () => {
    const out = await runWarmupBeforeFanoutForTest(
      fanoutTasks(),
      deps({
        runRunner: async () => ({ outcome: "ready", latencyMs: 10, cachedTokens: 0, errorMessage: null }),
      }),
    );

    expectMetricsShape(out.metrics as unknown as Record<string, unknown>);
    expect(out.metrics.outcome).toBe("ready");
    expect(out.metrics.cachedTokens).toBe(0);
  });

  it("marks cachedTokens unavailable for non_ready, timeout, and skipped outcomes", async () => {
    const nonReady = await runWarmupBeforeFanoutForTest(
      fanoutTasks(),
      deps({
        runRunner: async () => ({ outcome: "non_ready", latencyMs: 11, cachedTokens: 9999, errorMessage: null }),
      }),
    );
    const timeout = await runWarmupBeforeFanoutForTest(
      fanoutTasks(),
      deps({
        runRunner: async () => ({
          outcome: "timeout",
          latencyMs: 8000,
          cachedTokens: "unavailable",
          errorMessage: null,
        }),
      }),
    );
    const skipped = await runWarmupBeforeFanoutForTest(
      fanoutTasks(),
      deps({ config: { ...deps().config, enabled: false } }),
    );

    for (const out of [nonReady, timeout, skipped]) {
      expectMetricsShape(out.metrics as unknown as Record<string, unknown>);
      expect(out.metrics.cachedTokens).toBe("unavailable");
    }
    expect(nonReady.metrics.outcome).toBe("non_ready");
    expect(timeout.metrics.outcome).toBe("timeout");
    expect(skipped.metrics.outcome).toBe("skipped");
  });
});
