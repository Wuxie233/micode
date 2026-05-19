import type { ContextCapsuleRef } from "@/agents/context-capsule/types";
import type { WarmupDecision, WarmupSkipReason } from "./types";

export interface WarmupTargetModel {
  readonly providerId: string;
  readonly modelId: string;
}

export interface DecideWarmupInput {
  /** Master switch from config + override. False short-circuits to "skip:disabled". */
  readonly enabled: boolean;
  /** True when the user explicitly asked for warmup in the current turn (bypasses size/fanout thresholds, not safety). */
  readonly explicitRequest: boolean;
  /** Minimum fan-out size required to attempt warmup. Default 4. */
  readonly fanoutThreshold: number;
  /** Minimum capsule body byte length required to attempt warmup. Default 6144. */
  readonly capsuleBytesThreshold: number;
  /** Number of parallel tasks the coordinator is about to fan out. */
  readonly fanoutSize: number;
  /** Map from capsule SHA → ref (for body-size lookup). */
  readonly capsuleRefsBySha: Readonly<Record<string, ContextCapsuleRef>>;
  /** Per-task capsule SHAs (one entry per fan-out task; "" or missing means task has no capsule). */
  readonly perTaskShas: readonly string[];
  /** The resolved target model for the fan-out (after spawn_agent task.model resolution). null when not resolvable. */
  readonly targetModel: WarmupTargetModel | null;
  /** Per-task resolved providerIds. Used to detect cross-provider fan-out. */
  readonly perTaskProviders: readonly string[];
  /** True when the capsule freshness layer flagged the capsule as stale or partially-stale. */
  readonly capsuleStale: boolean;
  /** True when the capsule passed safety check but the warmup-side guardrail still detects a secret/unsafe artifact. */
  readonly capsuleUnsafe: boolean;
}

function skip(reason: WarmupSkipReason): WarmupDecision {
  return { verdict: "skip", skipReason: reason };
}

function uniqueShas(perTaskShas: readonly string[]): readonly string[] {
  return Array.from(new Set(perTaskShas.filter((sha) => sha.length > 0)));
}

function uniqueProviders(perTaskProviders: readonly string[]): readonly string[] {
  return Array.from(new Set(perTaskProviders.filter((p) => p.length > 0)));
}

function capsuleSkipReason(input: DecideWarmupInput, shas: readonly string[]): WarmupSkipReason | null {
  if (shas.length === 0 || Object.keys(input.capsuleRefsBySha).length === 0) return "no_capsule";
  if (shas.length > 1) return "mixed_capsule_shas";
  if (!input.capsuleRefsBySha[shas[0]]) return "no_capsule";
  return null;
}

function safetySkipReason(input: DecideWarmupInput): WarmupSkipReason | null {
  if (input.capsuleStale) return "capsule_stale";
  if (input.capsuleUnsafe) return "capsule_unsafe";
  return null;
}

function thresholdSkipReason(input: DecideWarmupInput, ref: ContextCapsuleRef): WarmupSkipReason | null {
  if (input.explicitRequest) return null;
  if (input.fanoutSize < input.fanoutThreshold) return "fanout_below_threshold";
  if (Buffer.byteLength(ref.content, "utf8") < input.capsuleBytesThreshold) return "capsule_below_threshold";
  return null;
}

function modelSkipReason(input: DecideWarmupInput): WarmupSkipReason | null {
  if (input.targetModel === null) return "no_target_model";
  if (uniqueProviders(input.perTaskProviders).length > 1) return "cross_provider_fanout";
  return null;
}

export function decideWarmup(input: DecideWarmupInput): WarmupDecision {
  // Branch order matters: safety / structural reasons first, then user-bypass thresholds.
  if (!input.enabled) return skip("disabled");

  const shas = uniqueShas(input.perTaskShas);
  const capsule = capsuleSkipReason(input, shas);
  if (capsule !== null) return skip(capsule);

  const safety = safetySkipReason(input);
  if (safety !== null) return skip(safety);

  const model = modelSkipReason(input);
  if (model !== null) return skip(model);

  const threshold = thresholdSkipReason(input, input.capsuleRefsBySha[shas[0]]);
  if (threshold !== null) return skip(threshold);

  return { verdict: "attempt" };
}
