import { describe, expect, it } from "bun:test";

import { executorAgent } from "@/agents/executor";

const prompt = executorAgent.prompt ?? "";

describe("executor boundary-first context-brief propagation", () => {
  describe("<context-brief><confirmed> template carries the 3 philosophy fields", () => {
    it("carries the Coupling surface line", () => {
      expect(prompt).toContain("本次 Task 耦合面 (Coupling surface):");
    });

    it("carries the Reused wheels line", () => {
      expect(prompt).toContain("本次 Task 复用轮子 (Reused wheels):");
    });

    it("carries the New wheel justification line", () => {
      expect(prompt).toContain("本次 Task 新轮子理由 (New wheel justification):");
    });

    it("instructs executor to escalate Plan unfit on missing fields, not to guess-fill", () => {
      expect(prompt).toContain("Plan unfit: missing Coupling surface");
      expect(prompt).toMatch(/escalate.{0,80}Plan unfit/u);
    });

    it("places the 3 fields inside the <context-brief> block (after Review policy, before </confirmed>)", () => {
      const contextBriefIdx = prompt.indexOf("<context-brief>");
      const couplingIdx = prompt.indexOf("本次 Task 耦合面 (Coupling surface)");
      const newWheelIdx = prompt.indexOf("本次 Task 新轮子理由 (New wheel justification)");
      const confirmedClose = prompt.indexOf("</confirmed>");
      expect(contextBriefIdx).toBeGreaterThan(0);
      expect(couplingIdx).toBeGreaterThan(contextBriefIdx);
      expect(newWheelIdx).toBeGreaterThan(couplingIdx);
      expect(confirmedClose).toBeGreaterThan(newWheelIdx);
    });

    it("keeps the 3 fields in the [BATCH1_CONTEXT_BRIEF] execution example", () => {
      const executionExampleStart = prompt.indexOf("<execution-example>");
      const executionExampleEnd = prompt.indexOf("</execution-example>");
      expect(executionExampleStart).toBeGreaterThan(0);
      expect(executionExampleEnd).toBeGreaterThan(executionExampleStart);

      const executionExample = prompt.slice(executionExampleStart, executionExampleEnd);
      expect(executionExample).toContain("[BATCH1_CONTEXT_BRIEF]");
      expect(executionExample).toContain("本次 Task 耦合面 (Coupling surface):");
      expect(executionExample).toContain("本次 Task 复用轮子 (Reused wheels):");
      expect(executionExample).toContain("本次 Task 新轮子理由 (New wheel justification):");
    });
  });

  describe("<construction-flow> Plan-unfit check", () => {
    it("step 1 mentions extracting the 3 mandatory philosophy fields", () => {
      expect(prompt).toContain("三项 mandatory 哲学字段 (Coupling surface / Reused wheels / New wheel justification)");
    });

    it("step 1 instructs executor to BLOCK on missing fields rather than guess-fill or skip", () => {
      expect(prompt).toContain("Plan-unfit check");
      expect(prompt).toMatch(/BLOCK[\s\S]{0,200}Plan unfit/u);
    });
  });

  describe("<rules> additions", () => {
    it("requires the 3 fields inside <context-brief><confirmed> on every implementer/reviewer spawn", () => {
      expect(prompt).toMatch(
        /Every spawn_agent call to implementer-\*\/reviewer MUST include the 3 philosophy fields/u,
      );
    });
  });

  describe("invariants preserved", () => {
    it("<review-policy-execution> block is still present", () => {
      expect(prompt).toContain('<review-policy-execution priority="critical"');
    });

    it("<behavior-checkpoint-maintenance> block is still present", () => {
      expect(prompt).toContain('<behavior-checkpoint-maintenance priority="high"');
    });

    it("batch-first parallel fan-out language is preserved (no concurrency runtime change)", () => {
      expect(prompt).toContain("Fire ALL implementers as spawn_agent calls in ONE message");
    });
  });
});
