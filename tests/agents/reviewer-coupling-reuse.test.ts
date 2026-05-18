import { describe, expect, it } from "bun:test";

import { reviewerAgent } from "@/agents/reviewer";

const PROMPT = reviewerAgent.prompt ?? "";
const COUPLING_REUSE_REVIEW =
  PROMPT.match(/<coupling-reuse-review[\s\S]*?<\/coupling-reuse-review>/)?.[0] ?? "";
const FINAL_MARKER_RULE = PROMPT.match(/<final-marker-rule[\s\S]*?<\/final-marker-rule>/)?.[0] ?? "";

describe("reviewer coupling-reuse prompt contract", () => {
  it("requires checking the three boundary-first task fields from the context brief", () => {
    expect(COUPLING_REUSE_REVIEW).toContain("Coupling surface");
    expect(COUPLING_REUSE_REVIEW).toContain("Reused wheels");
    expect(COUPLING_REUSE_REVIEW).toContain("New wheel justification");
    expect(COUPLING_REUSE_REVIEW).toContain("context-brief");
  });

  it("defines explicit observations for coupling surface, wheel reuse, and new wheel violations", () => {
    expect(COUPLING_REUSE_REVIEW).toContain("Coupling observation: surface-crossed");
    expect(COUPLING_REUSE_REVIEW).toContain("Coupling observation: wheel-bypassed");
    expect(COUPLING_REUSE_REVIEW).toContain("Coupling observation: undeclared-wheel");
    expect(COUPLING_REUSE_REVIEW).toContain("Coupling observation: wheel-scope-exceeded");
    expect(COUPLING_REUSE_REVIEW).toContain("Coupling observation: plan-unfit");
  });

  it("fails closed when boundary-first task fields are missing or violated", () => {
    const rules = [...COUPLING_REUSE_REVIEW.matchAll(/<rule>([\s\S]*?)<\/rule>/g)].map(([, rule]) => rule);

    expect(
      rules.some((rule) => rule.includes("surface-crossed") && rule.includes("CHANGES REQUESTED")),
    ).toBe(true);
    expect(
      rules.some((rule) => rule.includes("wheel-bypassed") && rule.includes("CHANGES REQUESTED")),
    ).toBe(true);
    expect(
      rules.some((rule) => rule.includes("undeclared-wheel") && rule.includes("CHANGES REQUESTED")),
    ).toBe(true);
    expect(
      rules.some((rule) => rule.includes("plan-unfit") && rule.includes("CHANGES REQUESTED")),
    ).toBe(true);
  });

  it("keeps the coupling-reuse review compatible with the final verdict marker invariant", () => {
    expect(COUPLING_REUSE_REVIEW).toContain("verdict");
    expect(COUPLING_REUSE_REVIEW).toContain("final-marker-rule");
    expect(FINAL_MARKER_RULE).toContain("LAST line");
    expect(FINAL_MARKER_RULE).toContain("on its own line");
    expect(FINAL_MARKER_RULE).toContain("APPROVED");
    expect(FINAL_MARKER_RULE).toContain("CHANGES REQUESTED");
  });
});
