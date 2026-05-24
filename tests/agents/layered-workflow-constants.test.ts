import { describe, expect, it } from "bun:test";
import {
  GLOBAL_KERNEL_BOUNDARY_TOKENS,
  NO_SKILL_READ_LIST_TOKENS,
  PROJECT_SKILL_PROMOTION_GATE_TOKENS,
  SKILL_CREATOR_ROUTING_TOKENS,
  WORKFLOW_SELF_AUDIT_TOKENS,
} from "@/agents/layered-workflow-constants";

describe("layered-workflow-constants", () => {
  it("exports skill-creator routing tokens with stable keys", () => {
    expect(SKILL_CREATOR_ROUTING_TOKENS).toContain("skill-creator");
    expect(SKILL_CREATOR_ROUTING_TOKENS).toContain("explicit skill creation");
    expect(SKILL_CREATOR_ROUTING_TOKENS).toContain("skill-creator-default-path");
  });

  it("exports global-kernel-boundary tokens covering security primitives", () => {
    for (const token of [
      "global=boundary",
      "skill=method",
      "agent=free reasoning",
      "secret",
      "remote write",
      "restart",
      "force-push",
      "destructive",
      "always-on",
    ]) {
      expect(GLOBAL_KERNEL_BOUNDARY_TOKENS).toContain(token);
    }
  });

  it("exports workflow-self-audit tokens covering observation-only semantics", () => {
    for (const token of [
      "workflow-self-audit",
      "friction-point",
      "observation-only",
      "no background daemon",
      "no autonomous global config edit",
    ]) {
      expect(WORKFLOW_SELF_AUDIT_TOKENS).toContain(token);
    }
  });

  it("exports project-skill-promotion-gate tokens covering 5 criteria", () => {
    for (const token of ["repeat-evidence", "stable-steps", "trigger-boundary", "safety-scan", "basic-verification"]) {
      expect(PROJECT_SKILL_PROMOTION_GATE_TOKENS).toContain(token);
    }
  });

  it("exports no-skill-read-list tokens used by negative-listing drift guard", () => {
    expect(NO_SKILL_READ_LIST_TOKENS.requiredBlockTag).toBe("no-skill-read-list");
    expect(NO_SKILL_READ_LIST_TOKENS.forbiddenListingPatterns.length).toBeGreaterThanOrEqual(3);
    // Negative-listing regex source strings must include at least these semantic patterns:
    const joined = NO_SKILL_READ_LIST_TOKENS.forbiddenListingPatterns.join("|");
    expect(joined).toMatch(/skill/i);
  });
});
