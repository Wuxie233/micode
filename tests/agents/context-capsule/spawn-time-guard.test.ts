import { describe, expect, it } from "bun:test";
import { applySpawnTimeCapsuleGuard } from "@/agents/context-capsule/spawn-time-guard";
import type { ContextCapsuleRef } from "@/agents/context-capsule/types";

function capsule(content: string): ContextCapsuleRef {
  return {
    path: "thoughts/context-capsules/example.md",
    sha: "abc123",
    token: "capsule:abc123",
    content,
  };
}

describe("applySpawnTimeCapsuleGuard", () => {
  it("passes clean ref-resolved capsule content", () => {
    const result = applySpawnTimeCapsuleGuard({ capsule: capsule("## Safe context\nNo credentials here.") });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.capsule.content).toContain("Safe context");
      expect(result.capsule.source).toBe("ref");
      expect(result.warnings).toEqual([]);
    }
  });

  it("blocks Authorization headers", () => {
    const result = applySpawnTimeCapsuleGuard({ capsule: capsule("Authorization: Bearer abc123") });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe("secret_detected");
      expect(result.detail.reason).toBe("authorization_header");
    }
  });

  it("blocks env-style secret assignments", () => {
    const result = applySpawnTimeCapsuleGuard({ capsule: capsule("OPENAI_API_KEY=sk-example-value") });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe("secret_detected");
      expect(result.detail.reason).toBe("env_secret_assignment");
    }
  });

  it("downgrades over-budget content to excerpt instead of hard failing", () => {
    const content = `${"a".repeat(12 * 1024)}middle${"z".repeat(12 * 1024)}`;
    const result = applySpawnTimeCapsuleGuard({ capsule: capsule(content) }, { budgetBytes: 20 * 1024 });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.capsule.content).toContain("(truncated by capsule size guard)");
      expect(result.capsule.content).toContain("aaaa");
      expect(result.capsule.content).toContain("zzzz");
      expect(result.warnings.some((warning) => warning.includes("downgraded to excerpt"))).toBe(true);
    }
  });

  it("preserves legacy source metadata when passed", () => {
    const result = applySpawnTimeCapsuleGuard({ capsule: capsule("legacy safe content"), source: "legacy" });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.capsule.source).toBe("legacy");
      expect(result.capsule.content).toBe("legacy safe content");
    }
  });

  it("fails closed when even an excerpt cannot fit the budget", () => {
    const result = applySpawnTimeCapsuleGuard({ capsule: capsule("x".repeat(100 * 1024)) }, { budgetBytes: 256 });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe("size_budget_exceeded");
      expect(result.detail.path).toBe("thoughts/context-capsules/example.md");
    }
  });
});
