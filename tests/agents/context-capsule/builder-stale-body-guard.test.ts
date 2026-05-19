import { afterEach, describe, expect, it } from "bun:test";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildContextCapsule } from "@/agents/context-capsule/builder";

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "context-capsule-stale-body-guard-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { force: true, recursive: true });
});

describe("context capsule stale-body guard", () => {
  it("keeps normal stale hints from leaking as fenced source snapshots", () => {
    const worktree = makeTempDir();
    const outputDir = join(worktree, "capsules");
    const result = buildContextCapsule({
      topic: "Normal Stale Hints",
      lifecycleIssue: 101,
      branch: "issue-101-working-set",
      headSha: "abc123",
      worktree,
      outputDir,
      createdAt: new Date("2026-05-19T00:00:00.000Z"),
      confirmedFacts: [],
      sourceFiles: [
        { path: "src/kept.ts", content: "k".repeat(508_000) },
        { path: "src/dropped.ts", content: "x".repeat(100_000), summary: "dropped source" },
      ],
    });

    expect(result.status).toBe("fresh");
    if (result.status !== "fresh") throw new Error("expected fresh capsule");

    expect(result.document).toContain("- `src/dropped.ts` — evidence: unknown; summary: dropped source");
    expect(result.document).not.toContain("```src/dropped.ts\n");
    expect(existsSync(result.path)).toBe(true);
  });

  it("blocks if a stale hint path is also present as a fenced source snapshot", () => {
    const worktree = makeTempDir();
    const outputDir = join(worktree, "capsules");
    const result = buildContextCapsule({
      topic: "Stale Body Leak",
      lifecycleIssue: 101,
      branch: "issue-101-working-set",
      headSha: "abc123",
      worktree,
      outputDir,
      createdAt: new Date("2026-05-19T00:00:00.000Z"),
      confirmedFacts: [],
      sourceFiles: [
        { path: "src/reused.ts", content: "a".repeat(508_000), summary: "fresh body" },
        { path: "src/reused.ts", content: "b".repeat(100_000), summary: "stale body" },
      ],
    });

    expect(result).toEqual({
      status: "blocked",
      reason: "stale_body_leak",
      detail: "src/reused.ts",
    });
    expect(existsSync(outputDir)).toBe(false);
  });
});
