import { describe, expect, it } from "bun:test";
import { PROJECT_SKILL_PROMOTION_GATE_TOKENS } from "@/agents/layered-workflow-constants";
import { PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL } from "@/agents/project-scoped-skill-incubation";

describe("project-scoped-skill-incubation quality-gate sub-block", () => {
  it("declares a <quality-gate> sub-block", () => {
    expect(PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL).toContain("<quality-gate");
    expect(PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL).toContain("</quality-gate>");
  });

  it("names all five canonical gate criteria", () => {
    for (const token of PROJECT_SKILL_PROMOTION_GATE_TOKENS) {
      expect(PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL).toContain(token);
    }
  });

  it("explicitly enumerates safety-scan items: secret, destructive, restart, force-push, remote write", () => {
    // safety-scan must reference the same hard-kernel items as global-kernel-boundary
    for (const item of ["secret", "destructive", "restart", "force-push", "remote write"]) {
      expect(PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL).toContain(item);
    }
  });

  it("requires >=2 independent evidence pieces under repeat-evidence", () => {
    expect(PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL).toMatch(/repeat-evidence[\s\S]{0,200}(≥|>=|至少)\s*2/);
  });
});
