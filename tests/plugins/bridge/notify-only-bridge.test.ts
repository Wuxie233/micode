// Runtime contract tests for the notify-only bridge.
// Loads the bridge by absolute path and exercises createNotifyOnlyBridgeHooks
// with a fake sendNotification spy.

import { describe, expect, it } from "bun:test";

const BRIDGE_PATH = "/root/.config/opencode/plugins/askquestion_bridge.js";

interface BridgeModule {
  readonly createNotifyOnlyBridgeHooks: (input: {
    directory: string;
    sendNotification?: (args: { message: string }) => Promise<unknown>;
    logger?: { error: (m: string) => void };
    seen?: Set<string>;
  }) => Promise<{
    event: (input: { event: unknown }) => Promise<void>;
  }>;
}

async function loadBridge(): Promise<BridgeModule> {
  return (await import(BRIDGE_PATH)) as unknown as BridgeModule;
}

function makeAsked(id: string, questionsLen = 1): { type: string; properties: unknown } {
  return {
    type: "question.asked",
    properties: {
      id,
      sessionID: "sess-1",
      questions: Array.from({ length: questionsLen }, (_, i) => ({ header: `q${i}` })),
    },
  };
}

describe("notify-only bridge runtime", () => {
  it("sends exactly one notification on question.asked", async () => {
    const { createNotifyOnlyBridgeHooks } = await loadBridge();
    const calls: Array<{ message: string }> = [];
    const hooks = await createNotifyOnlyBridgeHooks({
      directory: "/root/CODE/micode",
      sendNotification: async (args) => {
        calls.push(args);
        return {};
      },
      logger: { error: () => {} },
    });
    await hooks.event({ event: makeAsked("req-1", 2) });
    expect(calls.length).toBe(1);
    expect(calls[0]?.message).toContain("[micode]");
    expect(calls[0]?.message).toContain("2 题");
  });

  it("does NOT send a notification for question.replied", async () => {
    const { createNotifyOnlyBridgeHooks } = await loadBridge();
    const calls: Array<unknown> = [];
    const hooks = await createNotifyOnlyBridgeHooks({
      directory: "/root/CODE/micode",
      sendNotification: async (args) => {
        calls.push(args);
        return {};
      },
      logger: { error: () => {} },
    });
    await hooks.event({
      event: { type: "question.replied", properties: { requestID: "req-1", answers: [] } },
    });
    expect(calls).toEqual([]);
  });

  it("does NOT send a notification for question.rejected", async () => {
    const { createNotifyOnlyBridgeHooks } = await loadBridge();
    const calls: Array<unknown> = [];
    const hooks = await createNotifyOnlyBridgeHooks({
      directory: "/root/CODE/micode",
      sendNotification: async (args) => {
        calls.push(args);
        return {};
      },
      logger: { error: () => {} },
    });
    await hooks.event({
      event: { type: "question.rejected", properties: { requestID: "req-1" } },
    });
    expect(calls).toEqual([]);
  });

  it("suppresses duplicate question.asked by requestID", async () => {
    const { createNotifyOnlyBridgeHooks } = await loadBridge();
    const calls: Array<unknown> = [];
    const hooks = await createNotifyOnlyBridgeHooks({
      directory: "/root/CODE/micode",
      sendNotification: async (args) => {
        calls.push(args);
        return {};
      },
      logger: { error: () => {} },
    });
    await hooks.event({ event: makeAsked("req-dup", 1) });
    await hooks.event({ event: makeAsked("req-dup", 1) });
    expect(calls.length).toBe(1);
  });

  it("does NOT throw when sendNotification rejects", async () => {
    const { createNotifyOnlyBridgeHooks } = await loadBridge();
    const hooks = await createNotifyOnlyBridgeHooks({
      directory: "/root/CODE/micode",
      sendNotification: async () => {
        throw new Error("transport down");
      },
      logger: { error: () => {} },
    });
    // If this rejects, the test fails — best-effort semantics broken.
    await expect(hooks.event({ event: makeAsked("req-2", 1) })).resolves.toBeUndefined();
  });

  it("ignores malformed question.asked properties", async () => {
    const { createNotifyOnlyBridgeHooks } = await loadBridge();
    const calls: Array<unknown> = [];
    const hooks = await createNotifyOnlyBridgeHooks({
      directory: "/root/CODE/micode",
      sendNotification: async (args) => {
        calls.push(args);
        return {};
      },
      logger: { error: () => {} },
    });
    await hooks.event({ event: { type: "question.asked", properties: { id: 42 } } });
    await hooks.event({ event: { type: "question.asked" } });
    await hooks.event({ event: null });
    expect(calls).toEqual([]);
  });
});
