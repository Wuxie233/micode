import type { ContextCapsuleFreshnessResult, ContextCapsuleRef } from "./types";

const FRONTMATTER_PATTERN = /^---\n[\s\S]*?\n---\n?/;

function escapeAttribute(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function stripCapsuleFrontmatter(content: string): string {
  return content.replace(FRONTMATTER_PATTERN, "").trimStart();
}

function capsuleBody(content: string): string {
  return stripCapsuleFrontmatter(content).trimEnd();
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function freshnessEvidence(path: string, freshness: ContextCapsuleFreshnessResult): string {
  return freshness.sourceFreshness.find((source) => source.path === path)?.evidence ?? "unknown";
}

function renderStaleHint(path: string, freshness: ContextCapsuleFreshnessResult): string {
  return `<!-- stale-hint path="${escapeAttribute(path)}" evidence="${escapeAttribute(freshnessEvidence(path, freshness))}" -->`;
}

function stripStaleFencedBlocks(content: string, freshness: ContextCapsuleFreshnessResult | null | undefined): string {
  if (freshness?.status !== "partially-stale") return content;

  return freshness.staleSourceFiles.reduce((body, path) => {
    const pattern = new RegExp(`\`\`\`${escapeRegExp(path)}\\n[\\s\\S]*?\\n?\`\`\``, "g");
    return body.replace(pattern, renderStaleHint(path, freshness));
  }, content);
}

export function renderContextCapsulePrefix(capsule: ContextCapsuleRef): string {
  return [
    `<context-capsule sha="${escapeAttribute(capsule.sha)}" fresh-token="${escapeAttribute(capsule.token)}" path="${escapeAttribute(capsule.path)}">`,
    capsuleBody(capsule.content),
    "</context-capsule>",
    "",
    "",
  ].join("\n");
}

export function applyContextCapsulePrefix(
  prompt: string,
  capsule: ContextCapsuleRef | null | undefined,
  freshness?: ContextCapsuleFreshnessResult | null,
): string {
  if (!capsule) return prompt;
  if (freshness?.status === "discarded") return prompt;

  const renderedCapsule = freshness
    ? renderContextCapsulePrefix({
        ...capsule,
        content: stripStaleFencedBlocks(capsule.content, freshness),
      })
    : renderContextCapsulePrefix(capsule);
  return `${renderedCapsule}${prompt}`;
}
