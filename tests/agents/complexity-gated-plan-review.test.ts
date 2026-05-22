import { describe, expect, it } from "bun:test";

import { COMPLEXITY_GATED_PLAN_REVIEW_PROTOCOL } from "@/agents/complexity-gated-plan-review";
import { executorAgent } from "@/agents/executor";
import { plannerAgent } from "@/agents/planner";

describe("COMPLEXITY_GATED_PLAN_REVIEW_PROTOCOL", () => {
  it("declares the complexity-gated review tiers", () => {
    expect(COMPLEXITY_GATED_PLAN_REVIEW_PROTOCOL).toContain("complexity-gated");
    expect(COMPLEXITY_GATED_PLAN_REVIEW_PROTOCOL).toContain("low-complexity skip");
    expect(COMPLEXITY_GATED_PLAN_REVIEW_PROTOCOL).toContain("medium-complexity sanity check");
    expect(COMPLEXITY_GATED_PLAN_REVIEW_PROTOCOL).toContain("high-complexity mandatory review");
    expect(COMPLEXITY_GATED_PLAN_REVIEW_PROTOCOL).toContain("extreme-complexity user summary");
  });

  it("names the scoring factors for review escalation", () => {
    expect(COMPLEXITY_GATED_PLAN_REVIEW_PROTOCOL).toContain("workflow surfaces");
    expect(COMPLEXITY_GATED_PLAN_REVIEW_PROTOCOL).toContain("Goal Contract AC count");
    expect(COMPLEXITY_GATED_PLAN_REVIEW_PROTOCOL).toContain("subagent divergence");
    expect(COMPLEXITY_GATED_PLAN_REVIEW_PROTOCOL).toContain("risk");
    expect(COMPLEXITY_GATED_PLAN_REVIEW_PROTOCOL).toContain("deploy");
    expect(COMPLEXITY_GATED_PLAN_REVIEW_PROTOCOL).toContain("side effects");
    expect(COMPLEXITY_GATED_PLAN_REVIEW_PROTOCOL).toContain("task count");
  });

  it("keeps low complexity lightweight and avoids a default new reviewer agent", () => {
    expect(COMPLEXITY_GATED_PLAN_REVIEW_PROTOCOL).toContain("coordinator sanity check");
    expect(COMPLEXITY_GATED_PLAN_REVIEW_PROTOCOL).toContain("no new plan-reviewer agent by default");
    expect(COMPLEXITY_GATED_PLAN_REVIEW_PROTOCOL).toContain("低复杂度");
    expect(COMPLEXITY_GATED_PLAN_REVIEW_PROTOCOL).toContain("跳过");
  });

  it("is injected into planner and executor prompts", () => {
    const plannerPrompt = plannerAgent.prompt ?? "";
    const executorPrompt = executorAgent.prompt ?? "";

    expect(plannerPrompt).toContain("complexity-gated");
    expect(plannerPrompt).toContain("Plan complexity");
    expect(executorPrompt).toContain("complexity-gated");
    expect(executorPrompt).toContain("Plan complexity:");
    expect(executorPrompt).toMatch(/upgrade.*reviewer mandatory/s);
  });
});
