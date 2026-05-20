import { describe, expect, it } from "bun:test";

import { applyContextCapsulePrefix } from "@/agents/context-capsule/injector";
import { runWarmupBeforeFanoutForTest, type WarmupBeforeFanoutDeps } from "@/tools/spawn-agent/tool";
import type { AgentTask } from "@/tools/spawn-agent-args";

const CAPSULE_CONTENT = "resolved capsule body\n".repeat(512);
const RESOLVED_CAPSULE = {
  path: "thoughts/shared/context-capsules/ref-injection.md",
  sha: "sha-ref-injection",
  token: "tok-ref-injection",
  content: CAPSULE_CONTENT,
};
const REF_ONLY_CAPSULE = { ...RESOLVED_CAPSULE, content: "" };
const MODEL = { providerId: "wuxie-openai", modelId: "gpt-5.5" };

function task(index: number, capsule: AgentTask["contextCapsule"]): AgentTask {
  return {
    agent: `codebase-analyzer-${index}`,
    prompt: `Do work ${index}.`,
    description: `task ${index}`,
    contextCapsule: capsule,
  };
}

function tasks(capsule: AgentTask["contextCapsule"]): readonly AgentTask[] {
  return [1, 2, 3, 4].map((index) => task(index, capsule));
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

describe("spawn-agent capsule warmup — ref injection", () => {
  it("uses resolved capsules for warmup and worker prompt byte identity", async () => {
    const refOnlyTasks = tasks(REF_ONLY_CAPSULE);
    const inlineTasks = tasks(RESOLVED_CAPSULE);
    const captured: string[] = [];

    const out = await runWarmupBeforeFanoutForTest(
      refOnlyTasks,
      deps({
        resolveTaskCapsule: async () => ({ ok: true, contextCapsule: RESOLVED_CAPSULE, source: "ref" }),
        runRunner: async ({ capsule }) => {
          captured.push(applyContextCapsulePrefix("Reply READY only.", capsule));
          return { outcome: "ready", latencyMs: 10, cachedTokens: 2048, errorMessage: null };
        },
      }),
    );

    expect(out.metrics.attempted).toBe(true);
    expect(out.metrics.outcome).toBe("ready");
    expect(captured).toEqual([applyContextCapsulePrefix("Reply READY only.", RESOLVED_CAPSULE)]);

    const refOnlyWorkerBodies = refOnlyTasks.map((agentTask) =>
      applyContextCapsulePrefix(agentTask.prompt, RESOLVED_CAPSULE),
    );
    const inlineWorkerBodies = inlineTasks.map((agentTask) =>
      applyContextCapsulePrefix(agentTask.prompt, agentTask.contextCapsule),
    );

    expect(refOnlyWorkerBodies).toEqual(inlineWorkerBodies);
  });
});
