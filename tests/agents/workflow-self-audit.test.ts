import { describe, expect, it } from "bun:test";

import { brainstormerAgent } from "@/agents/brainstormer";
import { commanderAgent } from "@/agents/commander";
import { executorAgent } from "@/agents/executor";
import { WORKFLOW_SELF_AUDIT_TOKENS } from "@/agents/layered-workflow-constants";
import { reviewerAgent } from "@/agents/reviewer";
import { WORKFLOW_SELF_AUDIT_PROTOCOL } from "@/agents/workflow-self-audit";

const COORDINATORS = [
  { name: "brainstormer", agent: brainstormerAgent },
  { name: "commander", agent: commanderAgent },
  { name: "executor", agent: executorAgent },
  { name: "reviewer", agent: reviewerAgent },
] as const;

describe("workflow-self-audit injection", () => {
  it("module exports a balanced block declaring observation-only semantics", () => {
    expect(WORKFLOW_SELF_AUDIT_PROTOCOL).toContain("<workflow-self-audit");
    expect(WORKFLOW_SELF_AUDIT_PROTOCOL).toContain("</workflow-self-audit>");
    expect(WORKFLOW_SELF_AUDIT_PROTOCOL).toContain("observation-only");
    expect(WORKFLOW_SELF_AUDIT_PROTOCOL).toContain("no background daemon");
    expect(WORKFLOW_SELF_AUDIT_PROTOCOL).toContain("no autonomous global config edit");
  });

  for (const { name, agent } of COORDINATORS) {
    it(`${name} prompt injects <workflow-self-audit> with all canonical tokens`, () => {
      const prompt = agent.prompt ?? "";
      expect(prompt).toContain("<workflow-self-audit");
      for (const token of WORKFLOW_SELF_AUDIT_TOKENS) {
        expect(prompt).toContain(token);
      }
    });
  }
});
