import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const AGENTS_MD = readFileSync(join(__dirname, "..", "..", "AGENTS.md"), "utf-8");

describe("AGENTS.md Project Skill Promotion Gate mirror", () => {
  it("declares the section", () => {
    expect(AGENTS_MD).toContain("## Project Skill Promotion Gate");
  });

  it("names all 5 quality-gate criteria", () => {
    for (const c of ["repeat-evidence", "stable-steps", "trigger-boundary", "safety-scan", "basic-verification"]) {
      expect(AGENTS_MD).toContain(c);
    }
  });

  it("declares both 'no global skill pollution' and 'no silent global promotion'", () => {
    expect(AGENTS_MD).toContain("no global skill pollution");
    expect(AGENTS_MD).toContain("no silent global promotion");
  });

  it("declares the global-promotion 3-condition path requiring user confirmation", () => {
    expect(AGENTS_MD).toMatch(/3\s*项|三项/);
    expect(AGENTS_MD).toMatch(/用户.{0,3}确认/);
  });

  it("references the prompt single source", () => {
    expect(AGENTS_MD).toContain("src/agents/project-scoped-skill-incubation.ts");
  });
});
