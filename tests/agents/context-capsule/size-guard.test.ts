import { describe, expect, it } from "bun:test";
import {
  applyCapsuleSizeGuard,
  type CapsuleSizeGuardInput,
  DEFAULT_CAPSULE_SOURCE_BUDGET_BYTES,
} from "@/agents/context-capsule/size-guard";

describe("applyCapsuleSizeGuard", () => {
  it("default budget is 512 KiB", () => {
    expect(DEFAULT_CAPSULE_SOURCE_BUDGET_BYTES).toBe(512 * 1024);
  });

  it("keeps all small sources as full", () => {
    const sources: CapsuleSizeGuardInput["sources"] = [
      { path: "a.ts", content: "abc" },
      { path: "b.ts", content: "defg" },
    ];
    const result = applyCapsuleSizeGuard({ sources, budgetBytes: 1024 });
    expect(result.snapshots.every((s) => s.kind === "full")).toBe(true);
    expect(result.droppedToHints.length).toBe(0);
    expect(result.warnings.length).toBe(0);
  });

  it("downgrades oversized file to excerpt with head/tail and truncation marker", () => {
    const big = "x".repeat(24 * 1024); // 24 KiB
    const result = applyCapsuleSizeGuard({
      sources: [{ path: "big.ts", content: big }],
      budgetBytes: 20 * 1024,
    });
    expect(result.snapshots[0]?.kind).toBe("excerpt");
    expect(result.snapshots[0]?.content).toContain("(truncated by capsule size guard)");
    expect(result.snapshots[0]?.content.length).toBeGreaterThan(16 * 1024);
    expect(result.warnings.some((w) => w.includes("big.ts"))).toBe(true);
  });

  it("drops to hint when excerpt still exceeds remaining budget", () => {
    const big = "x".repeat(100 * 1024);
    const result = applyCapsuleSizeGuard({
      sources: [{ path: "huge.ts", content: big }],
      budgetBytes: 256, // smaller than even head+tail
    });
    expect(result.snapshots.length).toBe(0);
    expect(result.droppedToHints).toEqual(["huge.ts"]);
    expect(result.warnings.some((w) => w.includes("huge.ts"))).toBe(true);
  });

  it("priority order respected; later files dropped first when budget exhausted", () => {
    const big = "y".repeat(50 * 1024);
    const result = applyCapsuleSizeGuard({
      sources: [
        { path: "first.ts", content: big },
        { path: "second.ts", content: big },
      ],
      budgetBytes: 64 * 1024,
    });
    // first.ts kept (full or excerpt), second.ts at minimum should be excerpt or hint
    expect(result.snapshots.find((s) => s.path === "first.ts")).toBeTruthy();
  });
});
