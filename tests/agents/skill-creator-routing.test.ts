import { describe, expect, it } from "bun:test";

import { brainstormerAgent } from "@/agents/brainstormer";
import { commanderAgent } from "@/agents/commander";
import { executorDirectAgent } from "@/agents/executor-direct";
import { octtoAgent } from "@/agents/octto";
import { SKILL_CREATOR_ROUTING_PROTOCOL } from "@/agents/skill-creator-routing";

const PRIMARIES = [
  { name: "brainstormer", agent: brainstormerAgent },
  { name: "commander", agent: commanderAgent },
  { name: "octto", agent: octtoAgent },
  { name: "executor-direct", agent: executorDirectAgent },
] as const;

describe("skill-creator-routing injection across primaries and executor-direct", () => {
  it("module exports a balanced block", () => {
    expect(SKILL_CREATOR_ROUTING_PROTOCOL).toContain("<skill-creator-routing");
    expect(SKILL_CREATOR_ROUTING_PROTOCOL).toContain("</skill-creator-routing>");
  });

  for (const { name, agent } of PRIMARIES) {
    it(`${name} prompt injects <skill-creator-routing>`, () => {
      const prompt = agent.prompt ?? "";
      expect(prompt).toContain("<skill-creator-routing");
      expect(prompt).toContain("skill-creator-default-path");
      expect(prompt).toContain("skill-creator");
    });
  }
});
