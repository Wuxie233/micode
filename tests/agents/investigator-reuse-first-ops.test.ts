import { describe, expect, it } from "bun:test";

import { investigatorAgent } from "../../src/agents/investigator";

const PROMPT = investigatorAgent.prompt ?? "";
const LOWER = PROMPT.toLowerCase();
const LOOKUP_FIRST_BLOCK =
  PROMPT.match(/<lookup-first-diagnosis[\s\S]*?<\/lookup-first-diagnosis>/)?.[0] ??
  "";
const LOOKUP_FIRST_BLOCK_LOWER = LOOKUP_FIRST_BLOCK.toLowerCase();

describe("investigator lookup-first diagnosis (issue #110)", () => {
  describe("block presence", () => {
    it("contains a <lookup-first-diagnosis> block", () => {
      expect(PROMPT).toContain("<lookup-first-diagnosis");
      expect(PROMPT).toContain("</lookup-first-diagnosis>");
    });

    it("places preflight after hard-restrictions and before process", () => {
      const restrictionsEnd = PROMPT.indexOf("</hard-restrictions>");
      const preflightStart = PROMPT.indexOf("<lookup-first-diagnosis");
      const processStart = PROMPT.indexOf("<process>");
      expect(restrictionsEnd).toBeGreaterThan(-1);
      expect(preflightStart).toBeGreaterThan(restrictionsEnd);
      expect(processStart).toBeGreaterThan(preflightStart);
    });
  });

  describe("required tool calls", () => {
    it("names project_memory_lookup as the first preflight step", () => {
      expect(LOOKUP_FIRST_BLOCK).toContain("project_memory_lookup");
      const projectMemoryIndex = LOOKUP_FIRST_BLOCK.indexOf("project_memory_lookup");
      const atlasIndex = LOOKUP_FIRST_BLOCK.indexOf("atlas_lookup");
      const fallbackIndex = LOOKUP_FIRST_BLOCK_LOWER.search(
        /fall\s+back\s+to\s+broad\s+(evidence|grep|(file\s+)?read)/,
      );

      expect(projectMemoryIndex).toBeGreaterThan(-1);
      expect(atlasIndex).toBeGreaterThan(-1);
      expect(fallbackIndex).toBeGreaterThan(-1);
      expect(projectMemoryIndex).toBeLessThan(atlasIndex);
      expect(projectMemoryIndex).toBeLessThan(fallbackIndex);
    });

    it("names atlas_lookup as a conditional preflight step", () => {
      expect(PROMPT).toContain("atlas_lookup");
    });
  });

  describe("hypothesis-not-verdict semantics", () => {
    it("treats hits as hypothesis, not a verdict or auto-fix", () => {
      expect(LOWER).toContain("hypothesis");
      expect(LOWER).toMatch(/not\s+a\s+verdict|not\s+a\s+license\s+to\s+act/);
    });

    it("requires current-evidence validation of any hit", () => {
      expect(LOWER).toMatch(/current\s+evidence|on-?site\s+evidence|file:line/);
    });
  });

  describe("failed-match vocabulary", () => {
    it("uses Project Memory observation: stale-suspected for miss/conflict", () => {
      expect(PROMPT).toContain("Project Memory observation: stale-suspected");
    });

    it("falls back to broad evidence gathering on miss/conflict", () => {
      expect(LOWER).toMatch(/broad\s+evidence|broad\s+grep|broad\s+(file\s+)?read/);
    });
  });

  describe("identity preservation", () => {
    it("explicitly preserves read-only identity inside the new block", () => {
      // Find the block body and assert read-only is named inside it (not just elsewhere in prompt).
      const blockMatch = PROMPT.match(
        /<lookup-first-diagnosis[\s\S]*?<\/lookup-first-diagnosis>/,
      );
      expect(blockMatch).not.toBeNull();
      const block = (blockMatch?.[0] ?? "").toLowerCase();
      expect(block).toMatch(/read-only/);
    });

    it("explicitly forbids collapsing investigator into executor", () => {
      const blockMatch = PROMPT.match(
        /<lookup-first-diagnosis[\s\S]*?<\/lookup-first-diagnosis>/,
      );
      const block = (blockMatch?.[0] ?? "").toLowerCase();
      // Either "not a license to act" or the explicit collapse guard wording.
      expect(block).toMatch(/not\s+a\s+license\s+to\s+act|not\s+collapse|acting\s+on\s+the\s+fix\s+is\s+the\s+executor/);
    });

    it("forbids quoting secrets from Project Memory entries", () => {
      expect(LOWER).toContain("secrets");
    });
  });

  describe("reuse reporting", () => {
    it("requires the Diagnosis package to surface reused hypothesis", () => {
      expect(LOWER).toMatch(/reused\s+hypothesis/);
    });
  });

  describe("non-regression on existing investigator contract", () => {
    it("still declares investigator is NOT the executor / planner / locator / analyzer / generic fallback", () => {
      expect(LOWER).toContain("not the executor");
      expect(LOWER).toContain("not the planner");
    });

    it("still forbids write / edit / commit / push / deploy / restart / mutation", () => {
      expect(LOWER).toContain("write");
      expect(LOWER).toContain("edit");
      expect(LOWER).toContain("commit");
      expect(LOWER).toContain("push");
      expect(LOWER).toContain("deploy");
      expect(LOWER).toContain("restart");
      expect(LOWER).toMatch(/mutate|mutation/);
    });

    it("still keeps the Diagnosis package output template", () => {
      expect(PROMPT).toContain("## Diagnosis:");
      expect(PROMPT).toContain("Confirmed facts");
      expect(PROMPT).toContain("Evidence chain");
      expect(PROMPT).toContain("Likely cause");
      expect(PROMPT).toContain("Uncertainty");
      expect(PROMPT).toContain("Escalation recommendation");
    });
  });
});
