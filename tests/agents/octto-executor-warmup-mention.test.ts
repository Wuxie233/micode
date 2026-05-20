import { describe, expect, it } from "bun:test";

import { executorAgent } from "@/agents/executor";
import { octtoAgent } from "@/agents/octto";

describe("octto/executor Context Capsule warmup mentions", () => {
  it("surfaces octto warmup as coordinator-owned diagnostic without session forking", () => {
    const prompt = octtoAgent.prompt ?? "";

    expect(prompt).toContain("Capsule warmup diagnostic");
    expect(prompt).toContain("coordinator-owned");
    expect(prompt).toContain("not a session fork");
    expect(prompt).toContain("surface it in the terminal report");
  });

  it("logs executor warmup progress only when attempted", () => {
    const prompt = executorAgent.prompt ?? "";

    expect(prompt).toContain("Capsule warmup");
    expect(prompt).toContain("lifecycle_log_progress");
    expect(prompt).toMatch(/ONLY when warmup was attempted|only when warmup was attempted/);
    expect(prompt).toContain("Skipped warmups remain silent");
  });
});
