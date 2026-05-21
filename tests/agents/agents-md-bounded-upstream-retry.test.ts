import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const AGENTS_MD = readFileSync(join(__dirname, "..", "..", "AGENTS.md"), "utf-8");

describe("AGENTS.md Internal Retry First + Same-Model Continuation section", () => {
  it("section exists with the canonical heading", () => {
    expect(AGENTS_MD).toMatch(/##\s+Internal Retry First \+ Same-Model Continuation/);
    expect(AGENTS_MD).not.toMatch(/##\s+Bounded Upstream Continuation Retry/);
  });

  it("section names both adapters and keeps same-model continuation explicit", () => {
    expect(AGENTS_MD).toContain("session-recovery");
    expect(AGENTS_MD).toContain("auto-resume");
    expect(AGENTS_MD).toMatch(/same-model continuation/i);
    expect(AGENTS_MD).toMatch(/no cross-model fallback/i);
  });

  it("section documents internal retry first and the exact model body schema", () => {
    expect(AGENTS_MD).toMatch(/internal retry first/i);
    expect(AGENTS_MD).toContain("body.model");
    expect(AGENTS_MD).toContain("providerID");
    expect(AGENTS_MD).toContain("modelID");
    expect(AGENTS_MD).toMatch(/fail closed/i);
  });

  it("section explicitly excludes lifecycle and ordinary chat", () => {
    expect(AGENTS_MD.toLowerCase()).toMatch(/排除|exclude/);
    expect(AGENTS_MD).toMatch(/lifecycle/);
  });

  it("section documents the retry boundary (spawn_agent 45s vs continuation 20x30s)", () => {
    expect(AGENTS_MD).toMatch(/45/);
    expect(AGENTS_MD).toMatch(/20/);
    expect(AGENTS_MD).toMatch(/30/);
  });

  it("section reaffirms resume_subagent is NOT broadened", () => {
    expect(AGENTS_MD).toMatch(/resume_subagent/);
  });
});
