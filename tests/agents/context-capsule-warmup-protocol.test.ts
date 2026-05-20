import { describe, expect, it } from "bun:test";

import { CONTEXT_CAPSULE_PROTOCOL } from "@/agents/context-capsule-protocol";

describe("Context Capsule warmup protocol", () => {
  it("defines warmup as default-enabled coordinator-owned behavior", () => {
    expect(CONTEXT_CAPSULE_PROTOCOL).toContain("<warmup-boundary>");
    expect(CONTEXT_CAPSULE_PROTOCOL).toContain("Capsule warmup is enabled by default");
    expect(CONTEXT_CAPSULE_PROTOCOL).toContain("coordinator-owned");
    expect(CONTEXT_CAPSULE_PROTOCOL).toContain("already decided to fan out");
  });

  it("keeps warmup outside session forking and lifecycle recovery", () => {
    expect(CONTEXT_CAPSULE_PROTOCOL).toContain("Warmup is not a session fork");
    expect(CONTEXT_CAPSULE_PROTOCOL).toContain("not resume_subagent");
    expect(CONTEXT_CAPSULE_PROTOCOL).toContain("not a live worker");
    expect(CONTEXT_CAPSULE_PROTOCOL).toContain("must not change lifecycle recovery semantics");
  });

  it("requires a byte-identical prefix followed by READY-only reply text", () => {
    expect(CONTEXT_CAPSULE_PROTOCOL).toContain("same byte-identical prefix");
    expect(CONTEXT_CAPSULE_PROTOCOL).toContain("user prompt TOP for workers");
    expect(CONTEXT_CAPSULE_PROTOCOL).toContain("then append exactly: Reply READY only.");
  });

  it("forbids leaf-triggered warmup and preserves final injection contract", () => {
    expect(CONTEXT_CAPSULE_PROTOCOL).toContain(
      "Leaf agents, implementers, reviewers, and other workers NEVER trigger capsule warmup",
    );
    expect(CONTEXT_CAPSULE_PROTOCOL).toContain("Warmup must not change the injection contract");
    expect(CONTEXT_CAPSULE_PROTOCOL).toContain("before spawn-meta/context-brief/task instructions");
  });

  it("records warmup metrics separately from consumption metrics", () => {
    expect(CONTEXT_CAPSULE_PROTOCOL).toContain("Warmup metrics are separate");
    expect(CONTEXT_CAPSULE_PROTOCOL).toContain("Capsule warmup:");
    expect(CONTEXT_CAPSULE_PROTOCOL).toContain("cached_tokens");
    expect(CONTEXT_CAPSULE_PROTOCOL).toContain("reused_files");
    expect(CONTEXT_CAPSULE_PROTOCOL).toContain("targeted_rereads");
  });
});
