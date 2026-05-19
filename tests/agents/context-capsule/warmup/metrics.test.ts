import { describe, expect, it } from "bun:test";
import { assembleWarmupMetrics } from "@/agents/context-capsule/warmup/metrics";

const CAPSULE = { path: "x", sha: "s", token: "t", content: "x".repeat(8192) };
const MODEL = { providerId: "wuxie-claude", modelId: "claude-opus-4-7" };

describe("assembleWarmupMetrics — normalization rules", () => {
  it("skip decision produces attempted=false + outcome=skipped + provider fields unavailable", () => {
    const m = assembleWarmupMetrics({
      decision: { verdict: "skip", skipReason: "fanout_below_threshold" },
      runnerResult: null,
      capsule: CAPSULE,
      model: MODEL,
      fanoutSize: 2,
    });
    expect(m.attempted).toBe(false);
    expect(m.skipReason).toBe("fanout_below_threshold");
    expect(m.outcome).toBe("skipped");
    expect(m.latencyMs).toBe("unavailable");
    expect(m.cachedTokens).toBe("unavailable");
    expect(m.providerId).toBe("unavailable");
    expect(m.model).toBe("unavailable");
    expect(m.fanoutSize).toBe(2);
    expect(m.capsuleBytes).toBe(Buffer.byteLength(CAPSULE.content, "utf8"));
  });

  it("skip:no_capsule produces capsuleBytes / capsuleTokenEstimate = unavailable", () => {
    const m = assembleWarmupMetrics({
      decision: { verdict: "skip", skipReason: "no_capsule" },
      runnerResult: null,
      capsule: null,
      model: null,
      fanoutSize: 5,
    });
    expect(m.capsuleBytes).toBe("unavailable");
    expect(m.capsuleTokenEstimate).toBe("unavailable");
  });

  it("attempt + ready maps runner outcome and records cached_tokens", () => {
    const m = assembleWarmupMetrics({
      decision: { verdict: "attempt" },
      runnerResult: { outcome: "ready", latencyMs: 142, cachedTokens: 4096, errorMessage: null },
      capsule: CAPSULE,
      model: MODEL,
      fanoutSize: 5,
    });
    expect(m.attempted).toBe(true);
    expect(m.skipReason).toBe(null);
    expect(m.outcome).toBe("ready");
    expect(m.latencyMs).toBe(142);
    expect(m.cachedTokens).toBe(4096);
    expect(m.providerId).toBe("wuxie-claude");
    expect(m.model).toBe("claude-opus-4-7");
  });

  it("attempt + non_ready never claims cached_tokens", () => {
    const m = assembleWarmupMetrics({
      decision: { verdict: "attempt" },
      runnerResult: { outcome: "non_ready", latencyMs: 99, cachedTokens: 1234, errorMessage: null },
      capsule: CAPSULE,
      model: MODEL,
      fanoutSize: 5,
    });
    expect(m.outcome).toBe("non_ready");
    expect(m.cachedTokens).toBe("unavailable");
  });

  it("attempt + timeout records latencyMs but marks cached_tokens unavailable", () => {
    const m = assembleWarmupMetrics({
      decision: { verdict: "attempt" },
      runnerResult: { outcome: "timeout", latencyMs: 8000, cachedTokens: "unavailable", errorMessage: null },
      capsule: CAPSULE,
      model: MODEL,
      fanoutSize: 5,
    });
    expect(m.outcome).toBe("timeout");
    expect(m.latencyMs).toBe(8000);
    expect(m.cachedTokens).toBe("unavailable");
  });

  it("attempt + error reports outcome=error, cached_tokens unavailable, latency from runner", () => {
    const m = assembleWarmupMetrics({
      decision: { verdict: "attempt" },
      runnerResult: { outcome: "error", latencyMs: 12, cachedTokens: "unavailable", errorMessage: "boom" },
      capsule: CAPSULE,
      model: MODEL,
      fanoutSize: 5,
    });
    expect(m.outcome).toBe("error");
    expect(m.cachedTokens).toBe("unavailable");
  });

  it("capsuleTokenEstimate = Math.ceil(capsuleBytes / 4) when capsule present", () => {
    const m = assembleWarmupMetrics({
      decision: { verdict: "attempt" },
      runnerResult: { outcome: "ready", latencyMs: 1, cachedTokens: "unavailable", errorMessage: null },
      capsule: CAPSULE,
      model: MODEL,
      fanoutSize: 5,
    });
    const bytes = Buffer.byteLength(CAPSULE.content, "utf8");
    expect(m.capsuleBytes).toBe(bytes);
    expect(m.capsuleTokenEstimate).toBe(Math.ceil(bytes / 4));
  });
});
