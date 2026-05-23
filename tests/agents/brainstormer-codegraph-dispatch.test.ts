import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { brainstormerAgent } from "@/agents/brainstormer";

const BRAINSTORMER_SOURCE = readFileSync(join(__dirname, "..", "..", "src", "agents", "brainstormer.ts"), "utf-8");

function getCodegraphDispatchHint(source = brainstormerAgent.prompt ?? ""): string {
  return source.match(/<codegraph-dispatch-hint[\s\S]*?<\/codegraph-dispatch-hint>/)?.[0] ?? "";
}

describe("brainstormer codegraph dispatch hint", () => {
  it("declares a narrow codegraph-dispatch-hint block after the exploration-agent enumeration", () => {
    const hintIndex = BRAINSTORMER_SOURCE.indexOf("<codegraph-dispatch-hint");
    const patternFinderIndex = BRAINSTORMER_SOURCE.indexOf('<subagent name="pattern-finder">');

    expect(hintIndex).toBeGreaterThan(-1);
    expect(patternFinderIndex).toBeGreaterThan(-1);
    expect(hintIndex).toBeGreaterThan(patternFinderIndex);
  });

  it("mentions the CodeGraph-first contract source and precise tool examples", () => {
    const hint = getCodegraphDispatchHint();

    expect(hint).toContain("src/agents/codegraph-subagent-protocol.ts");
    expect(hint).toContain("codegraph_search");
    expect(hint).toContain("codegraph_callers");
  });

  it("keeps fail-open behavior and targeted-read safety with the subagent", () => {
    const hint = getCodegraphDispatchHint();

    expect(hint).toContain("Do NOT instruct the subagent to skip targeted reads");
    expect(hint).not.toContain("You may skip targeted reads");
    expect(hint).toContain("fallback, fail-open, and targeted-read safety");
    expect(hint).toContain("codegraph_context");
  });

  it("keeps the exploration subagent names in place", () => {
    expect(BRAINSTORMER_SOURCE).toContain("codebase-locator");
    expect(BRAINSTORMER_SOURCE).toContain("codebase-analyzer");
    expect(BRAINSTORMER_SOURCE).toContain("pattern-finder");
  });
});
