import { describe, expect, it } from "bun:test";

import { executorAgent } from "@/agents/executor";

describe("executor context capsule aggregation prompt contract", () => {
  const prompt = executorAgent.prompt ?? "";

  it("requires executor to aggregate leaf Capsule consumption metrics", () => {
    expect(prompt).toContain("Capsule Reuse Metrics");
    expect(prompt).toContain("aggregate leaf Capsule consumption");
    expect(prompt).toContain("reused_files");
    expect(prompt).toContain("skipped_rereads");
    expect(prompt).toContain("targeted_rereads");
    expect(prompt).toContain("new_searches");
  });

  it("requires metrics to be returned to the coordinator", () => {
    expect(prompt).toContain("return Capsule Reuse Metrics to the coordinator");
    expect(prompt).toContain("Every batch summary must include Capsule Reuse Metrics");
  });

  it("forwards capsule freshness evidence and pointer through context-brief", () => {
    const contextBriefStart = prompt.indexOf("<context-brief priority=");
    expect(contextBriefStart).toBeGreaterThanOrEqual(0);
    const contextBrief = prompt.slice(contextBriefStart, prompt.indexOf("</context-brief>", contextBriefStart));

    expect(contextBrief).toContain("本次 Task 对应的工作集 capsule 摘要");
    expect(contextBrief).toContain("capsule token/path/SHA/freshness");
    expect(contextBrief).toContain("freshness evidence/pointer");
  });

  it("preserves capsule before spawn-meta before context-brief ordering guidance", () => {
    expect(prompt).toContain("capsule in front, context-brief after");
    expect(prompt).toContain(
      "<context-capsule> block at the user prompt top, then <spawn-meta>, then the per-task <context-brief>",
    );
  });
});
