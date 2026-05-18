import type {
  CapsuleFreshnessEvidence,
  ContextCapsuleFreshnessInput,
  ContextCapsuleFreshnessResult,
  ContextCapsuleSourceFreshness,
} from "./types";

const HARD_DISCARD_REASONS = ["lifecycle_issue_mismatch", "branch_mismatch", "worktree_mismatch"] as const;

function findDiscardReasons(input: ContextCapsuleFreshnessInput): readonly string[] {
  const discardReasons: string[] = [];

  if (input.frontmatter.lifecycle_issue !== input.expectedLifecycleIssue) discardReasons.push(HARD_DISCARD_REASONS[0]);
  if (input.frontmatter.branch !== input.branch) discardReasons.push(HARD_DISCARD_REASONS[1]);
  if (input.frontmatter.worktree !== input.worktree) discardReasons.push(HARD_DISCARD_REASONS[2]);
  if (
    input.expectedConversationAnchor !== undefined &&
    (input.frontmatter.conversation_anchor ?? null) !== input.expectedConversationAnchor
  ) {
    discardReasons.push("conversation_anchor_mismatch");
  }

  return discardReasons;
}

function sortedUnique(values: readonly string[]): readonly string[] {
  return [...new Set(values)].sort((left, right) => left.localeCompare(right));
}

function findStaleSourceFiles(input: ContextCapsuleFreshnessInput): readonly string[] {
  const sourceFiles = new Set([...input.frontmatter.source_files, ...Object.keys(input.frontmatter.source_hashes)]);

  for (const sourceFile of Object.keys(input.sourceHashes)) {
    sourceFiles.add(sourceFile);
  }

  return sortedUnique(
    [...sourceFiles].filter(
      (sourceFile) => input.frontmatter.source_hashes[sourceFile] !== input.sourceHashes[sourceFile],
    ),
  );
}

function classifySource(
  path: string,
  expected: Readonly<Record<string, string>>,
  current: Readonly<Record<string, string>>,
): CapsuleFreshnessEvidence {
  const want = expected[path];
  const have = current[path];
  if (want && have && want === have) return "hash-matched";
  if (want && have && want !== have) return "hash-mismatch";
  if (want && !have) return "missing";
  return "unknown";
}

function buildSourceFreshness(input: ContextCapsuleFreshnessInput): readonly ContextCapsuleSourceFreshness[] {
  const paths = new Set([
    ...input.frontmatter.source_files,
    ...Object.keys(input.frontmatter.source_hashes),
    ...Object.keys(input.sourceHashes),
  ]);

  return [...paths]
    .sort((left, right) => left.localeCompare(right))
    .map((path) => ({
      path,
      evidence: classifySource(path, input.frontmatter.source_hashes, input.sourceHashes),
    }));
}

export function evaluateContextCapsuleFreshness(input: ContextCapsuleFreshnessInput): ContextCapsuleFreshnessResult {
  const discardReasons = findDiscardReasons(input);
  const sourceFreshness = buildSourceFreshness(input);

  if (discardReasons.length > 0) {
    return {
      status: "discarded",
      reasons: discardReasons,
      sourceFreshness,
      staleSourceFiles: [],
    };
  }

  const staleSourceFiles = findStaleSourceFiles(input);
  const reasons: string[] = [];

  if (input.frontmatter.head_sha !== input.headSha) {
    reasons.push("head_sha_changed");
  }
  if (staleSourceFiles.length > 0) {
    reasons.push("source_hashes_changed");
  }

  if (reasons.length > 0) {
    return {
      status: "partially-stale",
      reasons,
      sourceFreshness,
      staleSourceFiles,
    };
  }

  return {
    status: "fresh",
    reasons: [],
    sourceFreshness,
    staleSourceFiles: [],
  };
}
