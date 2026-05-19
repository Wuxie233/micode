import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { BRAINSTORMER_PROMPT } from "@/agents/brainstormer";
import { COMMANDER_PROMPT } from "@/agents/commander";
import { CONTEXT_CAPSULE_PROTOCOL } from "@/agents/context-capsule-protocol";
import { executorAgent } from "@/agents/executor";
import { KNOWLEDGE_CONTEXT_SECTION } from "@/agents/knowledge-context-section";
import { octtoAgent } from "@/agents/octto";

const ROOT = join(__dirname, "..", "..", "..");
const AGENTS_MD = readFileSync(join(ROOT, "AGENTS.md"), "utf-8");

const surfaces = [
  { name: "CONTEXT_CAPSULE_PROTOCOL", text: CONTEXT_CAPSULE_PROTOCOL },
  { name: "BRAINSTORMER_PROMPT", text: BRAINSTORMER_PROMPT },
  { name: "COMMANDER_PROMPT", text: COMMANDER_PROMPT },
  { name: "OCTTO_PROMPT", text: octtoAgent.prompt ?? "" },
  { name: "EXECUTOR_PROMPT", text: executorAgent.prompt ?? "" },
  { name: "KNOWLEDGE_CONTEXT_SECTION", text: KNOWLEDGE_CONTEXT_SECTION },
  { name: "AGENTS.md", text: AGENTS_MD },
] as const;

const forbiddenClaimPatterns = [
  /\b(session|live session)\s+(fork|clone|copy)\b/i,
  /\b(fork|clone|copy)\s+(a\s+)?(live\s+)?session\b/i,
  /\bshared\s+hidden\s+(state|context|memory|cache)\b/i,
  /\bhidden\s+KV\s+(state|store|cache|memory)\b/i,
  /\b(project-level|project\s+level)\s+KV\s+cache\b/i,
  /\bsecret-bearing\s+cache\b/i,
] as const;

function stripExplicitNonGoalLanguage(text: string): string {
  return text
    .split(/\r?\n/)
    .filter((line) => !/\b(not|no|never|do not|does not|must not|不得|不|禁止)\b/i.test(line))
    .join("\n");
}

describe("Context Capsule warmup behavior: no session fork claim", () => {
  it("keeps protocol and AGENTS.md explicit that warmup is not a session fork", () => {
    expect(CONTEXT_CAPSULE_PROTOCOL).toContain("Warmup is not a session fork");
    expect(AGENTS_MD).toMatch(/Warmup is (not|no) session fork/i);
  });

  it("does not claim session-fork, clone, shared hidden state, or KV-cache behavior on any prompt/doc surface", () => {
    for (const { name, text } of surfaces) {
      const claimsOnly = stripExplicitNonGoalLanguage(text);

      for (const pattern of forbiddenClaimPatterns) {
        expect(claimsOnly, `${name} must not contain forbidden claim ${pattern}`).not.toMatch(pattern);
      }
    }
  });

  it("keeps warmup framed as provider prompt-cache preflight rather than shared hidden runtime state", () => {
    expect(CONTEXT_CAPSULE_PROTOCOL).toContain("same byte-identical prefix");
    expect(CONTEXT_CAPSULE_PROTOCOL).toContain("Reply READY only.");
    expect(AGENTS_MD).toContain("provider 自身的 prompt cache");
    expect(AGENTS_MD).toContain("READY-only");
  });
});
