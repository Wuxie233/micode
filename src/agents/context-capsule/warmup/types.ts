/**
 * Public type contract for the optional Context Capsule warmup layer.
 *
 * Warmup is an opt-in, agent-driven prompt-cache experiment that fires the
 * byte-identical capsule prefix plus a minimal "Reply READY only." instruction
 * before a large parallel fan-out so the provider has a chance to establish a
 * shared upstream prefix cache. It is NOT a session-state fork and does NOT
 * replicate hidden KV cache.
 *
 * Token estimate convention: capsuleTokenEstimate = Math.ceil(byteLen / 4)
 * (a rough English-language heuristic). Estimate is informational only; it is
 * never used in policy decisions.
 */

export const WARMUP_READY_INSTRUCTION = "Reply READY only." as const;

export const WARMUP_SKIP_REASONS = [
  "disabled",
  "no_capsule",
  "capsule_stale",
  "capsule_unsafe",
  "fanout_below_threshold",
  "capsule_below_threshold",
  "mixed_capsule_shas",
  "no_target_model",
  "cross_provider_fanout",
] as const;

export type WarmupSkipReason = (typeof WARMUP_SKIP_REASONS)[number];

export function isWarmupSkipReason(value: unknown): value is WarmupSkipReason {
  return typeof value === "string" && (WARMUP_SKIP_REASONS as readonly string[]).includes(value);
}

export const WARMUP_OUTCOMES = ["ready", "non_ready", "timeout", "error", "skipped"] as const;

export type WarmupOutcome = (typeof WARMUP_OUTCOMES)[number];

export function isWarmupOutcome(value: unknown): value is WarmupOutcome {
  return typeof value === "string" && (WARMUP_OUTCOMES as readonly string[]).includes(value);
}

export type WarmupDecision =
  | { readonly verdict: "attempt" }
  | { readonly verdict: "skip"; readonly skipReason: WarmupSkipReason };

export interface WarmupPromptShape {
  readonly capsuleBlock: string;
  readonly instruction: typeof WARMUP_READY_INSTRUCTION;
}

export type Unavailable = "unavailable";

export interface WarmupMetrics {
  readonly attempted: boolean;
  readonly skipReason: WarmupSkipReason | null;
  readonly latencyMs: number | Unavailable;
  readonly model: string;
  readonly providerId: string;
  readonly cachedTokens: number | Unavailable;
  readonly fanoutSize: number;
  readonly capsuleBytes: number | Unavailable;
  readonly capsuleTokenEstimate: number | Unavailable;
  readonly outcome: WarmupOutcome;
}
