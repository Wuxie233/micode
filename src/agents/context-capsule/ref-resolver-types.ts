import type { ContextCapsuleRef } from "./types";

/**
 * Input shape accepted by the capsule ref resolver. Exactly one of `ref` or
 * `content` is REQUIRED to be populated:
 *   - `ref` populated, `content` empty/absent → new MVP path: resolver reads
 *     the file at `ref.path`, validates `ref.sha` matches the file content
 *     hash and `ref.token` matches the frontmatter-derived token.
 *   - `content` populated, `ref` empty/absent → legacy path: caller already
 *     supplied the body inline; resolver still runs the safety/size guard.
 *   - Both populated → fail-closed (see Task 1.2 schema + Task 1.3 resolver).
 *   - Both empty/absent → not a capsule task at all; tool.ts treats this as
 *     "no capsule" and skips the resolver.
 */
export interface CapsuleRefInput {
  readonly path: string;
  readonly sha: string;
  readonly token: string;
  /**
   * When non-empty, the caller asserts "this is the body, do not read disk".
   * When empty string, the resolver reads `path` from the capsule store and
   * derives the body itself.
   */
  readonly content: string;
}

export interface ResolvedCapsuleRefOk {
  readonly ok: true;
  readonly capsule: ContextCapsuleRef;
  /** "ref" when the resolver fetched body from disk; "legacy" when caller supplied content. */
  readonly source: "ref" | "legacy";
  /** Bytes of the final body after guard (post size-guard, post stale strip). */
  readonly bodyBytes: number;
}

export type CapsuleResolveFailureReason =
  | "ref_and_content_conflict"
  | "path_outside_allowlist"
  | "capsule_file_missing"
  | "capsule_file_unreadable"
  | "sha_mismatch"
  | "token_mismatch"
  | "secret_detected"
  | "size_budget_exceeded"
  | "non_capsule_file";

export interface ResolvedCapsuleRefError {
  readonly ok: false;
  readonly reason: CapsuleResolveFailureReason;
  readonly detail: string;
}

export type ResolvedCapsuleRefResult = ResolvedCapsuleRefOk | ResolvedCapsuleRefError;
