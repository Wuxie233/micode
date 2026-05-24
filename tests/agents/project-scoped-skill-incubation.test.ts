import { describe, expect, it } from "bun:test";

import { PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL } from "@/agents/project-scoped-skill-incubation";

describe("PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL", () => {
  it("declares a balanced project-scoped-skill-incubation block", () => {
    expect(PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL).toContain("<project-scoped-skill-incubation");
    expect(PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL).toContain("</project-scoped-skill-incubation>");
  });

  it("declares a promotion-criteria block", () => {
    expect(PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL).toContain("<promotion-criteria");
    expect(PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL).toContain("</promotion-criteria>");
  });

  it("distinguishes project-active and global-promotion paths", () => {
    expect(PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL).toContain("project-active promotion 路径");
    expect(PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL).toContain("global-promotion 路径");
  });

  it("requires explicit user confirmation and stronger gate before global promotion", () => {
    for (const token of [
      "explicit user confirmation",
      "no silent global promotion",
      "跨项目 repeat-evidence",
      "hard-kernel safety-scan",
      "global trigger-boundary",
    ]) {
      expect(PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL).toContain(token);
    }
  });
});
