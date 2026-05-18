import { describe, expect, it } from "bun:test";

import { CONTEXT_CAPSULE_PROTOCOL } from "@/agents/context-capsule-protocol";
import { octtoAgent } from "@/agents/octto";

describe("octto context capsule prompt", () => {
  const prompt = octtoAgent.prompt ?? "";

  it("injects the shared context capsule protocol and octto v2 hook", () => {
    expect(prompt).toContain(CONTEXT_CAPSULE_PROTOCOL);
    expect(prompt).toContain('<context-capsule-v2-hook scope="octto">');
  });

  it("keeps auto-resume reuse through reusable context capsules explicit", () => {
    expect(prompt).toContain("auto-resume");
    expect(prompt).toContain("find_reusable_context_capsule");
  });

  it("keeps octto working-set reuse constraints and metrics explicit", () => {
    expect(prompt).toContain("source snapshots");
    expect(prompt).toContain("prior queries");
    expect(prompt).toContain("stale hints");
    expect(prompt).toContain("per-source freshness");
    expect(prompt).toContain("before fan-out");
    expect(prompt).toContain("Capsule Reuse Metrics");
    expect(prompt).toContain("reused_files");
    expect(prompt).toContain("skipped_rereads");
    expect(prompt).toContain("targeted_rereads");
    expect(prompt).toContain("new_searches");
    expect(prompt).toContain("never inject stale full bodies");
  });

  it("describes reusable capsule inputs without exposing derived git context as args", () => {
    expect(prompt).toContain(
      "Call `find_reusable_context_capsule` with `lifecycle_issue` and task hint inputs (`topic_hint`/`since`); branch and worktree are derived internally.",
    );
    expect(prompt).not.toContain(
      "Call `find_reusable_context_capsule` with current lifecycle_issue, branch, and worktree.",
    );
  });
});
