import { describe, expect, it } from "bun:test";

import { executorDirectAgent } from "../../src/agents/executor-direct";

const PROMPT = executorDirectAgent.prompt ?? "";
const LOWER = PROMPT.toLowerCase();

const extractPromptBlock = (name: string) => {
  const pattern = new RegExp(`<${name}[^>]*>[\\s\\S]*?<\\/${name}>`);
  const match = PROMPT.match(pattern);
  return match?.[0] ?? "";
};

const PREFLIGHT_BLOCK = extractPromptBlock("reuse-first-ops-preflight");
const PREFLIGHT_LOWER = PREFLIGHT_BLOCK.toLowerCase();

describe("executor-direct reuse-first ops preflight (issue #110)", () => {
  describe("block presence", () => {
    it("contains a <reuse-first-ops-preflight> block", () => {
      expect(PROMPT).toContain("<reuse-first-ops-preflight");
      expect(PROMPT).toContain("</reuse-first-ops-preflight>");
      expect(PREFLIGHT_BLOCK).not.toBe("");
    });

    it("places preflight after execution-envelope and before process", () => {
      const envelopeEnd = PROMPT.indexOf("</execution-envelope>");
      const preflightStart = PROMPT.indexOf("<reuse-first-ops-preflight");
      const processStart = PROMPT.indexOf("<process>");
      expect(envelopeEnd).toBeGreaterThan(-1);
      expect(preflightStart).toBeGreaterThan(envelopeEnd);
      expect(processStart).toBeGreaterThan(preflightStart);
    });
  });

  describe("required tool calls", () => {
    it("names project_memory_lookup as the first preflight step", () => {
      expect(PREFLIGHT_BLOCK).toContain("project_memory_lookup");
    });

    it("names atlas_lookup as a conditional preflight step", () => {
      expect(PREFLIGHT_BLOCK).toContain("atlas_lookup");
    });
  });

  describe("discovery-hint semantics", () => {
    it("treats hits as discovery hint, not auto-execute runbook", () => {
      expect(PREFLIGHT_LOWER).toMatch(/discovery\s+hint/);
    });

    it("requires safe_recheck-style on-site verification", () => {
      expect(PREFLIGHT_LOWER).toContain("safe_recheck");
    });
  });

  describe("failed-match vocabulary", () => {
    it("uses Project Memory observation: stale-suspected for miss/conflict", () => {
      expect(PREFLIGHT_BLOCK).toContain("Project Memory observation: stale-suspected");
    });

    it("explicitly falls back to broad explore on miss or conflict", () => {
      expect(PREFLIGHT_LOWER).toMatch(/broad\s+explore/);
    });
  });

  describe("safety non-regression", () => {
    it("explicitly preserves the Authorization field requirement", () => {
      expect(PREFLIGHT_BLOCK).toContain("Authorization field");
    });

    it("explicitly preserves destructive / restart / commit / push / deploy authorization", () => {
      expect(PREFLIGHT_LOWER).toContain("destructive operations");
      expect(PREFLIGHT_LOWER).toContain("restarts");
      expect(PREFLIGHT_LOWER).toContain("commits");
      expect(PREFLIGHT_LOWER).toContain("pushes");
      expect(PREFLIGHT_LOWER).toContain("deploys");
    });

    it("explicitly preserves mutation targeted-read", () => {
      expect(PREFLIGHT_LOWER).toMatch(/targeted[-\s]read|mutation[-\s]target/);
    });

    it("explicitly forbids quoting secrets from Project Memory entries", () => {
      expect(PREFLIGHT_LOWER).toContain("secrets");
    });
  });

  describe("reuse reporting", () => {
    it("requires the final report to surface reused facts", () => {
      expect(PREFLIGHT_LOWER).toMatch(/reused\s+facts/);
    });
  });

  describe("non-regression on existing executor-direct contract", () => {
    it("still declares the four escalation targets", () => {
      expect(LOWER).toContain("investigator");
      expect(LOWER).toContain("planner");
      expect(LOWER).toContain("executor");
      expect(LOWER).toContain("user confirmation");
    });

    it("still forbids spawn_agent / restart OpenCode / default commit/push", () => {
      expect(PROMPT).toContain("spawn_agent");
      expect(LOWER).toContain("restart");
      expect(LOWER).toContain("commit");
      expect(LOWER).toContain("push");
    });

    it("still keeps execution-envelope, self-review, verification rules", () => {
      expect(LOWER).toContain("execution envelope");
      expect(LOWER).toContain("self-review");
      expect(LOWER).toContain("verification");
    });

    it("still keeps the script-granularity-guard block", () => {
      expect(PROMPT).toContain("<script-granularity-guard");
    });
  });
});
