import { describe, expect, it } from "bun:test";
import { brainstormerAgent } from "@/agents/brainstormer";
import { commanderAgent } from "@/agents/commander";
import { DESIGN_PHILOSOPHY_PROTOCOL } from "@/agents/design-philosophy-protocol";
import { executorAgent } from "@/agents/executor";
import { plannerAgent } from "@/agents/planner";
import { reviewerAgent } from "@/agents/reviewer";

describe("design philosophy protocol injection", () => {
  const cases: ReadonlyArray<readonly [string, { readonly prompt?: string }]> = [
    ["brainstormer", brainstormerAgent],
    ["commander", commanderAgent],
    ["planner", plannerAgent],
    ["executor", executorAgent],
    ["reviewer", reviewerAgent],
  ];

  for (const [name, agent] of cases) {
    it(`${name} injects the design philosophy protocol`, () => {
      const prompt = agent.prompt ?? "";

      expect(prompt).toContain("<design-philosophy-driven-workflow");
      expect(prompt).toContain("Task Contract");
      expect(prompt).toContain("Judgment");
      expect(prompt).toContain("Knowledge Loop");
    });
  }

  it("keeps all hard non-goals in the injected protocol source", () => {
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
});
