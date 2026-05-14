import { describe, expect, it } from "bun:test";
import { readFile } from "node:fs/promises";

const INDEX_PATH = "src/index.ts";

describe("src/index.ts: built-in tool permission hook wiring", () => {
  it("imports a built-in permission helper from the opencode-question helper module", async () => {
    const content = await readFile(INDEX_PATH, "utf-8");
    expect(content).toMatch(/builtinToolsPermissionFor|questionPermissionFor/);
    expect(content).toMatch(/from\s+["']\.\/tools\/opencode-question\/permission["']/);
  });

  it("wires built-in permissions from config.permission without removing existing allow rules", async () => {
    const content = await readFile(INDEX_PATH, "utf-8");
    const hasHelperCall = /(?:builtinToolsPermissionFor|questionPermissionFor)\(\s*config\.permission\s*\)/.test(
      content,
    );
    expect(hasHelperCall).toBe(true);
    expect(content).toMatch(/edit:\s*["']allow["']/);
    expect(content).toMatch(/bash:\s*["']allow["']/);
    expect(content).toMatch(/webfetch:\s*["']allow["']/);
    expect(content).toMatch(/external_directory:\s*["']allow["']/);
  });

  it("does NOT introduce custom built-in tool registrations (we use upstream's)", async () => {
    const content = await readFile(INDEX_PATH, "utf-8");
    // Custom question tool would look like a tool factory keyed "question".
    // We forbid that pattern to enforce: use upstream built-in only.
    expect(content).not.toMatch(/createQuestionTool\b/);
    expect(content).not.toMatch(/registerQuestionTool\b/);
    // The plugin tools object spreads octtoTools, lifecycleTools etc. but
    // must not introduce its own built-in keys at that top level.
    expect(content).not.toMatch(/\b(?:question|task|todowrite|todoread):\s*tool\.define\b/);
  });
});
