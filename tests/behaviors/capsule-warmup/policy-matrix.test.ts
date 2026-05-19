import { describe, expect, it } from "bun:test";
import { type DecideWarmupInput, decideWarmup } from "@/agents/context-capsule/warmup/policy";

const LARGE_CAPSULE = { path: "x", sha: "s1", token: "t1", content: "x".repeat(10_000) };
const SMALL_CAPSULE = { ...LARGE_CAPSULE, content: "x".repeat(1024) };

function scenario(overrides: Partial<DecideWarmupInput>): DecideWarmupInput {
  return {
    enabled: true,
    explicitRequest: false,
    fanoutThreshold: 4,
    capsuleBytesThreshold: 6144,
    fanoutSize: 5,
    capsuleRefsBySha: { s1: LARGE_CAPSULE },
    perTaskShas: ["s1", "s1", "s1", "s1", "s1"],
    targetModel: { providerId: "p", modelId: "m" },
    perTaskProviders: ["p", "p", "p", "p", "p"],
    capsuleStale: false,
    capsuleUnsafe: false,
    ...overrides,
  };
}

describe("Behavior: warmup policy matrix (Commitment B3)", () => {
  it("attempts on the canonical 'fresh large capsule + 5-way fan-out + single provider' baseline", () => {
    expect(decideWarmup(scenario({}))).toEqual({ verdict: "attempt" });
  });

  it("skips small fan-out (size < threshold) by default", () => {
    expect(decideWarmup(scenario({ fanoutSize: 3, perTaskShas: ["s1", "s1", "s1"] }))).toEqual({
      verdict: "skip",
      skipReason: "fanout_below_threshold",
    });
  });

  it("skips small capsule (bytes < threshold) by default", () => {
    expect(decideWarmup(scenario({ capsuleRefsBySha: { s1: SMALL_CAPSULE } }))).toEqual({
      verdict: "skip",
      skipReason: "capsule_below_threshold",
    });
  });

  it("explicit request bypasses BOTH threshold skips", () => {
    expect(
      decideWarmup(
        scenario({
          explicitRequest: true,
          fanoutSize: 2,
          perTaskShas: ["s1", "s1"],
          capsuleRefsBySha: { s1: SMALL_CAPSULE },
        }),
      ),
    ).toEqual({ verdict: "attempt" });
  });

  it("explicit request does NOT bypass safety skips (stale / unsafe / mixed sha / no target model)", () => {
    expect(decideWarmup(scenario({ explicitRequest: true, capsuleStale: true })).verdict).toBe("skip");
    expect(decideWarmup(scenario({ explicitRequest: true, capsuleUnsafe: true })).verdict).toBe("skip");
    expect(decideWarmup(scenario({ explicitRequest: true, targetModel: null })).verdict).toBe("skip");
    expect(
      decideWarmup(
        scenario({
          explicitRequest: true,
          perTaskShas: ["s1", "s2", "s1", "s1", "s1"],
          capsuleRefsBySha: { s1: LARGE_CAPSULE },
        }),
      ).verdict,
    ).toBe("skip");
  });

  it("disabled overrides everything", () => {
    expect(decideWarmup(scenario({ enabled: false, explicitRequest: true })).verdict).toBe("skip");
    expect(decideWarmup(scenario({ enabled: false, explicitRequest: true })).skipReason ?? null).toBe("disabled");
  });
});
