import { describe, expect, it } from "bun:test";

import { codebaseAnalyzerAgent } from "@/agents/codebase-analyzer";
import { codebaseLocatorAgent } from "@/agents/codebase-locator";
import { CODEGRAPH_SUBAGENT_PROTOCOL } from "@/agents/codegraph-subagent-protocol";
import { patternFinderAgent } from "@/agents/pattern-finder";

const explorationAgents: ReadonlyArray<readonly [string, { readonly prompt?: string }]> = [
  ["codebase-locator", codebaseLocatorAgent],
  ["codebase-analyzer", codebaseAnalyzerAgent],
  ["pattern-finder", patternFinderAgent],
];

const requiredProtocolTokens = [
  "CodeGraph-first",
  "Prefer precise CodeGraph tools",
  "codegraph_search",
  "codegraph_node",
  "codegraph_callers",
  "codegraph_callees",
  "codegraph_impact",
  "codegraph_context",
  "auxiliary",
  "not sole evidence",
  "fail-open",
  "silently fall back",
  "Glob / Grep / Read",
  "Targeted reads",
  "mandatory",
  "evidence",
] as const;

const demotionPhrases = [
  "glob-first",
  "grep-first",
  "glob/grep-first",
  "grep/glob-first",
  "glob and grep first",
  "grep and glob first",
  "use glob first",
  "use grep first",
  "prefer glob over codegraph",
  "prefer grep over codegraph",
  "codegraph after glob",
  "codegraph after grep",
] as const;

describe("CodeGraph subagent protocol injection", () => {
  for (const [name, agent] of explorationAgents) {
    it(`${name} injects CODEGRAPH_SUBAGENT_PROTOCOL exactly once`, () => {
      const prompt = agent.prompt ?? "";

      expect(prompt).toContain(CODEGRAPH_SUBAGENT_PROTOCOL);
      expect(prompt.match(/<codegraph-first-policy/gu)?.length ?? 0).toBe(1);
    });

    it(`${name} preserves all required CodeGraph-first / fail-open tokens`, () => {
      const prompt = agent.prompt ?? "";

      for (const token of requiredProtocolTokens) {
        expect(prompt).toContain(token);
      }
    });

    it(`${name} does not demote exploration back to Glob/Grep-first`, () => {
      const normalizedPrompt = (agent.prompt ?? "").toLowerCase();

      for (const phrase of demotionPhrases) {
        expect(normalizedPrompt).not.toContain(phrase);
      }
    });

    it(`${name} keeps targeted-read and evidence requirements explicit`, () => {
      const prompt = agent.prompt ?? "";

      expect(prompt).toContain("Targeted reads of the actual source files remain mandatory");
      expect(prompt).toContain("CodeGraph hints accelerate FINDING the right file");
      expect(prompt).toContain("actual evidence still comes from reading the file");
      expect(prompt).toContain("file:line evidence");
    });
  }
});
