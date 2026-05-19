import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createCapsuleToken, hashText, renderCapsuleDocument, slugifyCapsuleTopic } from "./format";
import { assertCapsuleSafe, assertCapsuleSafeStrings } from "./redact";
import { applyCapsuleSizeGuard } from "./size-guard";
import type {
  BuildContextCapsuleResult,
  BuiltContextCapsule,
  ContextCapsuleBuildInput,
  ContextCapsuleFrontmatter,
  ContextCapsuleSource,
  WorkingSetSourceSnapshot,
} from "./types";
import { renderWorkingSetSection, type WorkingSetSnapshotRender, type WorkingSetStaleHint } from "./working-set";

const DEFAULT_OUTPUT_DIR = join("thoughts", "shared", "context-capsules");
const SOFT_WINDOW_WARNING_THRESHOLD = 1;

function getOutputDir(input: ContextCapsuleBuildInput): string {
  return input.outputDir ?? join(input.worktree, DEFAULT_OUTPUT_DIR);
}

function buildSourceHashes(input: ContextCapsuleBuildInput): Readonly<Record<string, string>> {
  return Object.fromEntries(input.sourceFiles.map((source) => [source.path, hashText(source.content)]));
}

function buildFrontmatter(input: ContextCapsuleBuildInput): ContextCapsuleFrontmatter {
  return {
    lifecycle_issue: input.lifecycleIssue,
    conversation_anchor: input.conversationAnchor ?? null,
    generated_by: input.generatedBy ?? null,
    dispatch_kind: input.dispatchKind ?? null,
    parent_capsule: input.parentCapsuleSha ?? null,
    branch: input.branch,
    head_sha: input.headSha,
    worktree: input.worktree,
    created_at: (input.createdAt ?? new Date()).toISOString(),
    source_files: input.sourceFiles.map((source) => source.path).sort(),
    source_hashes: buildSourceHashes(input),
  };
}

function renderBullets(values: readonly string[], emptyText: string): string {
  if (values.length === 0) return `- ${emptyText}`;
  return values.map((value) => `- ${value}`).join("\n");
}

function renderSourceFiles(frontmatter: ContextCapsuleFrontmatter): string {
  if (frontmatter.source_files.length === 0) return "- none";
  return frontmatter.source_files
    .map((path) => `- \`${path}\` — sha256: ${frontmatter.source_hashes[path] ?? "missing"}`)
    .join("\n");
}

function isWorkingSetSnapshot(
  source: ContextCapsuleSource | WorkingSetSourceSnapshot,
): source is WorkingSetSourceSnapshot {
  return "kind" in source || "lineRange" in source || "summary" in source;
}

function hasWorkingSetInput(input: ContextCapsuleBuildInput): boolean {
  return (
    input.sourceFiles.length > 0 ||
    (input.priorQueries?.length ?? 0) > 0 ||
    (input.doNotRepeat?.length ?? 0) > 0 ||
    (input.rejectedHypotheses?.length ?? 0) > 0
  );
}

function findOriginalSource(
  input: ContextCapsuleBuildInput,
  path: string,
): ContextCapsuleSource | WorkingSetSourceSnapshot | undefined {
  return input.sourceFiles.find((source) => source.path === path);
}

function buildWorkingSet(input: ContextCapsuleBuildInput): {
  readonly section: string;
  readonly warnings: readonly string[];
} {
  const guard = applyCapsuleSizeGuard({
    sources: input.sourceFiles.map((source) => ({ path: source.path, content: source.content })),
  });

  const freshSnapshots: WorkingSetSnapshotRender[] = guard.snapshots.map((snapshot) => {
    const original = findOriginalSource(input, snapshot.path);
    const workingSetOriginal = original && isWorkingSetSnapshot(original) ? original : undefined;
    return {
      path: snapshot.path,
      content: snapshot.content,
      kind: workingSetOriginal?.kind === "excerpt" ? "excerpt" : snapshot.kind,
      lineRange: workingSetOriginal?.lineRange,
      summary: workingSetOriginal?.summary,
    };
  });

  const staleHints: WorkingSetStaleHint[] = guard.droppedToHints.map((path) => {
    const original = findOriginalSource(input, path);
    return {
      path,
      evidence: "unknown",
      summary: original && isWorkingSetSnapshot(original) ? original.summary : undefined,
    };
  });

  return {
    section: renderWorkingSetSection({
      freshSnapshots,
      staleHints,
      priorQueries: input.priorQueries ?? [],
      doNotRepeat: input.doNotRepeat ?? [],
      rejectedHypotheses: input.rejectedHypotheses ?? [],
    }),
    warnings: guard.warnings,
  };
}

function renderCapsuleBody(
  input: ContextCapsuleBuildInput,
  frontmatter: ContextCapsuleFrontmatter,
  workingSetSection?: string,
): string {
  const parts = [
    "## Confirmed Facts",
    "",
    renderBullets(input.confirmedFacts, "none"),
    "",
    "## Source Files",
    "",
    renderSourceFiles(frontmatter),
  ];

  if (workingSetSection) parts.push("", workingSetSection);

  return parts.join("\n");
}

function findUnsafeInput(input: ContextCapsuleBuildInput): { readonly scope: string; readonly reason: string } | null {
  for (const fact of input.confirmedFacts) {
    const result = assertCapsuleSafe(fact);
    if (!result.ok) return { scope: "confirmedFacts", reason: result.match.reason };
  }

  for (const source of input.sourceFiles) {
    const result = assertCapsuleSafe(source.content);
    if (!result.ok) return { scope: `sourceFiles:${source.path}`, reason: result.match.reason };
  }

  for (const [scope, values] of [
    ["priorQueries", input.priorQueries ?? []],
    ["doNotRepeat", input.doNotRepeat ?? []],
    ["rejectedHypotheses", input.rejectedHypotheses ?? []],
  ] as const) {
    const result = assertCapsuleSafeStrings(values, scope);
    if (!result.ok) return { scope: `${result.scope}:${result.index}`, reason: result.reason };
  }

  return null;
}

function buildWarnings(input: ContextCapsuleBuildInput): readonly string[] {
  if (input.softWindowRatio === undefined || input.softWindowRatio <= SOFT_WINDOW_WARNING_THRESHOLD) return [];
  return [`soft_window_ratio: ${input.softWindowRatio}`];
}

function mergeWarnings(input: ContextCapsuleBuildInput, workingSetWarnings: readonly string[]): readonly string[] {
  return [...buildWarnings(input), ...workingSetWarnings];
}

function findStaleBodyLeak(document: string): string | null {
  const marker = "\n### Stale Hints\n\n";
  const start = document.indexOf(marker);
  if (start === -1) return null;

  const sectionStart = start + marker.length;
  const nextSection = document.indexOf("\n### ", sectionStart);
  const staleHintsSection = document.slice(sectionStart, nextSection === -1 ? undefined : nextSection);

  for (const match of staleHintsSection.matchAll(/^- `([^`]+)` — evidence:/gm)) {
    const path = match[1];
    if (document.includes(`\`\`\`${path}\n`)) return path;
  }

  return null;
}

function makeCapsulePath(outputDir: string, input: ContextCapsuleBuildInput, token: string): string {
  let issuePrefix: string;
  if (input.lifecycleIssue !== null) {
    issuePrefix = `issue-${input.lifecycleIssue}`;
  } else if (input.conversationAnchor) {
    issuePrefix = `conv-${slugifyCapsuleTopic(input.conversationAnchor)}`;
  } else {
    issuePrefix = "no-issue";
  }

  const topicSlug = slugifyCapsuleTopic(input.topic);
  return join(outputDir, `${issuePrefix}-${topicSlug}-${token}.md`);
}

function buildCapsuleDocument(input: ContextCapsuleBuildInput): {
  readonly frontmatter: ContextCapsuleFrontmatter;
  readonly document: string;
  readonly body: string;
  readonly warnings: readonly string[];
} {
  const frontmatter = buildFrontmatter(input);
  const workingSet = hasWorkingSetInput(input) ? buildWorkingSet(input) : null;
  const body = renderCapsuleBody(input, frontmatter, workingSet?.section);
  return {
    frontmatter,
    body,
    document: renderCapsuleDocument(frontmatter, body),
    warnings: mergeWarnings(input, workingSet?.warnings ?? []),
  };
}

function blockResult(reason: "secret_detected" | "stale_body_leak", detail: string): BuildContextCapsuleResult {
  return { status: "blocked", reason, detail };
}

function writeImmutableFile(path: string, document: string): void {
  if (existsSync(path)) return;
  mkdirSync(join(path, ".."), { recursive: true });
  writeFileSync(path, document, "utf8");
}

export function buildContextCapsule(input: ContextCapsuleBuildInput): BuildContextCapsuleResult {
  const unsafeInput = findUnsafeInput(input);
  if (unsafeInput) {
    return blockResult("secret_detected", `${unsafeInput.scope}: ${unsafeInput.reason}`);
  }

  const built = buildCapsuleDocument(input);
  const { body, document, frontmatter, warnings } = built;
  const staleBodyLeak = findStaleBodyLeak(document);
  if (staleBodyLeak) {
    return blockResult("stale_body_leak", staleBodyLeak);
  }

  const safety = assertCapsuleSafe(document);
  if (!safety.ok) {
    return blockResult("secret_detected", `document: ${safety.match.reason}`);
  }

  const token = createCapsuleToken(frontmatter);
  const path = makeCapsulePath(getOutputDir(input), input, token);
  writeImmutableFile(path, document);

  const result: BuiltContextCapsule = {
    status: "fresh",
    path,
    sha: hashText(document),
    token,
    frontmatter,
    body,
    document,
    warnings,
  };
  return result;
}
