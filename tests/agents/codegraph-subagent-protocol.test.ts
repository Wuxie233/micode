import { describe, expect, it } from "bun:test";

import { CODEGRAPH_SUBAGENT_PROTOCOL } from "@/agents/codegraph-subagent-protocol";

describe("CODEGRAPH_SUBAGENT_PROTOCOL contract", () => {
  it("declares CodeGraph-first when configured", () => {
    expect(CODEGRAPH_SUBAGENT_PROTOCOL).toContain("CodeGraph-first");
    expect(CODEGRAPH_SUBAGENT_PROTOCOL).toContain("Prefer precise CodeGraph tools");
  });

  it("names the precise CodeGraph tools to prefer", () => {
    expect(CODEGRAPH_SUBAGENT_PROTOCOL).toContain("codegraph_search");
    expect(CODEGRAPH_SUBAGENT_PROTOCOL).toContain("codegraph_node");
    expect(CODEGRAPH_SUBAGENT_PROTOCOL).toContain("codegraph_callers");
    expect(CODEGRAPH_SUBAGENT_PROTOCOL).toContain("codegraph_callees");
    expect(CODEGRAPH_SUBAGENT_PROTOCOL).toContain("codegraph_impact");
  });

  it("marks codegraph_context as auxiliary only, not sole evidence", () => {
    expect(CODEGRAPH_SUBAGENT_PROTOCOL).toContain("codegraph_context");
    expect(CODEGRAPH_SUBAGENT_PROTOCOL).toContain("auxiliary");
    expect(CODEGRAPH_SUBAGENT_PROTOCOL).toContain("not sole evidence");
  });

  it("requires safe fallback to Glob / Grep / Read", () => {
    expect(CODEGRAPH_SUBAGENT_PROTOCOL).toContain("fallback");
    expect(CODEGRAPH_SUBAGENT_PROTOCOL).toContain("Glob");
    expect(CODEGRAPH_SUBAGENT_PROTOCOL).toContain("Grep");
  });

  it("declares fail-open and silent degradation, no user-facing unavailable report", () => {
    expect(CODEGRAPH_SUBAGENT_PROTOCOL).toContain("fail-open");
    expect(CODEGRAPH_SUBAGENT_PROTOCOL).toContain("silent");
    expect(CODEGRAPH_SUBAGENT_PROTOCOL).toContain("do not surface");
  });

  it("preserves the targeted-read safety line for mutation / review evidence", () => {
    expect(CODEGRAPH_SUBAGENT_PROTOCOL).toContain("targeted read");
    expect(CODEGRAPH_SUBAGENT_PROTOCOL).toContain("evidence");
  });

  it("declares optional / opt-in and never a hard dependency", () => {
    expect(CODEGRAPH_SUBAGENT_PROTOCOL).toContain("optional");
    expect(CODEGRAPH_SUBAGENT_PROTOCOL).toContain("opt-in");
    expect(CODEGRAPH_SUBAGENT_PROTOCOL).toContain("never a hard dependency");
  });

  it("retries at most once per narrow lookup on CodeGraph failure", () => {
    expect(CODEGRAPH_SUBAGENT_PROTOCOL).toContain("at most once");
  });
});
