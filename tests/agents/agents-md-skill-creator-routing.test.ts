import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const AGENTS_MD = readFileSync(join(__dirname, "..", "..", "AGENTS.md"), "utf-8");

describe("AGENTS.md Skill Creator Routing mirror", () => {
  it("declares the section", () => {
    expect(AGENTS_MD).toContain("## Skill Creator Routing");
  });

  it("references the global skill-creator skill and trigger class", () => {
    expect(AGENTS_MD).toContain("skill-creator");
    expect(AGENTS_MD).toContain("~/.config/opencode/skills/skill-creator");
    expect(AGENTS_MD).toContain("封装成 skill");
    expect(AGENTS_MD).toContain("create a skill");
  });

  it("declares fallback behavior when skill-creator is unavailable", () => {
    expect(AGENTS_MD).toMatch(/fallback|不可用/i);
    expect(AGENTS_MD).toContain("手动补评测");
  });

  it("references the prompt single source", () => {
    expect(AGENTS_MD).toContain("src/agents/skill-creator-routing.ts");
  });
});
