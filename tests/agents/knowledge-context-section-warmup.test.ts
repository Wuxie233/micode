import { describe, expect, it } from "bun:test";

import { KNOWLEDGE_CONTEXT_SECTION } from "@/agents/knowledge-context-section";

describe("KNOWLEDGE_CONTEXT_SECTION warmup status documentation", () => {
  it("declares Capsule warmup status as an optional fifth terminal status line", () => {
    expect(KNOWLEDGE_CONTEXT_SECTION).toContain("可选第五行状态");
    expect(KNOWLEDGE_CONTEXT_SECTION).toContain("Capsule warmup status:");
  });

  it("documents disabled and no-fanout omission semantics", () => {
    expect(KNOWLEDGE_CONTEXT_SECTION).toContain("disabled");
    expect(KNOWLEDGE_CONTEXT_SECTION).toContain("no fanout");
    expect(KNOWLEDGE_CONTEXT_SECTION).toContain("省略");
  });

  it("requires unavailable-aware warmup fields without fake numbers", () => {
    expect(KNOWLEDGE_CONTEXT_SECTION).toContain("outcome");
    expect(KNOWLEDGE_CONTEXT_SECTION).toContain("latency_ms");
    expect(KNOWLEDGE_CONTEXT_SECTION).toContain("cached_tokens");
    expect(KNOWLEDGE_CONTEXT_SECTION).toContain("fanout");
    expect(KNOWLEDGE_CONTEXT_SECTION).toContain("unavailable");
    expect(KNOWLEDGE_CONTEXT_SECTION).toContain("不得伪造");
  });
});
