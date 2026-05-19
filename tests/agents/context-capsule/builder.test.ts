import { afterEach, describe, expect, it } from "bun:test";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildContextCapsule } from "@/agents/context-capsule/builder";
import { hashText } from "@/agents/context-capsule/format";

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "context-capsule-builder-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { force: true, recursive: true });
});

describe("context capsule builder", () => {
  it("builds frontmatter, body, document, and immutable file artifact", () => {
    const worktree = makeTempDir();
    const outputDir = join(worktree, "capsules");
    const result = buildContextCapsule({
      topic: "Working Context Capsule / Subagent User Prompt Pro",
      lifecycleIssue: 91,
      branch: "issue-91-working-context-capsule",
      headSha: "abc123",
      worktree,
      createdAt: new Date("2026-05-17T00:00:00.000Z"),
      outputDir,
      confirmedFacts: ["Batch 1 approved", "bun 1.3.13 available"],
      sourceFiles: [
        { path: "src/agents/executor.ts", content: "executor source" },
        { path: "src/agents/planner.ts", content: "planner source" },
      ],
    });

    expect(result.status).toBe("fresh");
    if (result.status !== "fresh") throw new Error("expected fresh capsule");

    expect(result.path).toStartWith(outputDir);
    expect(result.path).toEndWith(".md");
    expect(result.frontmatter).toEqual({
      lifecycle_issue: 91,
      conversation_anchor: null,
      generated_by: null,
      dispatch_kind: null,
      parent_capsule: null,
      branch: "issue-91-working-context-capsule",
      head_sha: "abc123",
      worktree,
      created_at: "2026-05-17T00:00:00.000Z",
      source_files: ["src/agents/executor.ts", "src/agents/planner.ts"],
      source_hashes: {
        "src/agents/executor.ts": hashText("executor source"),
        "src/agents/planner.ts": hashText("planner source"),
      },
    });
    expect(result.body).toContain("## Confirmed Facts");
    expect(result.body).toContain("- Batch 1 approved");
    expect(result.body).toContain("## Source Files");
    expect(result.body).toContain(`- \`src/agents/executor.ts\` — sha256: ${hashText("executor source")}`);
    expect(result.document).toContain("source_hashes:");
    expect(result.sha).toBe(hashText(result.document));
    expect(result.token).toHaveLength(16);
    expect(result.warnings).toEqual([]);
    expect(readFileSync(result.path, "utf8")).toBe(result.document);
  });

  it("uses the default shared context-capsules directory under the worktree", () => {
    const worktree = makeTempDir();
    const result = buildContextCapsule({
      topic: "Default Output",
      lifecycleIssue: null,
      branch: "main",
      headSha: "def456",
      worktree,
      createdAt: new Date("2026-05-17T00:00:00.000Z"),
      confirmedFacts: [],
      sourceFiles: [],
    });

    expect(result.status).toBe("fresh");
    if (result.status !== "fresh") throw new Error("expected fresh capsule");
    expect(result.path).toStartWith(join(worktree, "thoughts", "shared", "context-capsules"));
  });

  it("blocks writes when capsule input contains secrets", () => {
    const worktree = makeTempDir();
    const outputDir = join(worktree, "capsules");
    const result = buildContextCapsule({
      topic: "Secret Input",
      lifecycleIssue: 91,
      branch: "issue-91-working-context-capsule",
      headSha: "abc123",
      worktree,
      createdAt: new Date("2026-05-17T00:00:00.000Z"),
      outputDir,
      confirmedFacts: ["Authorization: Bearer abc123"],
      sourceFiles: [{ path: "src/agents/executor.ts", content: "executor source" }],
    });

    expect(result).toEqual({
      status: "blocked",
      reason: "secret_detected",
      detail: "confirmedFacts: authorization_header",
    });
    expect(readdirSync(worktree)).toEqual([]);
  });

  it("warns about soft window ratio without blocking the write", () => {
    const worktree = makeTempDir();
    const result = buildContextCapsule({
      topic: "Large Capsule",
      lifecycleIssue: 91,
      branch: "issue-91-working-context-capsule",
      headSha: "abc123",
      worktree,
      createdAt: new Date("2026-05-17T00:00:00.000Z"),
      softWindowRatio: 1.25,
      confirmedFacts: ["Large but safe context"],
      sourceFiles: [{ path: "src/agents/executor.ts", content: "executor source" }],
    });

    expect(result.status).toBe("fresh");
    if (result.status !== "fresh") throw new Error("expected fresh capsule");
    expect(result.warnings).toEqual(["soft_window_ratio: 1.25"]);
    expect(readFileSync(result.path, "utf8")).toBe(result.document);
  });

  describe("working set", () => {
    it("embeds full-body source snapshots after the legacy sections when budget allows", () => {
      const worktree = makeTempDir();
      const result = buildContextCapsule({
        topic: "Working Set Snapshot",
        lifecycleIssue: 101,
        branch: "issue-101-working-set",
        headSha: "abc123",
        worktree,
        createdAt: new Date("2026-05-19T00:00:00.000Z"),
        confirmedFacts: ["x is exported"],
        sourceFiles: [{ path: "src/x.ts", content: "export const x = 1;" }],
      });

      expect(result.status).toBe("fresh");
      if (result.status !== "fresh") throw new Error("expected fresh capsule");

      expect(result.body.indexOf("## Confirmed Facts")).toBeLessThan(result.body.indexOf("## Source Files"));
      expect(result.body.indexOf("## Source Files")).toBeLessThan(result.body.indexOf("## Working Set"));
      expect(result.document).toContain("```src/x.ts\nexport const x = 1;\n```");
      expect(result.warnings).toEqual([]);
    });

    it("downgrades oversized source snapshots to excerpts and routes warnings", () => {
      const worktree = makeTempDir();
      const big = "y".repeat(600 * 1024);
      const result = buildContextCapsule({
        topic: "Working Set Excerpt",
        lifecycleIssue: 101,
        branch: "issue-101-working-set",
        headSha: "abc123",
        worktree,
        createdAt: new Date("2026-05-19T00:00:00.000Z"),
        confirmedFacts: [],
        sourceFiles: [{ path: "src/big.ts", content: big, summary: "large source" }],
      });

      expect(result.status).toBe("fresh");
      if (result.status !== "fresh") throw new Error("expected fresh capsule");

      expect(result.document).toContain('<!-- excerpt summary="large source" -->');
      expect(result.document).toContain("(truncated by capsule size guard)");
      expect(result.warnings.some((warning) => warning.includes("downgraded to excerpt"))).toBe(true);
    });

    it("preserves caller-provided excerpt intent when the size guard keeps the full body", () => {
      const worktree = makeTempDir();
      const result = buildContextCapsule({
        topic: "Working Set Caller Excerpt",
        lifecycleIssue: 101,
        branch: "issue-101-working-set",
        headSha: "abc123",
        worktree,
        createdAt: new Date("2026-05-19T00:00:00.000Z"),
        confirmedFacts: [],
        sourceFiles: [
          {
            path: "src/excerpt.ts",
            content: "export const excerpt = true;",
            kind: "excerpt",
            lineRange: [10, 12],
            summary: "caller selected relevant lines",
          },
        ],
      });

      expect(result.status).toBe("fresh");
      if (result.status !== "fresh") throw new Error("expected fresh capsule");

      expect(result.document).toContain('<!-- excerpt lines=10-12 summary="caller selected relevant lines" -->');
      expect(result.document).toContain("```src/excerpt.ts\nexport const excerpt = true;\n```");
      expect(result.warnings).toEqual([]);
    });

    it("drops over-budget sources to stale hints without inlining stale bodies", () => {
      const worktree = makeTempDir();
      const sources = Array.from({ length: 40 }, (_, index) => ({
        path: `src/huge-${index}.ts`,
        content: `${index}`.repeat(100 * 1024),
        summary: `huge source ${index}`,
      }));

      const result = buildContextCapsule({
        topic: "Working Set Stale Hints",
        lifecycleIssue: 101,
        branch: "issue-101-working-set",
        headSha: "abc123",
        worktree,
        createdAt: new Date("2026-05-19T00:00:00.000Z"),
        confirmedFacts: [],
        sourceFiles: sources,
      });

      expect(result.status).toBe("fresh");
      if (result.status !== "fresh") throw new Error("expected fresh capsule");

      expect(result.document).toContain("## Working Set");
      expect(result.document).toContain("### Stale Hints");
      expect(result.document).toContain("— evidence: unknown; summary: huge source");
      expect(result.document.includes("```src/huge-39.ts")).toBe(false);
      expect(result.warnings.some((warning) => warning.includes("dropped to stale hint"))).toBe(true);
    });

    it("renders prior queries, do-not-repeat, and rejected hypotheses without source files", () => {
      const worktree = makeTempDir();
      const result = buildContextCapsule({
        topic: "Working Set Queries",
        lifecycleIssue: 101,
        branch: "issue-101-working-set",
        headSha: "abc123",
        worktree,
        createdAt: new Date("2026-05-19T00:00:00.000Z"),
        confirmedFacts: [],
        sourceFiles: [],
        priorQueries: ["grep router"],
        doNotRepeat: ["do not re-locate auth"],
        rejectedHypotheses: ["bug not in middleware"],
      });

      expect(result.status).toBe("fresh");
      if (result.status !== "fresh") throw new Error("expected fresh capsule");

      expect(result.document).toContain("### Prior Queries\n\n- grep router");
      expect(result.document).toContain("### Do Not Repeat\n\n- do not re-locate auth");
      expect(result.document).toContain("### Rejected Hypotheses\n\n- bug not in middleware");
    });

    it("preserves v3 no-working-set body shape when working-set input is empty", () => {
      const worktree = makeTempDir();
      const result = buildContextCapsule({
        topic: "V3 Compatibility",
        lifecycleIssue: 101,
        branch: "issue-101-working-set",
        headSha: "abc123",
        worktree,
        createdAt: new Date("2026-05-19T00:00:00.000Z"),
        confirmedFacts: ["legacy body"],
        sourceFiles: [],
      });

      expect(result.status).toBe("fresh");
      if (result.status !== "fresh") throw new Error("expected fresh capsule");

      expect(result.body).not.toContain("## Working Set");
    });
  });
});
