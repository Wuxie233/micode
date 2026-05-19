import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { BRAINSTORMER_PROMPT } from "@/agents/brainstormer";
import { COMMANDER_PROMPT } from "@/agents/commander";
import { CONTEXT_CAPSULE_PROTOCOL } from "@/agents/context-capsule-protocol";
import { executorAgent } from "@/agents/executor";
import { KNOWLEDGE_CONTEXT_SECTION } from "@/agents/knowledge-context-section";
import { octtoAgent } from "@/agents/octto";

const ROOT = join(__dirname, "..", "..");
const AGENTS_MD = readFileSync(join(ROOT, "AGENTS.md"), "utf-8");
const OCTTO_PROMPT = octtoAgent.prompt ?? "";
const EXECUTOR_PROMPT = executorAgent.prompt ?? "";

const promptSurfaces = [
  { name: "BRAINSTORMER_PROMPT", prompt: BRAINSTORMER_PROMPT },
  { name: "COMMANDER_PROMPT", prompt: COMMANDER_PROMPT },
  { name: "OCTTO_PROMPT", prompt: OCTTO_PROMPT },
] as const;

const warmupPromptDiagnostic = ["Capsule warmup", "cached_tokens", "session fork"] as const;

const sourceAndTestPathKeys = [
  "src/agents/context-capsule-protocol.ts",
  "src/agents/context-capsule/warmup/*",
  "src/tools/spawn-agent/tool.ts",
  "src/utils/config.ts",
  "src/agents/knowledge-context-section.ts",
  "tests/agents/context-capsule-warmup-protocol.test.ts",
  "tests/tools/spawn-agent/capsule-warmup*.test.ts",
  "tests/agents/agents-md-context-capsule-warmup.test.ts",
] as const;

const expectContainsAll = (surface: string, keys: readonly string[], label: string) => {
  for (const key of keys) {
    expect(surface, `${label} missing ${key}`).toContain(key);
  }
};

const extractWarmupBullet = (prompt: string, surface: string) => {
  const marker =
    "- When you use spawn_agent for parallel research fan-out and config.subagent.capsuleWarmup is enabled,";
  const start = prompt.indexOf(marker);
  expect(start, `${surface} warmup bullet start`).toBeGreaterThanOrEqual(0);
  const end = prompt.indexOf("\n\n", start);
  expect(end, `${surface} warmup bullet end`).toBeGreaterThan(start);
  return prompt.slice(start, end);
};

describe("Context Capsule warmup drift guard", () => {
  it("keeps the shared protocol warmup contract explicit", () => {
    expectContainsAll(
      CONTEXT_CAPSULE_PROTOCOL,
      [
        "<warmup-boundary>",
        "Capsule warmup is opt-in",
        "coordinator-owned",
        "already decided to fan out",
        "Warmup is not a session fork",
        "not resume_subagent",
        "not a live worker",
        "same byte-identical prefix",
        "then append exactly: Reply READY only.",
        "Leaf agents, implementers, reviewers, and other workers NEVER trigger capsule warmup",
        "Warmup metrics are separate",
        "cached_tokens",
        "Warmup must not change the injection contract",
        "before spawn-meta/context-brief/task instructions",
      ],
      "CONTEXT_CAPSULE_PROTOCOL",
    );
  });

  it("keeps coordinator prompt warmup diagnostics aligned", () => {
    for (const { name, prompt } of promptSurfaces) {
      expectContainsAll(prompt, warmupPromptDiagnostic, name);
    }
  });

  it("keeps primary prompt warmup notes tied to spawn_agent fan-out", () => {
    expectContainsAll(
      BRAINSTORMER_PROMPT,
      ["spawn_agent", "config.subagent.capsuleWarmup", "fan-out"],
      "BRAINSTORMER_PROMPT",
    );
    expectContainsAll(
      COMMANDER_PROMPT,
      ["spawn_agent", "config.subagent.capsuleWarmup", "fan-out"],
      "COMMANDER_PROMPT",
    );
    expectContainsAll(OCTTO_PROMPT, ["Capsule warmup", "coordinator-owned", "cached_tokens"], "OCTTO_PROMPT");
  });

  it("keeps executor prompt warmup aggregation and lifecycle-log boundaries explicit", () => {
    expectContainsAll(
      EXECUTOR_PROMPT,
      [
        "spawn_agent",
        "Executor MUST surface Capsule warmup diagnostics",
        "coordinator-provided warmup metadata",
        "Capsule warmup: <none|requested|hit|skipped:<reason>|blocked:<reason>>",
        "cached_tokens",
        "Use lifecycle_log_progress for Capsule warmup diagnostics ONLY when warmup was attempted",
        "Skipped warmups remain silent",
      ],
      "EXECUTOR_PROMPT",
    );
  });

  it("keeps knowledge-context terminal status documentation warmup-aware", () => {
    expectContainsAll(
      KNOWLEDGE_CONTEXT_SECTION,
      [
        "可选第五行状态",
        "Capsule warmup",
        "disabled",
        "no fanout",
        "outcome",
        "latency_ms",
        "cached_tokens",
        "fanout",
        "unavailable",
        "不得伪造",
      ],
      "KNOWLEDGE_CONTEXT_SECTION",
    );
  });

  it("keeps AGENTS.md mirror aligned with warmup boundaries and reporting", () => {
    expectContainsAll(
      AGENTS_MD,
      [
        "Context Capsule Warmup Before Fan-out",
        "Capsule warmup",
        "opt-in",
        "spawn_agent",
        "byte-identical prefix",
        "Reply READY only.",
        "fail-open",
        "session fork",
        "coordinator",
        "worker",
        "默认关闭",
        "fan-out",
        "latency_ms=<number|unavailable>",
        "cached_tokens",
        "unavailable",
      ],
      "AGENTS.md",
    );
  });

  it("keeps AGENTS.md source and test path references explicit", () => {
    expectContainsAll(AGENTS_MD, sourceAndTestPathKeys, "AGENTS.md source references");
  });

  it("keeps commander and brainstormer warmup bullet slices byte-identical", () => {
    expect(extractWarmupBullet(COMMANDER_PROMPT, "COMMANDER_PROMPT")).toBe(
      extractWarmupBullet(BRAINSTORMER_PROMPT, "BRAINSTORMER_PROMPT"),
    );
  });
});
