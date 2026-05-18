import { afterEach, describe, expect, it } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  applyContextCapsulePrefix,
  buildContextCapsule,
  evaluateContextCapsuleFreshness,
  hashText,
} from "@/agents/context-capsule";

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "context-capsule-working-set-ab-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { force: true, recursive: true });
});

describe("context capsule working-set A→B reduced reread integration", () => {
  it("injects a fresh A capsule with source snapshot before B task suffix", () => {
    const worktree = makeTempDir();
    const sourcePath = "src/agents/context-capsule/working-set.ts";
    const sourceContent = "export function renderWorkingSetSection() {\n  return 'confirmed source';\n}\n";
    const taskSuffix = `<spawn-meta task-id="6.1" />\n<context-brief>facts</context-brief>\nImplement task 6.1.`;

    const built = buildContextCapsule({
      topic: "Working Set A to B Reduced Reread",
      lifecycleIssue: 101,
      branch: "issue-101-agent-driven-working-set-context-capsule",
      headSha: "abc123",
      worktree,
      createdAt: new Date("2026-05-19T00:00:00.000Z"),
      confirmedFacts: ["A built a working-set source snapshot for B"],
      sourceFiles: [{ path: sourcePath, content: sourceContent, kind: "full" }],
      generatedBy: "executor",
      dispatchKind: "parallel-fanout",
    });

    expect(built.status).toBe("fresh");
    if (built.status !== "fresh") throw new Error("expected fresh capsule");

    const freshness = evaluateContextCapsuleFreshness({
      expectedLifecycleIssue: 101,
      branch: "issue-101-agent-driven-working-set-context-capsule",
      headSha: "abc123",
      worktree,
      sourceHashes: { [sourcePath]: hashText(sourceContent) },
      frontmatter: built.frontmatter,
    });

    expect(freshness.status).toBe("fresh");
    expect(freshness.staleSourceFiles).toEqual([]);

    const prompt = applyContextCapsulePrefix(
      taskSuffix,
      { path: built.path, sha: built.sha, token: built.token, content: built.document },
      freshness,
    );

    expect(prompt).toStartWith(
      `<context-capsule sha="${built.sha}" fresh-token="${built.token}" path="${built.path}">`,
    );
    expect(prompt).toContain("## Working Set");
    expect(prompt).toContain(`\`\`\`${sourcePath}\n${sourceContent}\n\`\`\``);
    expect(prompt).toContain("- A built a working-set source snapshot for B");
    expect(prompt).toEndWith(taskSuffix);
    expect(prompt.indexOf("<context-capsule")).toBeLessThan(prompt.indexOf('<spawn-meta task-id="6.1" />'));
  });
});
