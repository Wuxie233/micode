import { describe, expect, it } from "bun:test";

import { brainstormerAgent } from "@/agents/brainstormer";
import { primaryAgent as commanderAgent } from "@/agents/commander";
import { executorAgent } from "@/agents/executor";
import { octtoAgent } from "@/agents/octto";

const primaryPrompts = [
  { name: "brainstormer", prompt: brainstormerAgent.prompt ?? "" },
  { name: "commander", prompt: commanderAgent.prompt ?? "" },
  { name: "octto", prompt: octtoAgent.prompt ?? "" },
];

const metricsFields = ["reused_files", "skipped_rereads", "targeted_rereads", "new_searches"];

function hasMetricsLine(prompt: string): boolean {
  return prompt.split(/\r?\n/).some((line) => {
    return line.includes("Capsule Reuse Metrics") && metricsFields.every((field) => line.includes(field));
  });
}

describe("context capsule reuse metrics reporting", () => {
  it("requires every primary prompt to report a Capsule Reuse Metrics line with all four fields", () => {
    for (const { name, prompt } of primaryPrompts) {
      expect(hasMetricsLine(prompt), `${name} prompt metrics line`).toBe(true);
    }
  });

  it("requires executor to aggregate leaf Capsule consumption into batch and final reports", () => {
    const prompt = executorAgent.prompt ?? "";

    expect(prompt).toContain("<executor-capsule-reuse-metrics");
    expect(prompt).toContain("aggregate leaf Capsule consumption");
    expect(prompt).toContain("batch-level and final Capsule Reuse Metrics line");
    expect(prompt).toContain("Every batch summary must include Capsule Reuse Metrics");
    expect(prompt).toContain("At executor completion, return Capsule Reuse Metrics to the coordinator");
    expect(hasMetricsLine(prompt), "executor prompt metrics line").toBe(true);
  });
});
