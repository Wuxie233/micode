import { describe, expect, it } from "bun:test";

import { implementerBackendAgent } from "@/agents/implementer-backend";
import { implementerFrontendCodeAgent } from "@/agents/implementer-frontend-code";
import { implementerFrontendUiAgent } from "@/agents/implementer-frontend-ui";
import { implementerGeneralAgent } from "@/agents/implementer-general";
import { reviewerAgent } from "@/agents/reviewer";

const implementerPrompts = [
  { name: "implementer-backend", prompt: implementerBackendAgent.prompt ?? "" },
  { name: "implementer-frontend-code", prompt: implementerFrontendCodeAgent.prompt ?? "" },
  { name: "implementer-frontend-ui", prompt: implementerFrontendUiAgent.prompt ?? "" },
  { name: "implementer-general", prompt: implementerGeneralAgent.prompt ?? "" },
];

describe("context capsule mutation/reviewer boundary guard", () => {
  it("requires all domain implementers to targeted-read before edit/write despite fresh hash-matched capsules", () => {
    for (const { name, prompt } of implementerPrompts) {
      expect(prompt, `${name} prompt`).toContain("<implementer-capsule-contract");
      expect(prompt, `${name} prompt`).toContain("MUST targeted-read every file before editing or writing it");
      expect(prompt, `${name} prompt`).toContain(
        "even if the capsule says the file is hash-matched, fresh, or already read by another worker",
      );
      expect(prompt, `${name} prompt`).toContain("skipped_rereads may include only non-target, non-mutated files");
      expect(prompt, `${name} prompt`).toContain(
        "MUST NOT include files you edited, wrote, verified, or relied on because of a stale-hint",
      );
    }
  });

  it("requires reviewers to targeted-read review scope before approval despite capsule warm-starts", () => {
    const prompt = reviewerAgent.prompt ?? "";

    expect(prompt).toContain("<reviewer-capsule-contract");
    expect(prompt).toContain("never replaces review evidence");
    expect(prompt).toContain(
      "MUST targeted-read every file in review scope before emitting APPROVED/CHANGES_REQUESTED",
    );
    expect(prompt).toContain(
      "changed implementation files, test files, contract files, behavior/commitment source files",
    );
    expect(prompt).toContain("skipped_rereads is always empty because mandatory targeted rereads cannot be skipped");
  });
});
