import { renderContextCapsulePrefix } from "@/agents/context-capsule/injector";
import { assertCapsuleSafe } from "@/agents/context-capsule/redact";
import type { ContextCapsuleRef } from "@/agents/context-capsule/types";
import { WARMUP_READY_INSTRUCTION, type WarmupPromptShape } from "./types";

const STALE_HINT_MARKER = "<!-- stale-hint ";

export class WarmupStaleError extends Error {
  constructor(message = "Capsule contains stale-hint marker; warmup requires a fresh capsule") {
    super(message);
    this.name = "WarmupStaleError";
  }
}

export class WarmupUnsafeError extends Error {
  constructor(message = "Capsule body failed warmup-time safety post-check") {
    super(message);
    this.name = "WarmupUnsafeError";
  }
}

/**
 * Build the warmup prompt for the given capsule.
 *
 * The returned `capsuleBlock` is byte-identical to what each parallel worker
 * receives via `applyContextCapsulePrefix(prompt, capsule)`. Appending the
 * frozen `WARMUP_READY_INSTRUCTION` is the entire body of the warmup request:
 * no task description, no spawn-meta, no context-brief, no per-task delta.
 *
 * Throws WarmupStaleError when the capsule body or rendered block contains a
 * stale-hint marker (warmup is for fresh capsules only). Throws
 * WarmupUnsafeError when the warmup-time safety post-check detects a forbidden
 * token.
 */
export function buildWarmupPrompt(capsule: ContextCapsuleRef): WarmupPromptShape {
  if (capsule.content.includes(STALE_HINT_MARKER)) {
    throw new WarmupStaleError();
  }
  const contentSafety = assertCapsuleSafe(capsule.content);
  if (!contentSafety.ok) {
    throw new WarmupUnsafeError();
  }

  const capsuleBlock = renderContextCapsulePrefix(capsule);
  if (capsuleBlock.includes(STALE_HINT_MARKER)) {
    throw new WarmupStaleError();
  }
  const blockSafety = assertCapsuleSafe(capsuleBlock);
  if (!blockSafety.ok) {
    throw new WarmupUnsafeError();
  }

  return {
    capsuleBlock,
    instruction: WARMUP_READY_INSTRUCTION,
  };
}
