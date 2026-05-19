import { describe, expect, it } from "bun:test";
import { type DecideWarmupInput, decideWarmup } from "@/agents/context-capsule/warmup/policy";

const STUB_CAPSULE = {
  path: "thoughts/shared/context-capsules/x.md",
  sha: "sha-A",
  token: "tok-A",
  content: "x".repeat(8192), // 8 KB → exceeds default threshold
};

function input(overrides: Partial<DecideWarmupInput> = {}): DecideWarmupInput {
  return {
    enabled: true,
    explicitRequest: false,
    fanoutThreshold: 4,
    capsuleBytesThreshold: 6144,
    fanoutSize: 5,
    capsuleRefsBySha: { "sha-A": STUB_CAPSULE },
    perTaskShas: ["sha-A", "sha-A", "sha-A", "sha-A", "sha-A"],
    targetModel: { providerId: "wuxie-claude", modelId: "claude-opus-4-7" },
    perTaskProviders: ["wuxie-claude", "wuxie-claude", "wuxie-claude", "wuxie-claude", "wuxie-claude"],
    capsuleUnsafe: false,
    capsuleStale: false,
    ...overrides,
  };
}

describe("warmup policy decision matrix", () => {
  it("skips when disabled (overrides all other signals)", () => {
    expect(decideWarmup(input({ enabled: false }))).toEqual({ verdict: "skip", skipReason: "disabled" });
  });

  it("skips when no shared capsule exists", () => {
    expect(decideWarmup(input({ capsuleRefsBySha: {}, perTaskShas: [] }))).toEqual({
      verdict: "skip",
      skipReason: "no_capsule",
    });
  });

  it("skips when fanout below threshold and no explicit request", () => {
    expect(decideWarmup(input({ fanoutSize: 2, perTaskShas: ["sha-A", "sha-A"] }))).toEqual({
      verdict: "skip",
      skipReason: "fanout_below_threshold",
    });
  });

  it("skips when capsule bytes below threshold and no explicit request", () => {
    const small = { ...STUB_CAPSULE, content: "x".repeat(1024) };
    expect(decideWarmup(input({ capsuleRefsBySha: { "sha-A": small } }))).toEqual({
      verdict: "skip",
      skipReason: "capsule_below_threshold",
    });
  });

  it("skips when tasks carry mixed capsule SHAs", () => {
    expect(
      decideWarmup(
        input({
          perTaskShas: ["sha-A", "sha-A", "sha-B", "sha-A", "sha-A"],
          capsuleRefsBySha: { "sha-A": STUB_CAPSULE },
        }),
      ),
    ).toEqual({ verdict: "skip", skipReason: "mixed_capsule_shas" });
  });

  it("skips when no target model is resolvable", () => {
    expect(decideWarmup(input({ targetModel: null }))).toEqual({ verdict: "skip", skipReason: "no_target_model" });
  });

  it("skips on cross-provider fanout", () => {
    expect(
      decideWarmup(
        input({
          perTaskProviders: ["wuxie-claude", "wuxie-claude", "other-provider", "wuxie-claude", "wuxie-claude"],
        }),
      ),
    ).toEqual({ verdict: "skip", skipReason: "cross_provider_fanout" });
  });

  it("skips when capsule is flagged stale", () => {
    expect(decideWarmup(input({ capsuleStale: true }))).toEqual({ verdict: "skip", skipReason: "capsule_stale" });
  });

  it("skips when capsule is flagged unsafe (secret detected)", () => {
    expect(decideWarmup(input({ capsuleUnsafe: true }))).toEqual({ verdict: "skip", skipReason: "capsule_unsafe" });
  });

  it("attempts when fresh large capsule + fanout >= threshold + single provider + single sha", () => {
    expect(decideWarmup(input())).toEqual({ verdict: "attempt" });
  });

  it("explicit request bypasses fanout and capsule-size thresholds", () => {
    const small = { ...STUB_CAPSULE, content: "x".repeat(1024) };
    expect(
      decideWarmup(
        input({
          explicitRequest: true,
          fanoutSize: 2,
          perTaskShas: ["sha-A", "sha-A"],
          capsuleRefsBySha: { "sha-A": small },
        }),
      ),
    ).toEqual({ verdict: "attempt" });
  });

  it("explicit request does not bypass missing capsule refs for the shared SHA", () => {
    expect(
      decideWarmup(
        input({ explicitRequest: true, perTaskShas: ["sha-B", "sha-B"], capsuleRefsBySha: { "sha-A": STUB_CAPSULE } }),
      ),
    ).toEqual({ verdict: "skip", skipReason: "no_capsule" });
  });

  it("explicit request still blocked by safety branches (stale / unsafe / mixed sha / no target model)", () => {
    expect(decideWarmup(input({ explicitRequest: true, capsuleStale: true }))).toEqual({
      verdict: "skip",
      skipReason: "capsule_stale",
    });
    expect(decideWarmup(input({ explicitRequest: true, capsuleUnsafe: true }))).toEqual({
      verdict: "skip",
      skipReason: "capsule_unsafe",
    });
    expect(
      decideWarmup(
        input({ explicitRequest: true, perTaskShas: ["sha-A", "sha-B"], capsuleRefsBySha: { "sha-A": STUB_CAPSULE } }),
      ),
    ).toEqual({ verdict: "skip", skipReason: "mixed_capsule_shas" });
    expect(decideWarmup(input({ explicitRequest: true, targetModel: null }))).toEqual({
      verdict: "skip",
      skipReason: "no_target_model",
    });
  });
});
