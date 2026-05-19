import { afterEach, describe, expect, it } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { applyContextCapsulePrefix, buildContextCapsule } from "@/agents/context-capsule";

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "context-capsule-source-body-render-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { force: true, recursive: true });
});

describe("context capsule source body render integration", () => {
  it("injects a built source snapshot into the prompt as a path-scoped fenced block with verbatim body", () => {
    const worktree = makeTempDir();
    const sourcePath = "src/context-capsule/source-body-fixture.ts";
    const sourceBody = [
      "export function renderFixture(value: string) {",
      "  return `fixture:${" + "value}`;",
      "}",
      "",
      "export const literal = {",
      '  braces: "{}",',
      '  backticks: "`preserved`",',
      "};",
    ].join("\n");

    const capsule = buildContextCapsule({
      topic: "Source Body Render",
      lifecycleIssue: 101,
      conversationAnchor: "issue-101-source-body-render",
      generatedBy: "executor",
      dispatchKind: "parallel-fanout",
      branch: "issue-101-agent-driven-working-set-context-capsule",
      headSha: "abc123",
      worktree,
      createdAt: new Date("2026-05-19T00:00:00.000Z"),
      confirmedFacts: ["B2 source body appears as fenced source snapshot"],
      sourceFiles: [{ path: sourcePath, content: sourceBody }],
    });

    expect(capsule.status).toBe("fresh");
    if (capsule.status !== "fresh") throw new Error("expected fresh capsule");

    const prompt = applyContextCapsulePrefix(
      '<spawn-meta task-id="6.3" />\n<context-brief>facts</context-brief>\nImplement task.',
      {
        path: capsule.path,
        sha: capsule.sha,
        token: capsule.token,
        content: capsule.document,
      },
    );

    const fencedSnapshot = `\`\`\`${sourcePath}\n${sourceBody}\n\`\`\``;

    expect(prompt).toStartWith("<context-capsule ");
    expect(prompt).toContain(`path="${capsule.path}"`);
    expect(prompt).toContain("### Source Snapshots");
    expect(prompt).toContain(fencedSnapshot);
    expect(prompt.indexOf(fencedSnapshot)).toBe(prompt.lastIndexOf(fencedSnapshot));
  });
});
