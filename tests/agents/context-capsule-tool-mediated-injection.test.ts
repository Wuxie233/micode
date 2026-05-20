import { describe, expect, it } from "bun:test";

import { CONTEXT_CAPSULE_PROTOCOL } from "@/agents/context-capsule-protocol";

const REQUIRED_TOKENS = [
  "MAY pass a capsule REFERENCE",
  "path, sha, and token only",
  "spawn_agent.contextCapsule",
  "spawn_agent tool will read",
  "re-verify sha and token",
  "spawn-time safety guard",
  "saves parent-agent OUTPUT cost",
  "Legacy callers MAY still pass the full body",
  "spawn-time safety guard runs in BOTH paths",
  "ref_and_content_conflict",
  "MVP-scoped to spawn_agent only",
  "Built-in Task and executor context-brief are not covered",
  "byte-identical",
  "resolver runs once per task before warmup decision-making",
];

describe("context capsule tool-mediated reference injection protocol", () => {
  it("declares the tool-mediated reference injection block", () => {
    expect(CONTEXT_CAPSULE_PROTOCOL).toContain("<tool-mediated-ref-injection>");
    expect(CONTEXT_CAPSULE_PROTOCOL).toContain("</tool-mediated-ref-injection>");
  });

  it("preserves the required tool-mediated reference injection commitments", () => {
    for (const token of REQUIRED_TOKENS) {
      expect(CONTEXT_CAPSULE_PROTOCOL, token).toContain(token);
    }
  });

  it("keeps tool-mediated reference injection between injection contract and dispatch trigger", () => {
    const injectionContractIndex = CONTEXT_CAPSULE_PROTOCOL.indexOf("</injection-contract>");
    const toolMediatedIndex = CONTEXT_CAPSULE_PROTOCOL.indexOf("<tool-mediated-ref-injection>");
    const dispatchTriggerIndex = CONTEXT_CAPSULE_PROTOCOL.indexOf("<dispatch-trigger>");

    expect(injectionContractIndex).toBeGreaterThan(-1);
    expect(toolMediatedIndex).toBeGreaterThan(injectionContractIndex);
    expect(dispatchTriggerIndex).toBeGreaterThan(toolMediatedIndex);
  });
});
