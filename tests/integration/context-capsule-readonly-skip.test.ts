import { describe, expect, it } from "bun:test";
import { buildContextCapsule, evaluateContextCapsuleFreshness, hashText } from "@/agents/context-capsule";
import { CONTEXT_CAPSULE_PROTOCOL } from "@/agents/context-capsule-protocol";
import { IMPLEMENTER_CAPSULE_CONTRACT } from "@/agents/implementer-capsule-contract";

describe("context capsule read-only skip eligibility", () => {
  it("records hash-matched evidence for a sufficient read-only source snapshot", () => {
    const sourcePath = "src/agents/context-capsule-protocol.ts";
    const sourceContent = "read-only sufficient context capsule source snapshot";
    const worktree = "/tmp/context-capsule-readonly-skip-worktree";

    const capsule = buildContextCapsule({
      topic: "Read-only skip eligibility",
      lifecycleIssue: 101,
      branch: "issue-101-agent-driven-working-set-context-capsule",
      headSha: "abc123",
      worktree,
      createdAt: new Date("2026-05-19T00:00:00.000Z"),
      confirmedFacts: ["read-only worker may rely on sufficient hash-matched capsule evidence"],
      sourceFiles: [{ path: sourcePath, content: sourceContent }],
    });

    expect(capsule.status).toBe("fresh");
    if (capsule.status !== "fresh") throw new Error("expected fresh capsule");

    expect(capsule.frontmatter.source_hashes).toEqual({
      [sourcePath]: hashText(sourceContent),
    });
    expect(
      evaluateContextCapsuleFreshness({
        expectedLifecycleIssue: 101,
        branch: "issue-101-agent-driven-working-set-context-capsule",
        headSha: "abc123",
        worktree,
        sourceHashes: { [sourcePath]: hashText(sourceContent) },
        frontmatter: capsule.frontmatter,
      }),
    ).toEqual({
      status: "fresh",
      reasons: [],
      staleSourceFiles: [],
      sourceFreshness: [{ path: sourcePath, evidence: "hash-matched" }],
    });
  });

  it("allows only read-only exact reread skips when the source is hash-matched and sufficient", () => {
    expect(CONTEXT_CAPSULE_PROTOCOL).toContain(
      "Read-only analysis MAY skip an exact reread when the capsule has a hash-matched source snapshot that is sufficient",
    );
    expect(CONTEXT_CAPSULE_PROTOCOL).toContain(
      "Any stale, partial, missing, or hash-mismatched source requires targeted reread before relying on that source",
    );
    expect(CONTEXT_CAPSULE_PROTOCOL).toContain("agents decide whether a capsule is sufficient for a specific task");
  });

  it("forbids mutation implementers from skipping target reads even with hash-matched evidence", () => {
    expect(CONTEXT_CAPSULE_PROTOCOL).toContain(
      "Mutation implementers MUST targeted-read the exact target file before editing, even when the capsule is fresh",
    );
    expect(IMPLEMENTER_CAPSULE_CONTRACT).toContain(
      "MUST targeted-read every file before editing or writing it, even if the capsule says the file is hash-matched",
    );
    expect(IMPLEMENTER_CAPSULE_CONTRACT).toContain(
      "skipped_rereads may include only non-target, non-mutated files whose hash-matched capsule summary was sufficient",
    );
    expect(IMPLEMENTER_CAPSULE_CONTRACT).toContain(
      "MUST NOT include files you edited, wrote, verified, or relied on because of a stale-hint",
    );
  });
});
