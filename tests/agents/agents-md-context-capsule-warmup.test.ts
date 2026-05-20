import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const AGENTS_MD = readFileSync(join(__dirname, "..", "..", "AGENTS.md"), "utf-8");

function extractSection(markdown: string, heading: string): string {
  const start = markdown.indexOf(`## ${heading}`);
  expect(start, `missing section: ${heading}`).toBeGreaterThanOrEqual(0);

  const rest = markdown.slice(start);
  const next = rest.slice(1).search(/\n##\s+/);
  return next === -1 ? rest : rest.slice(0, next + 1);
}

describe("project AGENTS.md: Context Capsule Warmup Before Fan-out section", () => {
  const section = extractSection(AGENTS_MD, "Context Capsule Warmup Before Fan-out");

  it("is placed immediately after the Working-set Context Capsule section", () => {
    const workingSet = AGENTS_MD.indexOf("## Working-set Context Capsule (v4)");
    const warmup = AGENTS_MD.indexOf("## Context Capsule Warmup Before Fan-out");
    const behavior = AGENTS_MD.indexOf("## Behavior 段约定");

    expect(workingSet).toBeGreaterThanOrEqual(0);
    expect(warmup).toBeGreaterThan(workingSet);
    expect(behavior).toBeGreaterThan(warmup);
  });

  it("documents default-enabled coordinator-owned warmup boundaries", () => {
    expect(section).toContain("config.subagent.capsuleWarmup.enabled = true");
    expect(section).toContain("默认开启");
    expect(section).toContain("coordinator-owned");
    expect(section).toContain("fan-out");
    expect(section).toMatch(/Leaf agents.*do NOT trigger|leaf agents.*NEVER trigger/i);
  });

  it("keeps prompt injection byte-identical and READY-only", () => {
    expect(section).toContain("byte-identical prefix");
    expect(section).toContain("Reply READY only.");
    expect(section).toContain("user prompt TOP");
    expect(section).toContain("before spawn-meta/context-brief/task instructions");
  });

  it("records fail-open safety boundaries and non-goals", () => {
    expect(section).toContain("fail-open");
    expect(section).toContain("no session fork");
    expect(section).toContain("no hidden KV cache");
    expect(section).toContain("no live worker");
    expect(section).toContain("lifecycle recovery");
    expect(section).toMatch(/secrets|credentials|Authorization headers/);
  });

  it("documents unavailable-aware metrics and source references", () => {
    expect(section).toContain("cached_tokens");
    expect(section).toContain("unavailable");
    expect(section).toContain("fanout");
    expect(section).toContain("src/agents/context-capsule-protocol.ts");
    expect(section).toContain("src/tools/spawn-agent/tool.ts");
    expect(section).toContain("src/utils/config.ts");
    expect(section).toContain("tests/agents/agents-md-context-capsule-warmup.test.ts");
  });
});
