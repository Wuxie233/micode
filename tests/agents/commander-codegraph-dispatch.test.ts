import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { primaryAgent } from "@/agents/commander";

const COMMANDER_SOURCE = readFileSync(join(__dirname, "..", "..", "src", "agents", "commander.ts"), "utf-8");

function getCodegraphDispatchHint(source = primaryAgent.prompt ?? ""): string {
  return source.match(/<codegraph-dispatch-hint[\s\S]*?<\/codegraph-dispatch-hint>/)?.[0] ?? "";
}

describe("commander codegraph dispatch hint", () => {
  it("declares a narrow codegraph-dispatch-hint block after the exploration-agent enumeration", () => {
    const hintIndex = COMMANDER_SOURCE.indexOf("<codegraph-dispatch-hint");
    const patternFinderIndex = COMMANDER_SOURCE.indexOf('<agent name="pattern-finder" mode="subagent"');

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

    expect(hint.toLowerCase()).toContain("fail-open");
    expect(hint).toContain("Do NOT instruct the subagent to skip targeted reads");
    expect(hint.toLowerCase()).toContain("targeted reads");
  });

  it("stays narrow rather than copying the whole contract", () => {
    const hint = getCodegraphDispatchHint();

    expect(hint).toContain("brief CodeGraph-first hint");
    expect(hint).toContain("no full contract repetition");
    expect(hint).not.toContain("<codegraph-first-policy");
  });
});
