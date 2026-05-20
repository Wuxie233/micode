import { type CapsuleSecretMatch, findCapsuleSecret } from "./redact";
import { applyCapsuleSizeGuard } from "./size-guard";
import type { ContextCapsuleRef } from "./types";

export type SpawnTimeCapsuleSource = "ref" | "legacy";

export interface SpawnTimeCapsuleGuardInput {
  readonly capsule: ContextCapsuleRef;
  readonly source?: SpawnTimeCapsuleSource;
}

export interface SpawnTimeCapsuleGuardOptions {
  readonly budgetBytes?: number;
}

export interface GuardedContextCapsuleRef extends ContextCapsuleRef {
  readonly source: SpawnTimeCapsuleSource;
}

export type SpawnTimeCapsuleGuardResult =
  | {
      readonly ok: true;
      readonly capsule: GuardedContextCapsuleRef;
      readonly warnings: readonly string[];
    }
  | {
      readonly ok: false;
      readonly reason: "secret_detected";
      readonly detail: CapsuleSecretMatch;
    }
  | {
      readonly ok: false;
      readonly reason: "size_budget_exceeded";
      readonly detail: {
        readonly path: string;
        readonly warnings: readonly string[];
        readonly droppedToHints: readonly string[];
      };
    };

export function applySpawnTimeCapsuleGuard(
  input: SpawnTimeCapsuleGuardInput,
  options: SpawnTimeCapsuleGuardOptions = {},
): SpawnTimeCapsuleGuardResult {
  const secret = findCapsuleSecret(input.capsule.content);
  if (secret) return { ok: false, reason: "secret_detected", detail: secret };

  const guarded = applyCapsuleSizeGuard({
    sources: [{ path: input.capsule.path, content: input.capsule.content }],
    budgetBytes: options.budgetBytes,
  });
  const snapshot = guarded.snapshots[0];

  if (!snapshot) {
    return {
      ok: false,
      reason: "size_budget_exceeded",
      detail: {
        path: input.capsule.path,
        warnings: guarded.warnings,
        droppedToHints: guarded.droppedToHints,
      },
    };
  }

  return {
    ok: true,
    capsule: {
      ...input.capsule,
      content: snapshot.content,
      source: input.source ?? "ref",
    },
    warnings: guarded.warnings,
  };
}
