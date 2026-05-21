// Companion drift guard: tests/agents/readme-design-philosophy-link.test.ts
import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const AGENTS_MD = readFileSync(join(__dirname, "..", "..", "AGENTS.md"), "utf-8");

const DESIGN_PHILOSOPHY_SECTION =
  AGENTS_MD.match(/^## Design Philosophy Driven Workflow v1[\s\S]*?(?=^## |\Z)/m)?.[0] ?? "";

describe("project AGENTS.md: Design Philosophy Driven Workflow v1 mirror", () => {
  it("contains the canonical section heading and required subsections", () => {
    expect(AGENTS_MD).toContain("## Design Philosophy Driven Workflow v1");
    expect(DESIGN_PHILOSOPHY_SECTION).not.toBe("");

    for (const heading of [
      "### 三层主线",
      "### Value-Preserving Synthesis",
      "### Complexity-Gated Plan Review",
      "### Decision-Centric Reporting",
      "### Judgment Memory",
      "### Project-Scoped Skill Incubation",
      "### 不引入",
      "### Drift guard",
    ]) {
      expect(DESIGN_PHILOSOPHY_SECTION).toContain(heading);
    }
  });

  it("documents the three top-level workflow layers", () => {
    expect(DESIGN_PHILOSOPHY_SECTION).toContain("Task Contract");
    expect(DESIGN_PHILOSOPHY_SECTION).toContain("Judgment");
    expect(DESIGN_PHILOSOPHY_SECTION).toContain("Knowledge Loop");
  });

  it("documents value-preserving synthesis vocabulary", () => {
    for (const token of ["preserve", "upgrade", "guardrail", "reject-overconservative"]) {
      expect(DESIGN_PHILOSOPHY_SECTION).toContain(token);
    }
  });

  it("documents all four complexity-gated plan review tiers", () => {
    for (const tier of [
      "low-complexity skip",
      "medium-complexity sanity check",
      "high-complexity mandatory review",
      "extreme-complexity user summary",
    ]) {
      expect(DESIGN_PHILOSOPHY_SECTION).toContain(tier);
    }
  });

  it("preserves all seven hard non-goal strings verbatim", () => {
    for (const nonGoal of [
      "no /goal slash command",
      "no global skill auto-generation",
      "no Project Memory auto-promote",
      "no background long-running loop",
      "no score dashboard",
      "no default full plan-reviewer new agent",
      "no lifecycle replacement",
    ]) {
      expect(DESIGN_PHILOSOPHY_SECTION).toContain(nonGoal);
    }
  });

  it("names the prompt single-source modules for drift guard", () => {
    for (const source of [
      "design-philosophy-protocol.ts",
      "lens-swarm-protocol.ts",
      "complexity-gated-plan-review.ts",
      "project-scoped-skill-incubation.ts",
      "project-memory-protocol.ts",
    ]) {
      expect(DESIGN_PHILOSOPHY_SECTION).toContain(source);
    }
  });
});
