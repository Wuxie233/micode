import { describe, expect, it } from "bun:test";
import { applyContextCapsulePrefix, renderContextCapsulePrefix } from "@/agents/context-capsule/injector";
import type { ContextCapsuleRef } from "@/agents/context-capsule/types";
import { buildWarmupPrompt } from "@/agents/context-capsule/warmup/prompt";
import { WARMUP_READY_INSTRUCTION } from "@/agents/context-capsule/warmup/types";

const CAPSULE: ContextCapsuleRef = {
  path: "thoughts/shared/context-capsules/2026-05-19-warmup-prompt-shape.md",
  sha: "sha-warmup-prompt-shape",
  token: "tok-shape",
  content: `---
lifecycle_issue: 106
branch: issue/106
head_sha: deadbeef
worktree: /root/CODE/issue-106
created_at: 2026-05-19T00:00:00.000Z
---

## Confirmed facts

- Warmup prompt must contain only the capsule prefix plus READY instruction.
`,
};

const TASK_PROMPT = `<spawn-meta task-id="6.2" />
<context-brief>
  <confirmed>
    - Task-specific context must not appear in the warmup request.
  </confirmed>
</context-brief>
Implement Task 6.2 with per-task deltas.`;

describe("capsule warmup prompt shape", () => {
  it("uses a byte-identical capsule block to the worker context-capsule prefix", () => {
    const shape = buildWarmupPrompt(CAPSULE);
    const workerPrompt = applyContextCapsulePrefix(TASK_PROMPT, CAPSULE);
    const workerPrefix = workerPrompt.slice(0, renderContextCapsulePrefix(CAPSULE).length);

    expect(shape.capsuleBlock).toBe(renderContextCapsulePrefix(CAPSULE));
    expect(shape.capsuleBlock).toBe(workerPrefix);
  });

  it("ends with READY-only and does not include per-task prompt material", () => {
    const shape = buildWarmupPrompt(CAPSULE);
    const fullPrompt = `${shape.capsuleBlock}${shape.instruction}`;
    const tailAfterCapsuleBlock = fullPrompt.slice(shape.capsuleBlock.length);

    expect(shape.instruction).toBe(WARMUP_READY_INSTRUCTION);
    expect(fullPrompt.endsWith("Reply READY only.")).toBe(true);
    expect(tailAfterCapsuleBlock).toBe("Reply READY only.");
    expect(fullPrompt).not.toContain("<spawn-meta");
    expect(fullPrompt).not.toContain("<context-brief");
    expect(fullPrompt).not.toContain("Implement Task 6.2");
    expect(fullPrompt).not.toContain("per-task deltas");
  });
});
