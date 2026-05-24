import { describe, expect, it } from "bun:test";
import { WORKFLOW_SELF_AUDIT_TOKENS } from "@/agents/layered-workflow-constants";
import { WORKFLOW_SELF_AUDIT_PROTOCOL } from "@/agents/workflow-self-audit";

describe("WORKFLOW_SELF_AUDIT_PROTOCOL", () => {
  it("declares a balanced workflow-self-audit block", () => {
    expect(WORKFLOW_SELF_AUDIT_PROTOCOL).toContain("<workflow-self-audit");
    expect(WORKFLOW_SELF_AUDIT_PROTOCOL).toContain("</workflow-self-audit>");
  });

  it("contains every canonical token from layered-workflow-constants", () => {
    for (const token of WORKFLOW_SELF_AUDIT_TOKENS) {
      expect(WORKFLOW_SELF_AUDIT_PROTOCOL).toContain(token);
    }
  });

  it("declares observation-only and forbids background daemon / autonomous global edits", () => {
    expect(WORKFLOW_SELF_AUDIT_PROTOCOL).toContain("observation-only");
    expect(WORKFLOW_SELF_AUDIT_PROTOCOL).toContain("no background daemon");
    expect(WORKFLOW_SELF_AUDIT_PROTOCOL).toContain("no autonomous global config edit");
  });

  it("names the legal output channels for an observation", () => {
    expect(WORKFLOW_SELF_AUDIT_PROTOCOL).toContain("Project Memory lesson");
    expect(WORKFLOW_SELF_AUDIT_PROTOCOL).toContain("atlas risk");
    expect(WORKFLOW_SELF_AUDIT_PROTOCOL).toContain("project skill candidate");
    expect(WORKFLOW_SELF_AUDIT_PROTOCOL).toContain("project workflow suggestion");
  });
});
