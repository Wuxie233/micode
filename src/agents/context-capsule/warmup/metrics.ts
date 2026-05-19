import type { ContextCapsuleRef } from "@/agents/context-capsule/types";
import type { WarmupRunnerResult } from "./runner";
import type { WarmupDecision, WarmupMetrics } from "./types";

const TOKEN_ESTIMATE_BYTES_PER_TOKEN = 4;

export interface AssembleWarmupMetricsInput {
  readonly decision: WarmupDecision;
  /** Null when decision.verdict === "skip" (runner was never called). */
  readonly runnerResult: WarmupRunnerResult | null;
  /** Null when decision.verdict === "skip" with skipReason "no_capsule". */
  readonly capsule: ContextCapsuleRef | null;
  /** Null when decision.verdict === "skip" with skipReason "no_target_model". */
  readonly model: { readonly providerId: string; readonly modelId: string } | null;
  readonly fanoutSize: number;
}

function capsuleByteLength(capsule: ContextCapsuleRef | null): number | "unavailable" {
  if (capsule === null) return "unavailable";
  return Buffer.byteLength(capsule.content, "utf8");
}

function capsuleTokenEstimate(bytes: number | "unavailable"): number | "unavailable" {
  if (bytes === "unavailable") return "unavailable";
  return Math.ceil(bytes / TOKEN_ESTIMATE_BYTES_PER_TOKEN);
}

function unavailableMetrics(input: AssembleWarmupMetricsInput, bytes: number | "unavailable"): WarmupMetrics {
  return {
    attempted: true,
    skipReason: null,
    latencyMs: "unavailable",
    model: input.model?.modelId ?? "unavailable",
    providerId: input.model?.providerId ?? "unavailable",
    cachedTokens: "unavailable",
    fanoutSize: input.fanoutSize,
    capsuleBytes: bytes,
    capsuleTokenEstimate: capsuleTokenEstimate(bytes),
    outcome: "error",
  };
}

function skippedMetrics(input: AssembleWarmupMetricsInput, bytes: number | "unavailable"): WarmupMetrics {
  return {
    attempted: false,
    skipReason: input.decision.verdict === "skip" ? input.decision.skipReason : null,
    latencyMs: "unavailable",
    model: "unavailable",
    providerId: "unavailable",
    cachedTokens: "unavailable",
    fanoutSize: input.fanoutSize,
    capsuleBytes: bytes,
    capsuleTokenEstimate: capsuleTokenEstimate(bytes),
    outcome: "skipped",
  };
}

export function assembleWarmupMetrics(input: AssembleWarmupMetricsInput): WarmupMetrics {
  const bytes = capsuleByteLength(input.capsule);
  const estimate = capsuleTokenEstimate(bytes);

  if (input.decision.verdict === "skip") {
    return skippedMetrics(input, bytes);
  }

  const runner = input.runnerResult;
  // Defensive: when attempt verdict but runner missing (shouldn't happen in production), treat as error.
  if (runner === null) {
    return unavailableMetrics(input, bytes);
  }

  return {
    attempted: true,
    skipReason: null,
    latencyMs: runner.latencyMs,
    model: input.model?.modelId ?? "unavailable",
    providerId: input.model?.providerId ?? "unavailable",
    cachedTokens: runner.outcome === "ready" ? runner.cachedTokens : "unavailable",
    fanoutSize: input.fanoutSize,
    capsuleBytes: bytes,
    capsuleTokenEstimate: estimate,
    outcome: runner.outcome,
  };
}
