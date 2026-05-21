import { promises as fs } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, test } from "vitest";

const README = resolve(__dirname, "..", "..", "README.md");

describe("README cross-reference for internal retry first + same-model continuation", () => {
  test("README names the internal-retry-first policy and same-model invariant", async () => {
    const text = await fs.readFile(README, "utf8");
    expect(text).toContain("Internal Retry First + Same-Model Continuation");
    expect(text).toMatch(/same-model continuation only/i);
    expect(text).toMatch(/model unresolved.*fail closed/i);
  });

  test("README preserves the 20x30s bounded retry numbers", async () => {
    const text = await fs.readFile(README, "utf8");
    expect(text).toMatch(/20\s*(?:次|attempts|times)?\s*[×x]\s*30\s*(?:秒|s|seconds)/i);
  });

  test("README points readers to mirrors, designs, behavior node, code surfaces, and exclusions", async () => {
    const text = await fs.readFile(README, "utf8");

    expect(text).toContain("AGENTS.md");
    expect(text).toContain("atlas/20-behavior/bounded-upstream-continuation-retry.md");
    expect(text).toContain("thoughts/shared/designs/2026-05-22-upstream-recovery-internal-retry-design.md");
    expect(text).toContain("thoughts/shared/designs/2026-05-16-bounded-upstream-error-continuation-retry-design.md");
    expect(text).toContain("src/workflow-retry/policy.ts");
    expect(text).toContain("src/hooks/session-recovery.ts");
    expect(text).toContain("src/octto/auto-resume/dispatcher.ts");
    expect(text).toMatch(/lifecycle/);
    expect(text).toMatch(/spawn_agent/);
    expect(text).toMatch(/resume_subagent/);
    expect(text).toMatch(/ordinary chat/i);
  });
});
