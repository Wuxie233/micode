import { afterEach, beforeEach, describe, expect, test } from "bun:test";

import { createSessionRecoveryHook } from "../../src/hooks/session-recovery";
import { WORKFLOW_CONTINUATION_RETRY_POLICY } from "../../src/workflow-retry/policy";

interface PromptCall {
  readonly id: string;
  readonly text: string;
  readonly body: Record<string, unknown>;
}

interface ToastCall {
  readonly title: string;
  readonly variant: string;
}

interface TimerEntry {
  readonly id: number;
  readonly runAt: number;
  readonly delay: number;
  readonly callback: () => void;
  cleared: boolean;
}

const realSetTimeout = globalThis.setTimeout;
const realClearTimeout = globalThis.clearTimeout;
let timers: TimerEntry[] = [];
let nextTimerId = 1;
let nowMs = 0;

function installFakeTimers(): void {
  timers = [];
  nextTimerId = 1;
  nowMs = 0;
  globalThis.setTimeout = ((callback: () => void, delay?: number) => {
    const id = nextTimerId++;
    const normalizedDelay = delay ?? 0;
    timers.push({ id, runAt: nowMs + normalizedDelay, delay: normalizedDelay, callback, cleared: false });
    return id;
  }) as typeof setTimeout;
  globalThis.clearTimeout = ((timer?: ReturnType<typeof setTimeout>) => {
    const id = Number(timer);
    const found = timers.find((t) => t.id === id);
    if (found) found.cleared = true;
  }) as typeof clearTimeout;
}

function restoreTimers(): void {
  globalThis.setTimeout = realSetTimeout;
  globalThis.clearTimeout = realClearTimeout;
  timers = [];
}

async function advanceTimersByTime(ms: number): Promise<void> {
  nowMs += ms;
  const dueTimers = timers.filter((timer) => !timer.cleared && timer.runAt <= nowMs);
  for (const timer of dueTimers) {
    timer.cleared = true;
    timer.callback();
    await Promise.resolve();
  }
}

function makeMessageHistory(opts?: { lastUserMessage?: string; includeAssistantModel?: boolean }) {
  const userMessage = {
    info: { role: "user", agent: "build" },
    parts: [{ type: "text", text: opts?.lastUserMessage ?? "ordinary work" }],
  };

  if (opts?.includeAssistantModel === false) return [userMessage];

  return [
    userMessage,
    {
      info: { role: "assistant", providerID: "openai", modelID: "gpt-5.5" },
      parts: [{ type: "text", text: "partial assistant work" }],
    },
  ];
}

function makeCtx(opts?: { lastUserMessage?: string; includeAssistantModel?: boolean; includeInternalRetry?: boolean }): {
  ctx: any;
  promptCalls: PromptCall[];
  abortCalls: string[];
  toastCalls: ToastCall[];
  retryCalls: string[];
} {
  const promptCalls: PromptCall[] = [];
  const abortCalls: string[] = [];
  const toastCalls: ToastCall[] = [];
  const retryCalls: string[] = [];
  const session = {
    messages: async () => ({
      data: makeMessageHistory(opts),
    }),
    prompt: async (req: { path: { id: string }; body: { parts: Array<{ text?: string }> } & Record<string, unknown> }) => {
      promptCalls.push({ id: req.path.id, text: req.body.parts[0]?.text ?? "", body: req.body });
      return {};
    },
    abort: async (req: { path: { id: string } }) => {
      abortCalls.push(req.path.id);
      return {};
    },
    ...(opts?.includeInternalRetry
      ? {
          retry: async (req: { path: { id: string } }) => {
            retryCalls.push(req.path.id);
            return {};
          },
        }
      : {}),
  };
  const ctx = {
    directory: "/tmp/test",
    client: {
      session,
      tui: {
        showToast: async (req: { body: { title: string; variant: string } }) => {
          toastCalls.push({ title: req.body.title, variant: req.body.variant });
          return {};
        },
      },
    },
  };
  return { ctx, promptCalls, abortCalls, toastCalls, retryCalls };
}

function upstreamErrorEvent(sessionID: string) {
  return {
    event: {
      type: "session.error",
      properties: { sessionID, error: "upstream_error: Upstream request failed" },
    },
  };
}

describe("session-recovery upstream retry integration", () => {
  beforeEach(() => {
    installFakeTimers();
  });

  afterEach(() => {
    restoreTimers();
  });

  test("Behavior 1+3: user does not see protocol abort; same-session resume prompt occurs", async () => {
    const { ctx, promptCalls, abortCalls } = makeCtx();
    const hook = createSessionRecoveryHook(ctx);

    await hook.event(upstreamErrorEvent("ses_x"));
    await advanceTimersByTime(WORKFLOW_CONTINUATION_RETRY_POLICY.intervalMs);

    expect(abortCalls).toHaveLength(0);
    expect(promptCalls).toEqual([
      expect.objectContaining({
        id: "ses_x",
      }),
    ]);
  });

  test("session.error uses nested same-model prompt body after policy interval", async () => {
    const { ctx, promptCalls } = makeCtx();
    const hook = createSessionRecoveryHook(ctx);

    await hook.event(upstreamErrorEvent("ses_x"));
    await advanceTimersByTime(WORKFLOW_CONTINUATION_RETRY_POLICY.intervalMs);

    expect(promptCalls).toHaveLength(1);
    expect(promptCalls[0]).toEqual(
      expect.objectContaining({
        id: "ses_x",
        body: expect.objectContaining({
          model: { providerID: "openai", modelID: "gpt-5.5" },
          agent: "build",
        }),
      }),
    );
    expect(promptCalls[0]?.body).not.toHaveProperty("providerID");
    expect(promptCalls[0]?.body).not.toHaveProperty("modelID");
  });

  test("session.messages without assistant model blocks instead of prompting", async () => {
    const { ctx, promptCalls, toastCalls } = makeCtx({ includeAssistantModel: false });
    const hook = createSessionRecoveryHook(ctx);

    await hook.event(upstreamErrorEvent("ses_x"));
    await advanceTimersByTime(WORKFLOW_CONTINUATION_RETRY_POLICY.intervalMs);

    expect(promptCalls).toHaveLength(0);
    expect(toastCalls).toContainEqual(
      expect.objectContaining({
        title: "Recovery blocked: model unknown",
        variant: "error",
      }),
    );
  });

  test("internal retry capability is preferred over continuation prompt", async () => {
    const { ctx, promptCalls, retryCalls } = makeCtx({ includeInternalRetry: true });
    const hook = createSessionRecoveryHook(ctx);

    await hook.event(upstreamErrorEvent("ses_x"));
    await advanceTimersByTime(WORKFLOW_CONTINUATION_RETRY_POLICY.intervalMs);

    expect(retryCalls).toEqual(["ses_x"]);
    expect(promptCalls).toHaveLength(0);
  });

  test("Behavior 2: fixed 30s interval is honored before same-session retry", async () => {
    const { ctx, promptCalls } = makeCtx();
    const hook = createSessionRecoveryHook(ctx);

    await hook.event(upstreamErrorEvent("ses_x"));

    const pendingRetryTimer = timers.find(
      (timer) => !timer.cleared && timer.delay === WORKFLOW_CONTINUATION_RETRY_POLICY.intervalMs,
    );
    expect(pendingRetryTimer?.delay).toBe(30_000);
    expect(WORKFLOW_CONTINUATION_RETRY_POLICY.intervalMs).toBe(30_000);

    await advanceTimersByTime(29_999);
    expect(promptCalls).toHaveLength(0);

    await advanceTimersByTime(1);
    expect(promptCalls).toHaveLength(1);
    expect(promptCalls[0]?.id).toBe("ses_x");
  });

  test("Behavior 4: retry budget is exactly 20 attempts, then exhaustion toast appears", async () => {
    const { ctx, promptCalls, toastCalls } = makeCtx();
    const hook = createSessionRecoveryHook(ctx);

    expect(WORKFLOW_CONTINUATION_RETRY_POLICY.maxAttempts).toBe(20);

    for (let i = 0; i < WORKFLOW_CONTINUATION_RETRY_POLICY.maxAttempts + 5; i++) {
      await hook.event(upstreamErrorEvent("ses_x"));
      await advanceTimersByTime(WORKFLOW_CONTINUATION_RETRY_POLICY.intervalMs);
    }

    expect(promptCalls).toHaveLength(20);
    const exhaustionToast = toastCalls.find((toast) => toast.title.toLowerCase().includes("exhaust"));
    expect(exhaustionToast).toBeDefined();
    expect(exhaustionToast?.variant).toBe("error");
  });

  test("Behavior 5: retry prompt warns against repeating completed side effects", async () => {
    const { ctx, promptCalls } = makeCtx({ lastUserMessage: "deploy to production now" });
    const hook = createSessionRecoveryHook(ctx);

    await hook.event(upstreamErrorEvent("ses_x"));
    await advanceTimersByTime(WORKFLOW_CONTINUATION_RETRY_POLICY.intervalMs);

    const text = promptCalls[0]?.text.toLowerCase() ?? "";
    expect(text).toContain("check current state");
    expect(text).toContain("do not repeat");
    expect(text).toContain("already completed");
  });
});
