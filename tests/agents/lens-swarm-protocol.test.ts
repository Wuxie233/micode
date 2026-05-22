import { describe, expect, it } from "bun:test";

import { LENS_SWARM_PROTOCOL } from "@/agents/lens-swarm-protocol";

describe("Lens Swarm protocol prompt fragment", () => {
  it("declares swarm as read-only discovery/review, not execution", () => {
    const protocol = LENS_SWARM_PROTOCOL.toLowerCase();

    expect(protocol).toContain("lens swarm protocol");
    expect(protocol).toContain("read-only");
    expect(protocol).toContain("not an execution mechanism");
    expect(protocol).toContain("does not mutate");
  });

  it("enumerates the default lens pool", () => {
    const protocol = LENS_SWARM_PROTOCOL;

    expect(protocol).toContain("history-archaeology");
    expect(protocol).toContain("entrypoint-boundary");
    expect(protocol).toContain("regression-drift-guard");
    expect(protocol).toContain("safety-recovery");
    expect(protocol).toContain("minimal-scope-yagni");
    expect(protocol).toContain("contract-integration");
  });

  it("requires coordinator synthesis and explicit adoption decisions", () => {
    const protocol = LENS_SWARM_PROTOCOL;

    expect(protocol).toContain("coordinator synthesis");
    expect(protocol).toContain("采纳");
    expect(protocol).toContain("不采纳");
    expect(protocol).toContain("Cannot Assess");
  });

  it("keeps critic role compatibility explicit", () => {
    const protocol = LENS_SWARM_PROTOCOL;

    expect(protocol).toContain("critic");
    expect(protocol).toContain("redteam");
    expect(protocol).toContain("yagni");
    expect(protocol).toContain("explicit critic-role compatibility");
  });

  it("requires value-preserving synthesis signals and coordinator columns", () => {
    const protocol = LENS_SWARM_PROTOCOL;

    expect(protocol).toContain("value-preserving");
    expect(protocol).toContain("preserve");
    expect(protocol).toContain("improve");
    expect(protocol).toContain("guardrail");
    expect(protocol).toContain("reject-overconservative");
    expect(protocol).toContain("保护原方案核心价值");
    expect(protocol).toContain("显式驳回过度保守建议");
    expect(protocol).toContain("即使综合后方案弱于原方案也必须说明为什么这个 trade-off 值得");
    expect(protocol).toContain("acceptable risk");
    expect(protocol).toContain("worth-keeping");
    expect(protocol).toContain("strict risks");
    expect(protocol).toContain("acceptable risks");
    expect(protocol).toContain("trade-off");
    expect(protocol).toContain("improvement suggestions");
    expect(protocol).toContain("preserve / upgrade / guardrail / reject-overconservative");
  });
});
