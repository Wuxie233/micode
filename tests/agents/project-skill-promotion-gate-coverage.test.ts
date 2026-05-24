import { describe, expect, it } from "bun:test";
import { PROJECT_SKILL_PROMOTION_GATE_TOKENS } from "@/agents/layered-workflow-constants";
import { PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL } from "@/agents/project-scoped-skill-incubation";

describe("project-skill-promotion-gate combined coverage", () => {
  it("contains <quality-gate>, <hard-non-goals>, <promotion-criteria> sub-blocks", () => {
    expect(PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL).toContain("<quality-gate");
    expect(PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL).toContain("<hard-non-goals");
    expect(PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL).toContain("<promotion-criteria");
  });

  it("declares all 5 quality-gate criteria, plus project-active and global-promotion paths", () => {
    for (const token of PROJECT_SKILL_PROMOTION_GATE_TOKENS) {
      expect(PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL).toContain(token);
    }
  });

  it("requires user confirmation for global promotion AND keeps 'no global skill pollution'", () => {
    expect(PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL).toContain("no silent global promotion");
    expect(PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL).toContain("no global skill pollution");
    expect(PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL).toMatch(
      /global[- ]promotion[\s\S]{0,300}(用户.{0,3}确认|user confirmation)/,
    );
  });
});
