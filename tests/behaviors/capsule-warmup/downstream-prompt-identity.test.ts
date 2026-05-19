import { describe, expect, it } from "bun:test";

import { runWarmupBeforeFanoutForTest, type WarmupBeforeFanoutDeps } from "@/tools/spawn-agent/tool";
import type { AgentTask } from "@/tools/spawn-agent-args";

const CAPSULE = {
  path: "thoughts/shared/context-capsules/downstream-prompt-identity.md",
  sha: "sha-downstream-prompt-identity",
  token: "tok-downstream-prompt-identity",
  content: "downstream prompt identity capsule\n".repeat(512),
};

const MODEL = { providerId: "wuxie-openai", modelId: "gpt-5.5" };

type IdentityValues = Pick<AgentTask, "agent" | "prompt" | "description" | "contextCapsule">;

function task(index: number): AgentTask {
  return {
    agent: `codebase-analyzer-${index}`,
    prompt: `<spawn-meta task-id="identity-${index}" />\n<context-brief>Task ${index}</context-brief>\nDo work ${index}.`,
    description: `identity task ${index}`,
    contextCapsule: { ...CAPSULE },
  };
}

function tasks(count: number): AgentTask[] {
  return Array.from({ length: count }, (_, index) => task(index + 1));
}

function deps(overrides: Partial<WarmupBeforeFanoutDeps> = {}): WarmupBeforeFanoutDeps {
  return {
    config: {
      enabled: true,
      fanoutThreshold: 4,
      capsuleBytesThreshold: 6144,
      timeoutMs: 8000,
      failOpen: true,
      recordCachedTokens: true,
    },
    explicitRequest: false,
    resolveTargetModel: () => MODEL,
    resolvePerTaskProviders: (agentTasks) => agentTasks.map(() => MODEL.providerId),
    runRunner: async () => ({ outcome: "ready", latencyMs: 10, cachedTokens: 2048, errorMessage: null }),
    now: () => 0,
    ...overrides,
  };
}

function captureIdentity(agentTasks: readonly AgentTask[]): {
  readonly values: readonly IdentityValues[];
  readonly capsuleRefs: readonly AgentTask["contextCapsule"][];
} {
  return {
    values: agentTasks.map((agentTask) => ({
      agent: agentTask.agent,
      prompt: agentTask.prompt,
      description: agentTask.description,
      contextCapsule: agentTask.contextCapsule === undefined ? undefined : { ...agentTask.contextCapsule },
    })),
    capsuleRefs: agentTasks.map((agentTask) => agentTask.contextCapsule),
  };
}

function expectIdentityUnchanged(agentTasks: readonly AgentTask[], before: ReturnType<typeof captureIdentity>) {
  expect(
    agentTasks.map((agentTask) => ({
      agent: agentTask.agent,
      prompt: agentTask.prompt,
      description: agentTask.description,
      contextCapsule: agentTask.contextCapsule === undefined ? undefined : { ...agentTask.contextCapsule },
    })),
  ).toEqual(before.values);

  agentTasks.forEach((agentTask, index) => {
    expect(agentTask.contextCapsule).toBe(before.capsuleRefs[index]);
  });
}

async function expectWarmupLeavesDownstreamIdentityUnchanged(
  agentTasks: readonly AgentTask[],
  warmupDeps: WarmupBeforeFanoutDeps,
  expected: { readonly outcome: string; readonly skipReason?: string | null },
) {
  const before = captureIdentity(agentTasks);
  const out = await runWarmupBeforeFanoutForTest(agentTasks, warmupDeps);

  expect(out.metrics.outcome).toBe(expected.outcome);
  if (Object.hasOwn(expected, "skipReason")) expect(out.metrics.skipReason).toBe(expected.skipReason ?? null);
  expectIdentityUnchanged(agentTasks, before);
}

describe("capsule warmup behavior — downstream prompt identity", () => {
  it("does not change task prompt, contextCapsule, agent, or description when warmup is disabled", async () => {
    await expectWarmupLeavesDownstreamIdentityUnchanged(
      tasks(4),
      deps({ config: { ...deps().config, enabled: false } }),
      { outcome: "skipped", skipReason: "disabled" },
    );
  });

  it("does not change task prompt, contextCapsule, agent, or description when fanout is below threshold", async () => {
    await expectWarmupLeavesDownstreamIdentityUnchanged(tasks(3), deps(), {
      outcome: "skipped",
      skipReason: "fanout_below_threshold",
    });
  });

  it("does not change task prompt, contextCapsule, agent, or description when the runner errors", async () => {
    await expectWarmupLeavesDownstreamIdentityUnchanged(
      tasks(4),
      deps({
        runRunner: async () => {
          throw new Error("warmup runner failed");
        },
      }),
      { outcome: "error" },
    );
  });

  it("does not change task prompt, contextCapsule, agent, or description when the runner times out", async () => {
    await expectWarmupLeavesDownstreamIdentityUnchanged(
      tasks(4),
      deps({
        runRunner: async () => ({
          outcome: "timeout",
          latencyMs: 8000,
          cachedTokens: "unavailable",
          errorMessage: null,
        }),
      }),
      { outcome: "timeout" },
    );
  });
});
