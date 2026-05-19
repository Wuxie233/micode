import { describe, expect, it } from "bun:test";

import { applyContextCapsulePrefix, renderContextCapsulePrefix } from "@/agents/context-capsule/injector";
import type { ContextCapsuleRef } from "@/agents/context-capsule/types";

function capsule(): ContextCapsuleRef {
  return {
    path: "thoughts/context-capsules/issue-106.md",
    sha: "sha-byte-identity-106",
    token: "fresh-token-106",
    content: `---
lifecycle_issue: 106
---

## Confirmed Facts

- Shared capsule body for all fan-out workers.
`,
  };
}

function splitPrefixAndTail(prompt: string, expectedPrefix: string): { prefix: string; tail: string } {
  expect(prompt.startsWith(expectedPrefix)).toBe(true);
  return {
    prefix: prompt.slice(0, expectedPrefix.length),
    tail: prompt.slice(expectedPrefix.length),
  };
}

describe("capsule warmup behavior — subagent prompt byte identity", () => {
  it("shares a byte-identical capsule prefix while keeping task-specific deltas in prompt tails", () => {
    const sharedCapsule = capsule();
    const expectedPrefix = renderContextCapsulePrefix(sharedCapsule);
    const fanoutPrompts = () => [
      applyContextCapsulePrefix(
        `<spawn-meta task-id="6.7:a" />\n<context-brief>Task A facts</context-brief>\nImplement Task A.`,
        sharedCapsule,
      ),
      applyContextCapsulePrefix(
        `<spawn-meta task-id="6.7:b" />\n<context-brief>Task B facts</context-brief>\nImplement Task B.`,
        sharedCapsule,
      ),
      applyContextCapsulePrefix(
        `<spawn-meta task-id="6.7:c" />\n<context-brief>Task C facts</context-brief>\nImplement Task C.`,
        sharedCapsule,
      ),
    ];
    const workerPrompts = fanoutPrompts();
    const repeatedWorkerPrompts = fanoutPrompts();

    expect(repeatedWorkerPrompts).toEqual(workerPrompts);

    const [first, ...rest] = workerPrompts.map((prompt) => splitPrefixAndTail(prompt, expectedPrefix));

    for (const worker of rest) {
      expect(worker.prefix).toBe(first.prefix);
    }
    expect(new Set(workerPrompts.map((prompt) => prompt.slice(0, expectedPrefix.length))).size).toBe(1);

    expect(first.prefix).toBe(expectedPrefix);
    expect(first.prefix).toContain("<context-capsule ");
    expect(first.prefix).toContain("Shared capsule body for all fan-out workers.");
    expect(first.prefix).not.toContain("<spawn-meta");
    expect(first.prefix).not.toContain("<context-brief>");
    expect(first.prefix).not.toContain("Implement Task");

    expect(workerPrompts.map((prompt) => splitPrefixAndTail(prompt, expectedPrefix).tail)).toEqual([
      `<spawn-meta task-id="6.7:a" />\n<context-brief>Task A facts</context-brief>\nImplement Task A.`,
      `<spawn-meta task-id="6.7:b" />\n<context-brief>Task B facts</context-brief>\nImplement Task B.`,
      `<spawn-meta task-id="6.7:c" />\n<context-brief>Task C facts</context-brief>\nImplement Task C.`,
    ]);
  });
});
