import { describe, expect, it } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = join(__dirname, "..", "..");
const SRC_DIR = join(ROOT, "src");
const AGENTS_DIR = join(SRC_DIR, "agents");
const SRC_INDEX = readFileSync(join(SRC_DIR, "index.ts"), "utf-8");
const AGENTS_INDEX = readFileSync(join(AGENTS_DIR, "index.ts"), "utf-8");

const readSourceFiles = (dir: string): ReadonlyMap<string, string> => {
  const files = new Map<string, string>();
  const visit = (current: string): void => {
    for (const entry of readdirSync(current)) {
      const path = join(current, entry);
      const stats = statSync(path);
      if (stats.isDirectory()) {
        visit(path);
        continue;
      }

      if (!path.endsWith(".ts") && !path.endsWith(".tsx")) continue;
      files.set(relative(ROOT, path), readFileSync(path, "utf-8"));
    }
  };

  visit(dir);
  return files;
};

const SRC_FILES = readSourceFiles(SRC_DIR);
const AGENT_FILES = readSourceFiles(AGENTS_DIR);

const expectNoSourceMatch = (
  files: ReadonlyMap<string, string>,
  pattern: RegExp,
  allow: (path: string, content: string) => boolean = () => false,
): void => {
  const matches = [...files]
    .filter(([path, content]) => pattern.test(content) && !allow(path, content))
    .map(([path]) => path);
  expect(matches).toEqual([]);
};

describe("Design Philosophy Driven Workflow v1 non-expansion guard", () => {
  it("does not register a /goal command or goal-specific tools", () => {
    expect(SRC_INDEX).not.toMatch(/name:\s*["']goal["']/);

    for (const toolName of ["goal_create", "goal_complete", "goal_evaluate", "goal_lookup", "goal_promote"]) {
      expect(SRC_INDEX).not.toContain(toolName);
    }
  });

  it("does not register a dedicated plan-reviewer agent", () => {
    expect(AGENTS_INDEX).not.toMatch(/plan-reviewer|planReviewer/);
  });

  it("does not enable Project Memory auto-promote on lifecycle finish", () => {
    expectNoSourceMatch(SRC_FILES, /promoteOnLifecycleFinish:\s*true/);
  });

  it("does not add score dashboard wording to source", () => {
    expectNoSourceMatch(
      SRC_FILES,
      /score dashboard|分数仪表盘/,
      (path, content) => path === "src/agents/design-philosophy-protocol.ts" && content.includes("no score dashboard"),
    );
  });

  it("does not quote global skill paths in agent prompts", () => {
    expectNoSourceMatch(AGENT_FILES, /["'`]~\/.config\/opencode\/skills["'`]/);
  });

  it("does not introduce a replacement lifecycle family", () => {
    expectNoSourceMatch(SRC_FILES, /lifecycle-v2|new-lifecycle/);
  });

  it("does not add background interval loops in agent modules", () => {
    expectNoSourceMatch(AGENT_FILES, /\bsetInterval\b/);
  });
});
