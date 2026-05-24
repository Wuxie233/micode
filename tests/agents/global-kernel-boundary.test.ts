import { describe, expect, it } from "bun:test";

import { brainstormerAgent } from "@/agents/brainstormer";
import { commanderAgent } from "@/agents/commander";
import { executorDirectAgent } from "@/agents/executor-direct";
import { GLOBAL_KERNEL_BOUNDARY_PROTOCOL } from "@/agents/global-kernel-boundary";
import { investigatorAgent } from "@/agents/investigator";
import { GLOBAL_KERNEL_BOUNDARY_TOKENS } from "@/agents/layered-workflow-constants";

const AGENTS = [
  { name: "brainstormer", agent: brainstormerAgent },
  { name: "commander", agent: commanderAgent },
  { name: "executor-direct", agent: executorDirectAgent },
  { name: "investigator", agent: investigatorAgent },
] as const;

describe("global-kernel-boundary injection", () => {
  it("module exports a balanced block with three-layer split", () => {
    expect(GLOBAL_KERNEL_BOUNDARY_PROTOCOL).toContain("<global-kernel-boundary");
    expect(GLOBAL_KERNEL_BOUNDARY_PROTOCOL).toContain("</global-kernel-boundary>");
    expect(GLOBAL_KERNEL_BOUNDARY_PROTOCOL).toContain("global=boundary");
    expect(GLOBAL_KERNEL_BOUNDARY_PROTOCOL).toContain("skill=method");
    expect(GLOBAL_KERNEL_BOUNDARY_PROTOCOL).toContain("agent=free reasoning");
  });

  for (const { name, agent } of AGENTS) {
    it(`${name} prompt injects <global-kernel-boundary> with hard-kernel tokens`, () => {
      const prompt = agent.prompt ?? "";
      expect(prompt).toContain("<global-kernel-boundary");
      for (const token of GLOBAL_KERNEL_BOUNDARY_TOKENS) {
        expect(prompt).toContain(token);
      }
    });
  }
});
