import { describe, expect, it } from "bun:test";
import { config } from "@/utils/config";

describe("config.subagent.capsuleWarmup defaults", () => {
  it("ships disabled by default (opt-in experiment)", () => {
    expect(config.subagent.capsuleWarmup.enabled).toBe(false);
  });

  it("uses fanoutThreshold = 4", () => {
    expect(config.subagent.capsuleWarmup.fanoutThreshold).toBe(4);
  });

  it("uses capsuleBytesThreshold = 6144 (6 KB)", () => {
    expect(config.subagent.capsuleWarmup.capsuleBytesThreshold).toBe(6144);
  });

  it("uses timeoutMs = 8000", () => {
    expect(config.subagent.capsuleWarmup.timeoutMs).toBe(8000);
  });

  it("fails open by default (warmup failure must not block fan-out)", () => {
    expect(config.subagent.capsuleWarmup.failOpen).toBe(true);
  });

  it("records cached_tokens when provider exposes them", () => {
    expect(config.subagent.capsuleWarmup.recordCachedTokens).toBe(true);
  });
});
