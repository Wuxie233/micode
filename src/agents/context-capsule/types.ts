export const CAPSULE_STATUSES = ["none", "fresh", "partially-stale", "discarded", "skipped", "blocked"] as const;
export const DISPATCH_KINDS = ["parallel-fanout", "single-subagent", "executor-direct"] as const;
export const GENERATOR_AGENTS = ["brainstormer", "commander", "octto", "executor"] as const;

export type CapsuleStatus = (typeof CAPSULE_STATUSES)[number];
export type CapsuleFreshnessStatus = "fresh" | "partially-stale" | "discarded";
export type DispatchKind = (typeof DISPATCH_KINDS)[number];
export type GeneratorAgent = (typeof GENERATOR_AGENTS)[number];

export const CAPSULE_SOURCE_KINDS = ["full", "excerpt"] as const;
export type CapsuleSourceKind = (typeof CAPSULE_SOURCE_KINDS)[number];

export const CAPSULE_FRESHNESS_EVIDENCE_VALUES = ["hash-matched", "hash-mismatch", "missing", "unknown"] as const;
export type CapsuleFreshnessEvidence = (typeof CAPSULE_FRESHNESS_EVIDENCE_VALUES)[number];

export interface ContextCapsuleFrontmatter {
  readonly lifecycle_issue: number | null;
  readonly branch: string;
  readonly head_sha: string;
  readonly worktree: string;
  readonly created_at: string;
  readonly source_files: readonly string[];
  readonly source_hashes: Readonly<Record<string, string>>;
  readonly conversation_anchor?: string | null;
  readonly generated_by?: GeneratorAgent | null;
  readonly dispatch_kind?: DispatchKind | null;
  readonly parent_capsule?: string | null;
}

export interface ContextCapsuleSource {
  readonly path: string;
  readonly content: string;
}

export interface WorkingSetSourceSnapshot {
  readonly path: string;
  readonly content: string;
  readonly kind?: CapsuleSourceKind;
  readonly lineRange?: readonly [number, number];
  readonly summary?: string;
}

export interface ContextCapsuleBuildInput {
  readonly topic: string;
  readonly lifecycleIssue: number | null;
  readonly branch: string;
  readonly headSha: string;
  readonly worktree: string;
  readonly sourceFiles: readonly (ContextCapsuleSource | WorkingSetSourceSnapshot)[];
  readonly confirmedFacts: readonly string[];
  readonly priorQueries?: readonly string[];
  readonly doNotRepeat?: readonly string[];
  readonly rejectedHypotheses?: readonly string[];
  readonly createdAt?: Date;
  readonly outputDir?: string;
  readonly softWindowRatio?: number;
  readonly conversationAnchor?: string | null;
  readonly generatedBy?: GeneratorAgent | null;
  readonly dispatchKind?: DispatchKind | null;
  readonly parentCapsuleSha?: string | null;
}

export interface BuiltContextCapsule {
  readonly status: "fresh";
  readonly path: string;
  readonly sha: string;
  readonly token: string;
  readonly frontmatter: ContextCapsuleFrontmatter;
  readonly body: string;
  readonly document: string;
  readonly warnings: readonly string[];
}

export interface BlockedContextCapsule {
  readonly status: "blocked";
  readonly reason: string;
  readonly detail?: string;
}

export type BuildContextCapsuleResult = BuiltContextCapsule | BlockedContextCapsule;

export interface ContextCapsuleRef {
  readonly path: string;
  readonly sha: string;
  readonly token: string;
  readonly content: string;
}

export interface ContextCapsuleFreshnessInput {
  readonly expectedLifecycleIssue: number | null;
  readonly expectedConversationAnchor?: string | null;
  readonly branch: string;
  readonly headSha: string;
  readonly worktree: string;
  readonly sourceHashes: Readonly<Record<string, string>>;
  readonly frontmatter: ContextCapsuleFrontmatter;
}

export interface ContextCapsuleFreshnessResult {
  readonly status: CapsuleFreshnessStatus;
  readonly reasons: readonly string[];
  readonly staleSourceFiles: readonly string[];
  readonly sourceFreshness: readonly ContextCapsuleSourceFreshness[];
}

export interface ContextCapsuleReuseMetrics {
  readonly reusedFiles: readonly string[];
  readonly skippedRereads: readonly string[];
  readonly targetedRereads: readonly string[];
  readonly newSearches: readonly string[];
}

export interface ContextCapsuleSourceFreshness {
  readonly path: string;
  readonly evidence: CapsuleFreshnessEvidence;
}

export function isCapsuleStatus(value: string): value is CapsuleStatus {
  return (CAPSULE_STATUSES as readonly string[]).includes(value);
}

export function isCapsuleSourceKind(value: string): value is CapsuleSourceKind {
  return (CAPSULE_SOURCE_KINDS as readonly string[]).includes(value);
}

export function isCapsuleFreshnessEvidence(value: string): value is CapsuleFreshnessEvidence {
  return (CAPSULE_FRESHNESS_EVIDENCE_VALUES as readonly string[]).includes(value);
}

export function isDispatchKind(value: string): value is DispatchKind {
  return (DISPATCH_KINDS as readonly string[]).includes(value);
}

export function isGeneratorAgent(value: string): value is GeneratorAgent {
  return (GENERATOR_AGENTS as readonly string[]).includes(value);
}
