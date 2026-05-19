import { describe, expect, it } from "bun:test";

import { plannerAgent } from "@/agents/planner";

const prompt = plannerAgent.prompt ?? "";

describe("planner boundary-first task contract", () => {
  describe("<boundary-first-precedence> block", () => {
    it("declares the block with priority and description", () => {
      expect(prompt).toContain('<boundary-first-precedence priority="critical"');
      expect(prompt).toContain(
        "Semantic / coupling / reuse / contract boundaries outrank one-file and maximum-parallelism heuristics",
      );
    });

    it("sits inside <micro-task-design> before <granularity>", () => {
      const microIdx = prompt.indexOf("<micro-task-design>");
      const precedenceIdx = prompt.indexOf("<boundary-first-precedence");
      const granularityIdx = prompt.indexOf("<granularity>");
      expect(microIdx).toBeGreaterThan(0);
      expect(precedenceIdx).toBeGreaterThan(microIdx);
      expect(granularityIdx).toBeGreaterThan(precedenceIdx);
    });

    it("references .mindmodel/architecture/coupling-reuse.md as the single source", () => {
      expect(prompt).toContain(".mindmodel/architecture/coupling-reuse.md");
    });

    it("forbids splitting a coupling surface across batches for parallelism", () => {
      expect(prompt).toContain("Boundary-first outranks file-count parallelism");
    });

    it("documents the conservative default for boundary uncertainty", () => {
      expect(prompt).toContain("Conservative default for boundary uncertainty");
    });
  });

  describe("<task-node-format> mandatory philosophy fields", () => {
    it("contains Coupling surface as a mandatory field with explicit unfit-on-missing wording", () => {
      expect(prompt).toContain("**Coupling surface:**");
      expect(prompt).toMatch(/Coupling surface[\s\S]{0,400}MANDATORY field/u);
    });

    it("contains Reused wheels as a mandatory field", () => {
      expect(prompt).toContain("**Reused wheels:**");
      expect(prompt).toMatch(/Reused wheels[\s\S]{0,400}MANDATORY field/u);
    });

    it("contains New wheel justification as a mandatory field and forbids 'none' as a value when introducing a new wheel", () => {
      expect(prompt).toContain("**New wheel justification:**");
      expect(prompt).toMatch(/New wheel justification[\s\S]{0,400}MANDATORY field/u);
      expect(prompt).toContain('"none" is NOT permitted as a value when a new wheel is actually being introduced');
    });

    it("places the three philosophy fields AFTER the existing core fields (File / Test / Depends / Domain / Atlas-impact / Review policy)", () => {
      const reviewPolicyIdx = prompt.indexOf("**Review policy:** mandatory | skip-eligible");
      const couplingIdx = prompt.indexOf("**Coupling surface:**");
      const reusedIdx = prompt.indexOf("**Reused wheels:**");
      const newWheelIdx = prompt.indexOf("**New wheel justification:**");
      expect(reviewPolicyIdx).toBeGreaterThan(0);
      expect(couplingIdx).toBeGreaterThan(reviewPolicyIdx);
      expect(reusedIdx).toBeGreaterThan(couplingIdx);
      expect(newWheelIdx).toBeGreaterThan(reusedIdx);
    });
  });

  describe("<principles> additions", () => {
    it("declares the boundary-first principle", () => {
      expect(prompt).toContain('<principle name="boundary-first">');
    });

    it("declares the mandatory-philosophy-fields principle", () => {
      expect(prompt).toContain('<principle name="mandatory-philosophy-fields">');
    });

    it("declares the wheels-first-source-of-truth principle pointing at .mindmodel", () => {
      expect(prompt).toContain('<principle name="wheels-first-source-of-truth">');
      expect(prompt).toMatch(/wheels-first-source-of-truth[\s\S]{0,300}\.mindmodel\/architecture\/coupling-reuse\.md/u);
    });
  });

  describe("<never-do> additions", () => {
    it("forbids emitting a Task node missing any of the three philosophy fields", () => {
      expect(prompt).toMatch(
        /Never emit a Task node that lacks Coupling surface, Reused wheels, or New wheel justification/u,
      );
    });

    it("forbids writing 'none' for New wheel justification when introducing a new abstraction", () => {
      expect(prompt).toMatch(/Never write "none" for New wheel justification/u);
    });

    it("forbids grouping coupled tasks into one batch purely for parallelism", () => {
      expect(prompt).toMatch(/Never group tasks into the same batch purely to maximize implementer parallelism/u);
    });
  });

  describe("skeleton-template hygiene", () => {
    it("contains the `## Review Policy` heading exactly once (duplicate removed)", () => {
      const matches = prompt.match(/^## Review Policy$/gmu) ?? [];
      expect(matches.length).toBe(1);
    });
  });
});
