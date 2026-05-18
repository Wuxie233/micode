import { describe, expect, it } from "bun:test";

import { reviewerAgent } from "@/agents/reviewer";

const PROMPT = reviewerAgent.prompt ?? "";
const CAPSULE_CONTRACT = PROMPT.match(/<reviewer-capsule-contract[\s\S]*?<\/reviewer-capsule-contract>/)?.[0] ?? "";

describe("reviewer capsule contract", () => {
  it("requires targeted reads before final review verdicts", () => {
    expect(CAPSULE_CONTRACT).toContain("MAY consult");
    expect(CAPSULE_CONTRACT).toContain("MUST targeted-read every file in review scope");
    expect(CAPSULE_CONTRACT).toContain("APPROVED/CHANGES_REQUESTED");
  });

  it("treats stale hints as hard fresh-read signals", () => {
    expect(CAPSULE_CONTRACT).toContain("stale-hint");
    expect(CAPSULE_CONTRACT).toContain("hard fresh read signal");
  });

  it("requires capsule consumption metrics in findings when a capsule is present", () => {
    expect(CAPSULE_CONTRACT).toContain("Capsule consumption");
    expect(CAPSULE_CONTRACT).toContain("reused_files");
    expect(CAPSULE_CONTRACT).toContain("skipped_rereads");
    expect(CAPSULE_CONTRACT).toContain("always empty");
    expect(CAPSULE_CONTRACT).toContain("targeted_rereads");
    expect(CAPSULE_CONTRACT).toContain("new_searches");
  });

  it("does not turn a missing capsule into a finding", () => {
    expect(CAPSULE_CONTRACT).toContain("Capsule consumption: none");
    expect(CAPSULE_CONTRACT).toContain("not a finding");
  });
});
