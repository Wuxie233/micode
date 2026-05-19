import type { CapsuleSourceKind } from "./types";

const BYTES_PER_KIB = Number("1024");
const DEFAULT_CAPSULE_SOURCE_BUDGET_KIB = Number("512");
const EXCERPT_WINDOW_KIB = Number("8");

export const DEFAULT_CAPSULE_SOURCE_BUDGET_BYTES = DEFAULT_CAPSULE_SOURCE_BUDGET_KIB * BYTES_PER_KIB;
const HEAD_BYTES = EXCERPT_WINDOW_KIB * BYTES_PER_KIB;
const TAIL_BYTES = EXCERPT_WINDOW_KIB * BYTES_PER_KIB;
const TRUNCATION_MARKER = "\n// … (truncated by capsule size guard) …\n";

export interface CapsuleSizeGuardInput {
  readonly sources: readonly { readonly path: string; readonly content: string }[];
  readonly budgetBytes?: number;
}

export interface CapsuleSizeGuardSnapshot {
  readonly path: string;
  readonly content: string;
  readonly kind: CapsuleSourceKind;
}

export interface CapsuleSizeGuardResult {
  readonly snapshots: readonly CapsuleSizeGuardSnapshot[];
  readonly droppedToHints: readonly string[];
  readonly warnings: readonly string[];
}

function byteLength(text: string): number {
  return Buffer.byteLength(text, "utf8");
}

function makeExcerpt(content: string): string {
  if (byteLength(content) <= HEAD_BYTES + TAIL_BYTES + TRUNCATION_MARKER.length) return content;
  const head = content.slice(0, HEAD_BYTES);
  const tail = content.slice(-TAIL_BYTES);
  return `${head}${TRUNCATION_MARKER}${tail}`;
}

export function applyCapsuleSizeGuard(input: CapsuleSizeGuardInput): CapsuleSizeGuardResult {
  const budget = input.budgetBytes ?? DEFAULT_CAPSULE_SOURCE_BUDGET_BYTES;
  let used = 0;
  const snapshots: CapsuleSizeGuardSnapshot[] = [];
  const droppedToHints: string[] = [];
  const warnings: string[] = [];

  for (const source of input.sources) {
    const fullSize = byteLength(source.content);
    if (used + fullSize <= budget) {
      snapshots.push({ path: source.path, content: source.content, kind: "full" });
      used += fullSize;
      continue;
    }

    const excerpt = makeExcerpt(source.content);
    const excerptSize = byteLength(excerpt);
    if (used + excerptSize <= budget) {
      snapshots.push({ path: source.path, content: excerpt, kind: "excerpt" });
      used += excerptSize;
      warnings.push(`size-guard: ${source.path} downgraded to excerpt (${fullSize} -> ${excerptSize} bytes)`);
      continue;
    }

    droppedToHints.push(source.path);
    warnings.push(`size-guard: ${source.path} dropped to stale hint (over budget)`);
  }

  return { snapshots, droppedToHints, warnings };
}
