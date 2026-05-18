import { describe, expect, it } from "bun:test";

import { implementerBackendAgent } from "@/agents/implementer-backend";
import { IMPLEMENTER_CAPSULE_CONTRACT } from "@/agents/implementer-capsule-contract";
import { implementerFrontendCodeAgent } from "@/agents/implementer-frontend-code";
import { implementerFrontendUiAgent } from "@/agents/implementer-frontend-ui";
import { implementerGeneralAgent } from "@/agents/implementer-general";

const DOMAIN_IMPLEMENTER_PROMPTS = [
  implementerFrontendUiAgent.prompt ?? "",
  implementerFrontendCodeAgent.prompt ?? "",
  implementerBackendAgent.prompt ?? "",
  implementerGeneralAgent.prompt ?? "",
];

describe("implementer capsule contract", () => {
  it("exports the implementer-specific working-set capsule rules", () => {
    expect(IMPLEMENTER_CAPSULE_CONTRACT).toContain("<implementer-capsule-contract");
    expect(IMPLEMENTER_CAPSULE_CONTRACT).toContain("warm-start only");
    expect(IMPLEMENTER_CAPSULE_CONTRACT).toContain("MUST targeted-read every file before editing or writing it");
    expect(IMPLEMENTER_CAPSULE_CONTRACT).toContain("even if the capsule says the file is hash-matched");
    expect(IMPLEMENTER_CAPSULE_CONTRACT).toContain("stale-hint");
    expect(IMPLEMENTER_CAPSULE_CONTRACT).toContain("requires targeted-read");
  });

  it("requires implementers to consult prior work-set guidance before new searches", () => {
    expect(IMPLEMENTER_CAPSULE_CONTRACT).toContain("Prior Queries");
    expect(IMPLEMENTER_CAPSULE_CONTRACT).toContain("Do Not Repeat");
    expect(IMPLEMENTER_CAPSULE_CONTRACT).toContain("Rejected Hypotheses");
    expect(IMPLEMENTER_CAPSULE_CONTRACT).toContain("before launching new broad searches");
  });

  it("defines the capsule consumption report shape", () => {
    expect(IMPLEMENTER_CAPSULE_CONTRACT).toContain("Capsule consumption");
    expect(IMPLEMENTER_CAPSULE_CONTRACT).toContain("reused_files");
    expect(IMPLEMENTER_CAPSULE_CONTRACT).toContain("skipped_rereads");
    expect(IMPLEMENTER_CAPSULE_CONTRACT).toContain("targeted_rereads");
    expect(IMPLEMENTER_CAPSULE_CONTRACT).toContain("new_searches");
    expect(IMPLEMENTER_CAPSULE_CONTRACT).toContain("Capsule consumption: none");
  });

  it("injects the contract into every domain-routed implementer prompt", () => {
    for (const prompt of DOMAIN_IMPLEMENTER_PROMPTS) {
      expect(prompt).toContain(IMPLEMENTER_CAPSULE_CONTRACT);
      expect(prompt).toContain("<implementer-capsule-contract");
    }
  });
});
