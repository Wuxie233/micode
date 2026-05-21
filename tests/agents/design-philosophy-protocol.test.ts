import { describe, expect, it } from "bun:test";

import { DESIGN_PHILOSOPHY_PROTOCOL } from "@/agents/design-philosophy-protocol";

describe("Design Philosophy protocol prompt fragment", () => {
  it("declares the three design-philosophy layers", () => {
    expect(DESIGN_PHILOSOPHY_PROTOCOL).toContain("Task Contract");
    expect(DESIGN_PHILOSOPHY_PROTOCOL).toContain("Judgment");
    expect(DESIGN_PHILOSOPHY_PROTOCOL).toContain("Knowledge Loop");
  });

  it("anchors the protocol to existing workflow contracts and judgment concepts", () => {
    const anchors = [
      "Goal Contract",
      "value-preserving synthesis",
      "Judgment Memory",
      "project-scoped skill incubation",
      "decision-centric reporting",
      "complexity-gated plan review",
    ];

    for (const anchor of anchors) {
      expect(DESIGN_PHILOSOPHY_PROTOCOL).toContain(anchor);
    }
  });

  it("states all hard non-goals verbatim", () => {
    const hardNonGoals = [
      "no /goal slash command",
      "no global skill auto-generation",
      "no Project Memory auto-promote",
      "no background long-running loop",
      "no score dashboard",
      "no default full plan-reviewer new agent",
      "no lifecycle replacement",
    ];

    for (const nonGoal of hardNonGoals) {
      expect(DESIGN_PHILOSOPHY_PROTOCOL).toContain(nonGoal);
    }
  });

  it("keeps agent and user responsibilities explicit", () => {
    expect(DESIGN_PHILOSOPHY_PROTOCOL).toContain("agent responsibility");
    expect(DESIGN_PHILOSOPHY_PROTOCOL).toContain("user responsibility");
    expect(DESIGN_PHILOSOPHY_PROTOCOL).toContain("read-before-act");
  });
});
