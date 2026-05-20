import { describe, expect, it } from "bun:test";
import { renderContextCapsulePrefix } from "@/agents/context-capsule/injector";
import { buildWarmupPrompt, WarmupStaleError, WarmupUnsafeError } from "@/agents/context-capsule/warmup/prompt";
import { WARMUP_READY_INSTRUCTION } from "@/agents/context-capsule/warmup/types";

const FRESH_CAPSULE = {
  path: "thoughts/shared/context-capsules/2026-05-19-warmup-fixture.md",
  sha: "sha-fresh-1",
  token: "tok-fresh-1",
  content: `---
lifecycle_issue: 106
branch: issue/106
head_sha: deadbeef
worktree: /root/CODE/issue-106
created_at: 2026-05-19T00:00:00.000Z
---

## Confirmed facts
- Warmup is enabled by default.
`,
};

describe("buildWarmupPrompt — byte-identical prefix + READY-only", () => {
  it("returns capsuleBlock equal to renderContextCapsulePrefix output (byte-identical)", () => {
    const shape = buildWarmupPrompt(FRESH_CAPSULE);
    expect(shape.capsuleBlock).toBe(renderContextCapsulePrefix(FRESH_CAPSULE));
  });

  it("appends the frozen READY-only instruction (no task delta)", () => {
    const shape = buildWarmupPrompt(FRESH_CAPSULE);
    expect(shape.instruction).toBe(WARMUP_READY_INSTRUCTION);
    const fullText = `${shape.capsuleBlock}${shape.instruction}`;
    expect(fullText.endsWith("Reply READY only.")).toBe(true);
    // No task-specific delta or spawn-meta:
    expect(fullText).not.toContain("<task");
    expect(fullText).not.toContain("<spawn-meta");
    expect(fullText).not.toContain("<context-brief");
  });

  it("throws WarmupStaleError when capsule body contains a stale-hint marker", () => {
    const stale = {
      ...FRESH_CAPSULE,
      content: `${FRESH_CAPSULE.content}\n<!-- stale-hint path="x.ts" evidence="hash-mismatch" -->\n`,
    };
    expect(() => buildWarmupPrompt(stale)).toThrow(WarmupStaleError);
  });

  it("throws WarmupUnsafeError when capsule body contains a forbidden secret-looking token", () => {
    const leaky = {
      ...FRESH_CAPSULE,
      content: `${FRESH_CAPSULE.content}\nAuthorization: Bearer sk-abcdef0123456789\n`,
    };
    expect(() => buildWarmupPrompt(leaky)).toThrow(WarmupUnsafeError);
  });
});
