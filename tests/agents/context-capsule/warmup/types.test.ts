import { describe, expect, it } from "bun:test";
import {
  isWarmupOutcome,
  isWarmupSkipReason,
  WARMUP_OUTCOMES,
  WARMUP_READY_INSTRUCTION,
  WARMUP_SKIP_REASONS,
  type WarmupDecision,
  type WarmupMetrics,
  type WarmupPromptShape,
} from "@/agents/context-capsule/warmup/types";

describe("warmup types — public contract", () => {
  it("WARMUP_READY_INSTRUCTION is the frozen literal 'Reply READY only.'", () => {
    expect(WARMUP_READY_INSTRUCTION).toBe("Reply READY only.");
  });

  it("WARMUP_SKIP_REASONS lists every documented branch", () => {
    expect([...WARMUP_SKIP_REASONS].sort()).toEqual([
      "capsule_below_threshold",
      "capsule_stale",
      "capsule_unsafe",
      "cross_provider_fanout",
      "disabled",
      "fanout_below_threshold",
      "mixed_capsule_shas",
      "no_capsule",
      "no_target_model",
    ]);
  });

  it("WARMUP_OUTCOMES lists ready / non_ready / timeout / error / skipped", () => {
    expect([...WARMUP_OUTCOMES].sort()).toEqual(["error", "non_ready", "ready", "skipped", "timeout"]);
  });

  it("isWarmupSkipReason narrows valid strings", () => {
    expect(isWarmupSkipReason("disabled")).toBe(true);
    expect(isWarmupSkipReason("fanout_below_threshold")).toBe(true);
    expect(isWarmupSkipReason("nonsense")).toBe(false);
  });

  it("isWarmupOutcome narrows valid strings", () => {
    expect(isWarmupOutcome("ready")).toBe(true);
    expect(isWarmupOutcome("skipped")).toBe(true);
    expect(isWarmupOutcome("nonsense")).toBe(false);
  });

  it("WarmupDecision discriminated union compiles at runtime shape", () => {
    const attempt: WarmupDecision = { verdict: "attempt" };
    const skip: WarmupDecision = { verdict: "skip", skipReason: "disabled" };
    expect(attempt.verdict).toBe("attempt");
    expect(skip.verdict).toBe("skip");
    expect(skip.verdict === "skip" ? skip.skipReason : null).toBe("disabled");
  });

  it("WarmupPromptShape locks instruction literal", () => {
    const shape: WarmupPromptShape = {
      capsuleBlock: '<context-capsule sha="x" fresh-token="y" path="z">...</context-capsule>\n\n',
      instruction: WARMUP_READY_INSTRUCTION,
    };
    expect(shape.instruction).toBe("Reply READY only.");
  });

  it("WarmupMetrics accepts concrete value OR 'unavailable' for optional fields", () => {
    const populated: WarmupMetrics = {
      attempted: true,
      skipReason: null,
      latencyMs: 123,
      model: "claude-opus-4-7",
      providerId: "wuxie-claude",
      cachedTokens: 4200,
      fanoutSize: 5,
      capsuleBytes: 8192,
      capsuleTokenEstimate: 2048,
      outcome: "ready",
    };
    const skipped: WarmupMetrics = {
      attempted: false,
      skipReason: "fanout_below_threshold",
      latencyMs: "unavailable",
      model: "unavailable",
      providerId: "unavailable",
      cachedTokens: "unavailable",
      fanoutSize: 2,
      capsuleBytes: "unavailable",
      capsuleTokenEstimate: "unavailable",
      outcome: "skipped",
    };
    expect(populated.outcome).toBe("ready");
    expect(skipped.outcome).toBe("skipped");
  });
});
