import { describe, expect, it } from "bun:test";

import { BRAINSTORMER_PROMPT } from "@/agents/brainstormer";
import { COMMANDER_PROMPT } from "@/agents/commander";
import { PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL } from "@/agents/project-scoped-skill-incubation";

describe("project-scoped skill incubation protocol", () => {
  it("declares the lifecycle states exactly", () => {
    const states = [...PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL.matchAll(/<state id="([^"]+)">/gu)].map(
      (match) => match[1],
    );

    expect(states).toEqual(["candidate", "active", "stale-suspected", "repairing", "deprecated", "archived"]);
  });

  it("covers preflight, stale detection, and parent agent repair", () => {
    const protocol = PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL;

    expect(protocol).toContain("preflight");
    expect(protocol).toContain("stale-suspected");
    expect(protocol).toContain("Skill observation");
    expect(protocol).toContain("parent agent repair");
    expect(protocol).toMatch(/repair|demote|deprecat/iu);
  });

  it("forbids global skill pollution and runtime expansion", () => {
    const protocol = PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL;

    expect(protocol).toContain("no global skill pollution");
    expect(protocol).toContain("project-scoped");
    expect(protocol).toContain("no global skill write");
    expect(protocol).toContain("no runtime/hook/tool changes");
  });

  it("treats repeated occurrence as candidate evidence", () => {
    expect(PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL).toContain("重复出现");
    expect(PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL).toMatch(/candidate/iu);
  });

  it("injects the project-scoped incubation protocol into primary prompts", () => {
    for (const prompt of [BRAINSTORMER_PROMPT, COMMANDER_PROMPT]) {
      expect(prompt).toContain("<project-scoped-skill-incubation");
      expect(prompt).toContain("no global skill pollution");
    }
  });
});
