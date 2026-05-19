import { describe, expect, it } from "bun:test";

import { BRAINSTORMER_PROMPT } from "@/agents/brainstormer";

describe("brainstormer prompt — warmup mention", () => {
  it("mentions Capsule warmup diagnostic line surfacing in 本次知识上下文", () => {
    expect(BRAINSTORMER_PROMPT).toContain("Capsule warmup");
    expect(BRAINSTORMER_PROMPT).toContain("本次知识上下文");
  });

  it("does NOT claim warmup is a session fork", () => {
    expect(BRAINSTORMER_PROMPT).not.toContain("Capsule warmup is a session fork");
    expect(BRAINSTORMER_PROMPT).toContain("each spawned subagent still runs in its own internal session.");
  });
});
