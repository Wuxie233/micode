import { describe, expect, it } from "bun:test";
import { evaluateContextCapsuleFreshness } from "@/agents/context-capsule/freshness";
import type { ContextCapsuleFreshnessInput, ContextCapsuleFrontmatter } from "@/agents/context-capsule/types";

function frontmatter(overrides: Partial<ContextCapsuleFrontmatter> = {}): ContextCapsuleFrontmatter {
  return {
    lifecycle_issue: 91,
    branch: "issue-91-working-context-capsule",
    head_sha: "abc123",
    worktree: "/root/CODE/issue-91-working-context-capsule",
    created_at: "2026-05-17T00:00:00.000Z",
    source_files: ["src/agents/executor.ts", "src/agents/planner.ts"],
    source_hashes: {
      "src/agents/executor.ts": "executor-hash",
      "src/agents/planner.ts": "planner-hash",
    },
    ...overrides,
  };
}

function input(overrides: Partial<ContextCapsuleFreshnessInput> = {}): ContextCapsuleFreshnessInput {
  return {
    expectedLifecycleIssue: 91,
    branch: "issue-91-working-context-capsule",
    headSha: "abc123",
    worktree: "/root/CODE/issue-91-working-context-capsule",
    sourceHashes: {
      "src/agents/executor.ts": "executor-hash",
      "src/agents/planner.ts": "planner-hash",
    },
    frontmatter: frontmatter(),
    ...overrides,
  };
}

describe("context capsule freshness", () => {
  it("returns fresh for an exact lifecycle, branch, worktree, HEAD, and source hash match", () => {
    expect(evaluateContextCapsuleFreshness(input())).toEqual({
      status: "fresh",
      reasons: [],
      sourceFreshness: [
        { path: "src/agents/executor.ts", evidence: "hash-matched" },
        { path: "src/agents/planner.ts", evidence: "hash-matched" },
      ],
      staleSourceFiles: [],
    });
  });

  it("returns partially-stale for HEAD and source hash drift with sorted stale source files", () => {
    expect(
      evaluateContextCapsuleFreshness(
        input({
          headSha: "def456",
          sourceHashes: {
            "src/agents/planner.ts": "new-planner-hash",
            "src/agents/executor.ts": "new-executor-hash",
          },
        }),
      ),
    ).toEqual({
      status: "partially-stale",
      reasons: ["head_sha_changed", "source_hashes_changed"],
      sourceFreshness: [
        { path: "src/agents/executor.ts", evidence: "hash-mismatch" },
        { path: "src/agents/planner.ts", evidence: "hash-mismatch" },
      ],
      staleSourceFiles: ["src/agents/executor.ts", "src/agents/planner.ts"],
    });
  });

  it("hard-discards when the lifecycle issue does not match", () => {
    expect(evaluateContextCapsuleFreshness(input({ expectedLifecycleIssue: 92 }))).toEqual({
      status: "discarded",
      reasons: ["lifecycle_issue_mismatch"],
      sourceFreshness: [
        { path: "src/agents/executor.ts", evidence: "hash-matched" },
        { path: "src/agents/planner.ts", evidence: "hash-matched" },
      ],
      staleSourceFiles: [],
    });
  });

  it("hard-discards when the branch does not match", () => {
    expect(evaluateContextCapsuleFreshness(input({ branch: "issue-92-other-work" }))).toEqual({
      status: "discarded",
      reasons: ["branch_mismatch"],
      sourceFreshness: [
        { path: "src/agents/executor.ts", evidence: "hash-matched" },
        { path: "src/agents/planner.ts", evidence: "hash-matched" },
      ],
      staleSourceFiles: [],
    });
  });

  it("hard-discards when the worktree does not match", () => {
    expect(evaluateContextCapsuleFreshness(input({ worktree: "/root/CODE/issue-92-other-work" }))).toEqual({
      status: "discarded",
      reasons: ["worktree_mismatch"],
      sourceFreshness: [
        { path: "src/agents/executor.ts", evidence: "hash-matched" },
        { path: "src/agents/planner.ts", evidence: "hash-matched" },
      ],
      staleSourceFiles: [],
    });
  });

  it("hard-discards when the expected conversation anchor does not match", () => {
    expect(
      evaluateContextCapsuleFreshness(
        input({
          expectedConversationAnchor: "anchor-current",
          frontmatter: frontmatter({ conversation_anchor: "anchor-old" }),
        }),
      ),
    ).toEqual({
      status: "discarded",
      reasons: ["conversation_anchor_mismatch"],
      sourceFreshness: [
        { path: "src/agents/executor.ts", evidence: "hash-matched" },
        { path: "src/agents/planner.ts", evidence: "hash-matched" },
      ],
      staleSourceFiles: [],
    });
  });

  it("treats a missing frontmatter conversation anchor as null when comparing", () => {
    expect(
      evaluateContextCapsuleFreshness(
        input({
          expectedConversationAnchor: "anchor-current",
          frontmatter: frontmatter(),
        }),
      ),
    ).toEqual({
      status: "discarded",
      reasons: ["conversation_anchor_mismatch"],
      sourceFreshness: [
        { path: "src/agents/executor.ts", evidence: "hash-matched" },
        { path: "src/agents/planner.ts", evidence: "hash-matched" },
      ],
      staleSourceFiles: [],
    });
  });

  it("returns fresh when the expected conversation anchor is null and frontmatter omits it", () => {
    expect(evaluateContextCapsuleFreshness(input({ expectedConversationAnchor: null }))).toEqual({
      status: "fresh",
      reasons: [],
      sourceFreshness: [
        { path: "src/agents/executor.ts", evidence: "hash-matched" },
        { path: "src/agents/planner.ts", evidence: "hash-matched" },
      ],
      staleSourceFiles: [],
    });
  });

  it("does not check conversation anchor when expected is undefined for v1 compatibility", () => {
    expect(
      evaluateContextCapsuleFreshness(
        input({
          frontmatter: frontmatter({ conversation_anchor: "anchor-old" }),
        }),
      ),
    ).toEqual({
      status: "fresh",
      reasons: [],
      sourceFreshness: [
        { path: "src/agents/executor.ts", evidence: "hash-matched" },
        { path: "src/agents/planner.ts", evidence: "hash-matched" },
      ],
      staleSourceFiles: [],
    });
  });
});

const baseFrontmatter: ContextCapsuleFrontmatter = {
  lifecycle_issue: 101,
  branch: "main",
  head_sha: "h1",
  worktree: "/w",
  created_at: "2026-05-19T00:00:00.000Z",
  source_files: ["a.ts", "b.ts"],
  source_hashes: { "a.ts": "hashA", "b.ts": "hashB" },
  conversation_anchor: null,
  generated_by: null,
  dispatch_kind: null,
  parent_capsule: null,
};

describe("evaluateContextCapsuleFreshness v4 per-source evidence", () => {
  it("classifies hash-matched, hash-mismatch, missing, and unknown together", () => {
    const result = evaluateContextCapsuleFreshness({
      expectedLifecycleIssue: 101,
      branch: "main",
      headSha: "h1",
      worktree: "/w",
      sourceHashes: { "a.ts": "hashA", "b.ts": "hashB-new", "c.ts": "hashC" },
      frontmatter: baseFrontmatter,
    });

    const by = Object.fromEntries(result.sourceFreshness.map((entry) => [entry.path, entry.evidence]));
    expect(by["a.ts"]).toBe("hash-matched");
    expect(by["b.ts"]).toBe("hash-mismatch");
    expect(by["c.ts"]).toBe("unknown");
  });

  it("reports missing when capsule path has empty current hash (file gone)", () => {
    const result = evaluateContextCapsuleFreshness({
      expectedLifecycleIssue: 101,
      branch: "main",
      headSha: "h1",
      worktree: "/w",
      sourceHashes: { "a.ts": "hashA", "b.ts": "" },
      frontmatter: baseFrontmatter,
    });

    const by = Object.fromEntries(result.sourceFreshness.map((entry) => [entry.path, entry.evidence]));
    expect(by["b.ts"]).toBe("missing");
  });

  it("preserves existing discarded / partially-stale / fresh status semantics", () => {
    const fresh = evaluateContextCapsuleFreshness({
      expectedLifecycleIssue: 101,
      branch: "main",
      headSha: "h1",
      worktree: "/w",
      sourceHashes: { "a.ts": "hashA", "b.ts": "hashB" },
      frontmatter: baseFrontmatter,
    });
    expect(fresh.status).toBe("fresh");

    const stale = evaluateContextCapsuleFreshness({
      expectedLifecycleIssue: 101,
      branch: "main",
      headSha: "h1",
      worktree: "/w",
      sourceHashes: { "a.ts": "hashA", "b.ts": "different" },
      frontmatter: baseFrontmatter,
    });
    expect(stale.status).toBe("partially-stale");

    const discarded = evaluateContextCapsuleFreshness({
      expectedLifecycleIssue: 999,
      branch: "main",
      headSha: "h1",
      worktree: "/w",
      sourceHashes: { "a.ts": "hashA", "b.ts": "hashB" },
      frontmatter: baseFrontmatter,
    });
    expect(discarded.status).toBe("discarded");
  });
});
