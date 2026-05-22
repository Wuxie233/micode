import { describe, expect, it } from "bun:test";

import { brainstormerAgent } from "@/agents/brainstormer";
import { commanderAgent } from "@/agents/commander";
import { LENS_SWARM_PROTOCOL } from "@/agents/lens-swarm-protocol";

const BRAINSTORMER_PROMPT = brainstormerAgent.prompt ?? "";
const COMMANDER_PROMPT = commanderAgent.prompt ?? "";

describe("value-preserving synthesis drift guard", () => {
  it("keeps required value-preserving synthesis tokens in the shared protocol", () => {
    expect(LENS_SWARM_PROTOCOL).toContain("value-preserving");
    expect(LENS_SWARM_PROTOCOL).toContain("worth-keeping");
    expect(LENS_SWARM_PROTOCOL).toContain("preserve");
    expect(LENS_SWARM_PROTOCOL).toContain("upgrade");
    expect(LENS_SWARM_PROTOCOL).toContain("guardrail");
    expect(LENS_SWARM_PROTOCOL).toContain("reject-overconservative");
    expect(LENS_SWARM_PROTOCOL).toContain("保护原方案核心价值");
    expect(LENS_SWARM_PROTOCOL).toContain("显式驳回过度保守建议");
    expect(LENS_SWARM_PROTOCOL).toContain("trade-off 值得");
    expect(LENS_SWARM_PROTOCOL).toContain("acceptable risk");
  });

  it("makes brainstormer prompt reference value-preserving synthesis explicitly", () => {
    expect(BRAINSTORMER_PROMPT).toContain("value-preserving synthesis");
    expect(BRAINSTORMER_PROMPT).toContain("reject-overconservative");
    expect(BRAINSTORMER_PROMPT).toMatch(/preserve[\s\S]*upgrade[\s\S]*guardrail/);
  });

  it("injects value-preserving synthesis into commander prompt through shared protocol", () => {
    expect(COMMANDER_PROMPT).toContain(LENS_SWARM_PROTOCOL);
    expect(COMMANDER_PROMPT).toContain("value-preserving");
    expect(COMMANDER_PROMPT).toContain("reject-overconservative");
    expect(COMMANDER_PROMPT).toContain("acceptable risk");
  });
});
