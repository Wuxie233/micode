import { afterEach, describe, expect, it } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  applyContextCapsulePrefix,
  buildContextCapsule,
  evaluateContextCapsuleFreshness,
  hashText,
} from "@/agents/context-capsule";

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "context-capsule-stale-body-guard-integration-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { force: true, recursive: true });
});

describe("context capsule stale-body guard integration", () => {
  it("suppresses a mismatched source snapshot during prompt injection while preserving matched snapshots", () => {
    const worktree = makeTempDir();
    const outputDir = join(worktree, "thoughts", "shared", "context-capsules");
    const branch = "issue-101-agent-driven-working-set-context-capsule";
    const stableX = `export const x = "stable";`;
    const staleY = `export const y = "old";`;
    const currentY = `export const y = "current";`;

    const built = buildContextCapsule({
      topic: "Stale Body Guard",
      lifecycleIssue: 101,
      generatedBy: "executor",
      dispatchKind: "parallel-fanout",
      branch,
      headSha: "abc123",
      worktree,
      outputDir,
      createdAt: new Date("2026-05-19T00:00:00.000Z"),
      confirmedFacts: ["stale body guard integration fixture"],
      sourceFiles: [
        { path: "src/x.ts", content: stableX },
        { path: "src/y.ts", content: staleY },
      ],
    });

    expect(built.status).toBe("fresh");
    if (built.status !== "fresh") throw new Error("expected fresh capsule");

    const freshness = evaluateContextCapsuleFreshness({
      expectedLifecycleIssue: 101,
      branch,
      headSha: "abc123",
      worktree,
      sourceHashes: {
        "src/x.ts": hashText(stableX),
        "src/y.ts": hashText(currentY),
      },
      frontmatter: built.frontmatter,
    });

    expect(freshness.status).toBe("partially-stale");
    expect(freshness.staleSourceFiles).toEqual(["src/y.ts"]);

    const injected = applyContextCapsulePrefix(
      "Implement task.",
      {
        path: built.path,
        sha: built.sha,
        token: built.token,
        content: built.document,
      },
      freshness,
    );

    expect(injected).toContain('```src/x.ts\nexport const x = "stable";\n```');
    expect(injected).not.toContain("```src/y.ts\n");
    expect(injected).not.toContain('export const y = "old";');
    expect(injected).toContain('<!-- stale-hint path="src/y.ts" evidence="hash-mismatch" -->');
    expect(injected).toEndWith("Implement task.");
  });
});
