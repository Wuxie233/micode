import { describe, expect, it } from "bun:test";
import { SKILL_CREATOR_ROUTING_TOKENS } from "@/agents/layered-workflow-constants";
import { SKILL_CREATOR_ROUTING_PROTOCOL } from "@/agents/skill-creator-routing";

describe("SKILL_CREATOR_ROUTING_PROTOCOL", () => {
  it("declares a balanced skill-creator-routing block", () => {
    expect(SKILL_CREATOR_ROUTING_PROTOCOL).toContain("<skill-creator-routing");
    expect(SKILL_CREATOR_ROUTING_PROTOCOL).toContain("</skill-creator-routing>");
  });

  it("contains every canonical token from layered-workflow-constants", () => {
    for (const token of SKILL_CREATOR_ROUTING_TOKENS) {
      expect(SKILL_CREATOR_ROUTING_PROTOCOL).toContain(token);
    }
  });

  it("documents fallback when skill-creator is unavailable", () => {
    expect(SKILL_CREATOR_ROUTING_PROTOCOL.toLowerCase()).toContain("fallback");
    expect(SKILL_CREATOR_ROUTING_PROTOCOL).toContain("手动补评测");
  });
});
