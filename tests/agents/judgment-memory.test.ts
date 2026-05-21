import { describe, expect, it } from "bun:test";
import { PROJECT_MEMORY_PROTOCOL } from "@/agents/project-memory-protocol";

describe("Project Memory Judgment Memory guidance", () => {
  const guidance = PROJECT_MEMORY_PROTOCOL.match(
    /<judgment-memory-guidance[\s\S]*?<\/judgment-memory-guidance>/,
  )?.[0] ?? "";

  it("defines Project Memory as agent-maintained Judgment Memory", () => {
    expect(guidance).toContain("Judgment Memory");
    expect(guidance).toContain("判断资产");
    expect(guidance).toContain("agent-maintained");
    expect(guidance).toContain("no Project Memory auto-promote");
  });

  it("requires reports to explain how memory affected judgment", () => {
    expect(guidance).toContain("记忆如何影响本次判断");
    expect(guidance).toContain("usage_guidance");
  });

  it("lists reusable judgment entry prose fields", () => {
    for (const token of [
      "applies_when",
      "rationale",
      "evidence_pointer",
      "invalidation_triggers",
      "usage_guidance",
    ]) {
      expect(guidance).toContain(token);
    }
  });

  it("states no-change is a legitimate default", () => {
    expect(guidance).toMatch(/no-change[\s\S]*(legitimate|合法|正当)/);
  });
});
