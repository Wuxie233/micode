import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const AGENTS_MD = readFileSync(join(__dirname, "..", "..", "AGENTS.md"), "utf-8");

describe("AGENTS.md Layered Workflow & Global Kernel Boundary mirror", () => {
  it("declares the section", () => {
    expect(AGENTS_MD).toContain("## Layered Workflow & Global Kernel Boundary");
  });

  it("documents the three-layer split tokens", () => {
    expect(AGENTS_MD).toContain("global=boundary");
    expect(AGENTS_MD).toContain("skill=method");
    expect(AGENTS_MD).toContain("agent=free reasoning");
  });

  it("enumerates all hard-kernel items", () => {
    for (const item of ["secret", "remote write", "restart", "force-push", "destructive", "always-on"]) {
      expect(AGENTS_MD).toContain(item);
    }
  });

  it("references the prompt single source", () => {
    expect(AGENTS_MD).toContain("src/agents/global-kernel-boundary.ts");
  });
});

describe("AGENTS.md Workflow Self-Audit mirror", () => {
  it("declares the section", () => {
    expect(AGENTS_MD).toContain("## Workflow Self-Audit");
  });

  it("declares observation-only and no background daemon", () => {
    expect(AGENTS_MD).toContain("observation-only");
    expect(AGENTS_MD).toContain("no background daemon");
    expect(AGENTS_MD).toContain("no autonomous global config edit");
  });

  it("references the prompt single source", () => {
    expect(AGENTS_MD).toContain("src/agents/workflow-self-audit.ts");
  });
});

describe("AGENTS.md No Skill Read List mirror", () => {
  it("declares the section", () => {
    expect(AGENTS_MD).toContain("## No Skill Read List in Terminal Reports");
  });

  it("documents negative-listing forbidden patterns", () => {
    expect(AGENTS_MD).toContain("Skills?");
    expect(AGENTS_MD).toContain("已读");
    expect(AGENTS_MD).toContain("本轮");
  });

  it("references the brainstormer/commander byte-identical drift-guard", () => {
    expect(AGENTS_MD).toContain("byte-identical");
    expect(AGENTS_MD).toContain("effect-first-reporting");
  });
});
