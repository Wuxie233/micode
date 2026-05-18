import { describe, expect, it } from "bun:test";
import { evaluateContextCapsuleFreshness, hashText } from "@/agents/context-capsule";
import { CONTEXT_CAPSULE_PROTOCOL } from "@/agents/context-capsule-protocol";

describe("context capsule targeted reread path integration", () => {
  it("reports only the changed source path as stale", () => {
    const executorSource = "executor confirmed context";
    const plannerSource = "planner confirmed context";
    const reviewerSource = "reviewer confirmed context";

    const result = evaluateContextCapsuleFreshness({
      expectedLifecycleIssue: 101,
      branch: "issue-101-agent-driven-working-set-capsule",
      headSha: "abc123",
      worktree: "/root/CODE/micode",
      sourceHashes: {
        "src/agents/executor.ts": hashText(executorSource),
        "src/agents/planner.ts": hashText("planner confirmed context changed"),
        "src/agents/reviewer.ts": hashText(reviewerSource),
      },
      frontmatter: {
        lifecycle_issue: 101,
        branch: "issue-101-agent-driven-working-set-capsule",
        head_sha: "abc123",
        worktree: "/root/CODE/micode",
        created_at: "2026-05-19T00:00:00.000Z",
        source_files: ["src/agents/executor.ts", "src/agents/planner.ts", "src/agents/reviewer.ts"],
        source_hashes: {
          "src/agents/executor.ts": hashText(executorSource),
          "src/agents/planner.ts": hashText(plannerSource),
          "src/agents/reviewer.ts": hashText(reviewerSource),
        },
        conversation_anchor: "issue-101-anchor",
        generated_by: "executor",
        dispatch_kind: "parallel-fanout",
        parent_capsule: null,
      },
    });

    expect(result.status).toBe("partially-stale");
    expect(result.reasons).toEqual(["source_hashes_changed"]);
    expect(result.staleSourceFiles).toEqual(["src/agents/planner.ts"]);
    expect(result.sourceFreshness).toEqual([
      { path: "src/agents/executor.ts", evidence: "hash-matched" },
      { path: "src/agents/planner.ts", evidence: "hash-mismatch" },
      { path: "src/agents/reviewer.ts", evidence: "hash-matched" },
    ]);
  });

  it("instructs workers to targeted reread affected stale files instead of doing a full working-set rescan", () => {
    expect(CONTEXT_CAPSULE_PROTOCOL).toContain("requires targeted reread of only the affected source files");
    expect(CONTEXT_CAPSULE_PROTOCOL).toContain("must not trigger a full working-set rescan");
  });
});
