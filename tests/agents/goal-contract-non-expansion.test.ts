import { describe, expect, it } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const REPO_ROOT = join(__dirname, "..", "..");
const SRC_ROOT = join(REPO_ROOT, "src");
const LIFECYCLE_ROOT = join(SRC_ROOT, "lifecycle");

const TOOLS_INDEX = readFileSync(join(__dirname, "..", "..", "src", "tools", "index.ts"), "utf-8");
const PLUGIN_INDEX = readFileSync(join(__dirname, "..", "..", "src", "index.ts"), "utf-8");
const BRAINSTORMER = readFileSync(join(__dirname, "..", "..", "src", "agents", "brainstormer.ts"), "utf-8");
const PLANNER = readFileSync(join(__dirname, "..", "..", "src", "agents", "planner.ts"), "utf-8");
const EXECUTOR = readFileSync(join(__dirname, "..", "..", "src", "agents", "executor.ts"), "utf-8");
const REVIEWER = readFileSync(join(__dirname, "..", "..", "src", "agents", "reviewer.ts"), "utf-8");
const COMMANDER = readFileSync(join(__dirname, "..", "..", "src", "agents", "commander.ts"), "utf-8");
const OCTTO = readFileSync(join(__dirname, "..", "..", "src", "agents", "octto.ts"), "utf-8");

function readTsSourcesRecursively(directory: string): Array<{ path: string; content: string }> {
  const sources: Array<{ path: string; content: string }> = [];

  for (const entry of readdirSync(directory)) {
    const path = join(directory, entry);
    const stats = statSync(path);

    if (stats.isDirectory()) {
      sources.push(...readTsSourcesRecursively(path));
      continue;
    }

    if (path.endsWith(".ts")) sources.push({ path, content: readFileSync(path, "utf-8") });
  }

  return sources.sort((a, b) => a.path.localeCompare(b.path));
}

const PROMPT_SOURCES = [BRAINSTORMER, PLANNER, EXECUTOR, REVIEWER, COMMANDER, OCTTO];
const LIFECYCLE_SOURCES = readTsSourcesRecursively(LIFECYCLE_ROOT);
const SRC_SOURCES = readTsSourcesRecursively(SRC_ROOT);

describe("Goal Contract v1 non-expansion: no new tools, no slash command, no DB, no lifecycle replacement", () => {
  it("src/tools/index.ts MUST NOT register a goal_* tool", () => {
    expect(TOOLS_INDEX).not.toMatch(/goal_create|goal_complete|goal_evaluate|goal_lookup|goal_promote/);
  });
  it("PLUGIN_COMMANDS in src/index.ts MUST NOT register /goal slash command", () => {
    // PLUGIN_COMMANDS uses string literals like "goal" or '/goal' for command keys
    expect(PLUGIN_INDEX).not.toMatch(/['"]goal['"]\s*:/);
    expect(PLUGIN_INDEX).not.toMatch(/['"]\/goal['"]/);
  });
  it("No prompt file invokes a hypothetical goal_* tool via backtick + command-imperative pattern", () => {
    // Per prompt-tool-contract.test.ts pattern, callable names appearing in `prompt with command-imperative context` must exist as registered tools.
    // We forbid the literal pattern that would suggest a new tool was added.
    const forbiddenToolPattern = /(call|调用|invoke|use)\s+`?goal_(create|complete|evaluate|lookup|promote|status)`?/;
    expect(BRAINSTORMER).not.toMatch(forbiddenToolPattern);
    expect(PLANNER).not.toMatch(forbiddenToolPattern);
    expect(EXECUTOR).not.toMatch(forbiddenToolPattern);
    expect(REVIEWER).not.toMatch(forbiddenToolPattern);
    expect(COMMANDER).not.toMatch(forbiddenToolPattern);
    expect(OCTTO).not.toMatch(forbiddenToolPattern);
  });
  it("No prompt file introduces a background continuation loop for Goal Contract", () => {
    // Background loop tokens would look like "long-running" + "goal" or "continuation loop" + "goal"
    const tokens = [BRAINSTORMER, PLANNER, EXECUTOR, REVIEWER, COMMANDER, OCTTO];
    for (const src of tokens) {
      // Allow the phrase in negative form ("不做后台 long-running runtime continuation") but forbid it in command form
      expect(src).not.toMatch(/(start|启动|run)\s+goal\s+(loop|continuation|runtime)/i);
    }
  });
  it("No prompt file rewires lifecycle to make Goal Contract a state machine layer", () => {
    // Goal Contract must be 'workflow contract', not 'state machine'. Forbid the phrase 'Goal Contract state machine'.
    for (const src of PROMPT_SOURCES) {
      expect(src).not.toMatch(/Goal Contract\s+state\s+machine/i);
    }
  });
  it("No lifecycle source introduces a Goal Contract state-machine or replacement surface", () => {
    const forbiddenLifecycleSurface = /GoalContractState|goal_contracts?|Goal Contract\s+state\s+machine/i;

    for (const { path, content } of LIFECYCLE_SOURCES) {
      expect(content, path).not.toMatch(forbiddenLifecycleSurface);
    }
  });
  it("No source file defines an independent Goal Contract DB, storage, or schema surface", () => {
    // Keep this code-token based so negative prose like "not DB" / "不引入独立 DB" in prompts remains allowed.
    const forbiddenPersistenceSurface =
      /\b(?:GoalContract(?:DB|Db|Database|Store|Storage|Repository|Schema|Table|Model)|goalContract(?:DB|Db|Database|Store|Storage|Repository|Schema|Table|Model)|goal[_-]contracts?[_-](?:db|database|store|storage|repository|schema|table|model)|(?:db|database|store|storage|repository|schema|table|model)[_-]goal[_-]contracts?)\b/i;

    for (const { path, content } of SRC_SOURCES) {
      expect(content, path).not.toMatch(forbiddenPersistenceSurface);
    }
  });
});
