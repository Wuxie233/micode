type CapsuleSourceKind = "full" | "excerpt";
type CapsuleFreshnessEvidence = "hash-matched" | "hash-mismatch" | "missing" | "unknown";

export interface WorkingSetSnapshotRender {
  readonly path: string;
  readonly content: string;
  readonly kind?: CapsuleSourceKind;
  readonly lineRange?: readonly [number, number];
  readonly summary?: string;
}

export interface WorkingSetStaleHint {
  readonly path: string;
  readonly evidence: CapsuleFreshnessEvidence;
  readonly summary?: string;
}

export interface WorkingSetRenderInput {
  readonly freshSnapshots: readonly WorkingSetSnapshotRender[];
  readonly staleHints: readonly WorkingSetStaleHint[];
  readonly priorQueries: readonly string[];
  readonly doNotRepeat: readonly string[];
  readonly rejectedHypotheses: readonly string[];
}

function renderBullets(values: readonly string[]): string {
  if (values.length === 0) return "- none";
  return values.map((v) => `- ${v}`).join("\n");
}

function renderSnapshot(snapshot: WorkingSetSnapshotRender): string {
  const kind = snapshot.kind ?? "full";
  const fence = `\`\`\`${snapshot.path}\n${snapshot.content}\n\`\`\``;
  if (kind === "excerpt") {
    const lr = snapshot.lineRange ? `lines=${snapshot.lineRange[0]}-${snapshot.lineRange[1]} ` : "";
    const sum = snapshot.summary ? `summary="${snapshot.summary.replace(/"/g, '\\"')}"` : "";
    const comment = `<!-- excerpt ${lr}${sum} -->`.replace(/\s+-->/, " -->");
    return `${comment}\n${fence}`;
  }
  return fence;
}

function renderSnapshots(snapshots: readonly WorkingSetSnapshotRender[]): string {
  if (snapshots.length === 0) return "- none";
  return snapshots.map(renderSnapshot).join("\n\n");
}

function renderStaleHints(hints: readonly WorkingSetStaleHint[]): string {
  if (hints.length === 0) return "- none";
  return hints.map((h) => `- \`${h.path}\` — evidence: ${h.evidence}; summary: ${h.summary ?? "(none)"}`).join("\n");
}

export function renderWorkingSetSection(input: WorkingSetRenderInput): string {
  return [
    "## Working Set",
    "",
    "### Source Snapshots",
    "",
    renderSnapshots(input.freshSnapshots),
    "",
    "### Stale Hints",
    "",
    renderStaleHints(input.staleHints),
    "",
    "### Prior Queries",
    "",
    renderBullets(input.priorQueries),
    "",
    "### Do Not Repeat",
    "",
    renderBullets(input.doNotRepeat),
    "",
    "### Rejected Hypotheses",
    "",
    renderBullets(input.rejectedHypotheses),
  ].join("\n");
}
