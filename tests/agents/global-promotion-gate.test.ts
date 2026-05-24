import { describe, expect, it } from "bun:test";

import { PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL } from "@/agents/project-scoped-skill-incubation";

const extractBlock = (source: string, tag: string) => {
  const match = source.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`));
  expect(match).not.toBeNull();
  return match?.[1] ?? "";
};

describe("PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL global promotion gate", () => {
  it("declares the project-scoped skill incubation protocol block", () => {
    expect(PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL).toContain("<project-scoped-skill-incubation");
    expect(PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL).toContain("</project-scoped-skill-incubation>");
  });

  it("forbids silent global promotion immediately after no global skill pollution", () => {
    const hardNonGoals = extractBlock(PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL, "hard-non-goals");

    const noGlobalPollutionIndex = hardNonGoals.indexOf("no global skill pollution");
    const noSilentPromotionIndex = hardNonGoals.indexOf("no silent global promotion");

    expect(noGlobalPollutionIndex).toBeGreaterThanOrEqual(0);
    expect(noSilentPromotionIndex).toBeGreaterThan(noGlobalPollutionIndex);
  });

  it("requires explicit user confirmation for global promotion", () => {
    const promotionCriteria = extractBlock(PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL, "promotion-criteria");

    expect(promotionCriteria).toContain("global-promotion");
    expect(promotionCriteria).toContain("user confirmation");
    expect(promotionCriteria).toContain("explicit");
  });
});
