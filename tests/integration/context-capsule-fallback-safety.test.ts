import { afterEach, describe, expect, it } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { applyContextCapsulePrefix, buildContextCapsule, findReusableContextCapsule } from "@/agents/context-capsule";

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { force: true, recursive: true });
});

describe("context capsule fallback safety integration", () => {
  it("returns null instead of throwing when the capsule directory is empty", async () => {
    const directory = makeTempDir("context-capsule-empty-store-");
    const worktree = makeTempDir("context-capsule-empty-worktree-");

    await expect(
      findReusableContextCapsule({
        directory,
        lifecycleIssue: 101,
        conversationAnchor: "fallback-safety-anchor",
        branch: "issue-101-agent-driven-working-set-context-capsule",
        worktree,
      }),
    ).resolves.toBeNull();
  });

  it("blocks secret-detected capsules without throwing", () => {
    const worktree = makeTempDir("context-capsule-secret-worktree-");
    const outputDir = join(worktree, "capsules");

    expect(() =>
      buildContextCapsule({
        topic: "Fallback Safety Secret",
        lifecycleIssue: 101,
        branch: "issue-101-agent-driven-working-set-context-capsule",
        headSha: "abc123",
        worktree,
        outputDir,
        createdAt: new Date("2026-05-19T00:00:00.000Z"),
        confirmedFacts: ["Authorization: Bearer abc123"],
        sourceFiles: [],
      }),
    ).not.toThrow();

    expect(
      buildContextCapsule({
        topic: "Fallback Safety Secret",
        lifecycleIssue: 101,
        branch: "issue-101-agent-driven-working-set-context-capsule",
        headSha: "abc123",
        worktree,
        outputDir,
        createdAt: new Date("2026-05-19T00:00:00.000Z"),
        confirmedFacts: ["Authorization: Bearer abc123"],
        sourceFiles: [],
      }),
    ).toEqual({
      status: "blocked",
      reason: "secret_detected",
      detail: "confirmedFacts: authorization_header",
    });
  });

  it("leaves prompts unchanged when no reusable capsule is available", () => {
    const prompt = "Run the task with normal context.";

    expect(applyContextCapsulePrefix(prompt, null)).toBe(prompt);
    expect(applyContextCapsulePrefix(prompt, undefined)).toBe(prompt);
  });
});
