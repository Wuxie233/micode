import { describe, expect, it } from "bun:test";
import { BRAINSTORMER_PROMPT } from "@/agents/brainstormer";
import { COMMANDER_PROMPT } from "@/agents/commander";

describe("commander prompt — warmup mention mirrors brainstormer byte-identical", () => {
  it("contains the same warmup-surfacing bullet text as brainstormer", () => {
    const startMarker = "When you use spawn_agent for parallel research fan-out";
    const endMarker = "session fork: each spawned subagent still runs in its own internal session.";
    const brainstormerSlice = BRAINSTORMER_PROMPT.slice(
      BRAINSTORMER_PROMPT.indexOf(startMarker),
      BRAINSTORMER_PROMPT.indexOf(endMarker) + endMarker.length,
    );
    const commanderSlice = COMMANDER_PROMPT.slice(
      COMMANDER_PROMPT.indexOf(startMarker),
      COMMANDER_PROMPT.indexOf(endMarker) + endMarker.length,
    );
    expect(brainstormerSlice.length).toBeGreaterThan(0);
    expect(commanderSlice).toBe(brainstormerSlice);
  });
});
