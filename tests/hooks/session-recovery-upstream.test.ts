import { afterEach, beforeEach, describe, expect, it } from "bun:test";

import { createSessionRecoveryHook } from "../../src/hooks/session-recovery";

interface PromptCapture {
  readonly path: { readonly id: string };
  readonly body: {
    readonly parts: Array<{ readonly text?: string }>;
    readonly model?: {
      readonly providerID?: string;
      readonly modelID?: string;
    };
    readonly providerID?: string;
    readonly modelID?: string;
    readonly agent?: string;
  };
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
  const initialLength = timers.length;
  for (let i = 0; i < timers.length; i++) {
    const timer = timers[i];
    if (!timer || timer.cleared || timer.runAt > nowMs) continue;
    timer.cleared = true;
    timer.callback();
    await Promise.resolve();
    if (i + 1 >= initialLength) break;
  }
}

function makeCtx(): {
  ctx: any;
  captures: PromptCapture[];
  abortCalls: string[];
  retryCalls: string[];
  toastCalls: Array<{ title: string; variant: string; message?: string }>;
};
function makeCtx(options?: {
  readonly messages?: unknown[];
  readonly retry?: (req: { path: { id: string }; query?: { directory: string } }) => Promise<unknown>;
}): {
  ctx: any;
  captures: PromptCapture[];
  abortCalls: string[];
  retryCalls: string[];
  toastCalls: Array<{ title: string; variant: string; message?: string }>;
} {
  const captures: PromptCapture[] = [];
  const abortCalls: string[] = [];
  const retryCalls: string[] = [];
  const toastCalls: Array<{ title: string; variant: string; message?: string }> = [];
  const messages = options?.messages ?? [
    {
      info: { role: "user", agent: "build" },
      parts: [{ type: "text", text: "do something side-effecting" }],
    },
    {
      info: { role: "assistant", providerID: "anthropic", modelID: "claude-sonnet" },
      parts: [{ type: "text", text: "working" }],
    },
  ];
  const ctx = {
    directory: "/tmp/test",
    client: {
      session: {
        messages: async () => ({
          data: messages,
        }),
        prompt: async (req: PromptCapture) => {
          captures.push(req);
          return {};
        },
        abort: async (req: { path: { id: string } }) => {
          abortCalls.push(req.path.id);
          return {};
        },
        ...(options?.retry
          ? {
              retry: async (req: { path: { id: string }; query?: { directory: string } }) => {
                retryCalls.push(req.path.id);
                return options.retry?.(req);
              },
            }
          : {}),
      },
      tui: {
        showToast: async (req: { body: { title: string; variant: string; message?: string } }) => {
          toastCalls.push({ title: req.body.title, variant: req.body.variant, message: req.body.message });
          return {};
        },
      },
    },
  };
  return { ctx, captures, abortCalls, retryCalls, toastCalls };
}

function upstreamErrorEvent(sessionID: string) {
  return {
    event: {
      type: "session.error",
      properties: {
        sessionID,
        error: "upstream_error: Upstream request failed",
      },
    },
  };
}

describe("session-recovery upstream_error bounded continuation", () => {
  beforeEach(() => {
    installFakeTimers();
  });

  afterEach(() => {
    restoreTimers();
  });

  it("first upstream_error schedules a delayed same-session resume without abort", async () => {
    const { ctx, captures, abortCalls } = makeCtx();
    const hook = createSessionRecoveryHook(ctx);
    await hook.event(upstreamErrorEvent("ses_1"));

    expect(captures).toHaveLength(0);
    expect(abortCalls).toHaveLength(0);

    await advanceTimersByTime(29_000);
    expect(captures).toHaveLength(0);

    await advanceTimersByTime(30_000);
    expect(captures).toHaveLength(1);
    expect(captures[0].path.id).toBe("ses_1");
    expect(captures[0].body.model).toEqual({ providerID: "anthropic", modelID: "claude-sonnet" });
    expect(captures[0].body.providerID).toBeUndefined();
    expect(captures[0].body.modelID).toBeUndefined();
    const txt = captures[0].body.parts[0]?.text ?? "";
    expect(txt.toLowerCase()).toContain("upstream");
    expect(txt.toLowerCase()).toContain("check current state");
    expect(txt.toLowerCase()).toContain("do not repeat");
  });

  it("duplicate upstream_error events in flight are deduplicated", async () => {
    const { ctx, captures } = makeCtx();
    const hook = createSessionRecoveryHook(ctx);
    await hook.event(upstreamErrorEvent("ses_1"));
    await hook.event(upstreamErrorEvent("ses_1"));
    await hook.event(upstreamErrorEvent("ses_1"));

    await advanceTimersByTime(30_000);
    expect(captures).toHaveLength(1);
  });

  it("caps auto-retry at the bounded upstream attempt limit", async () => {
    const { ctx, captures, toastCalls } = makeCtx();
    const hook = createSessionRecoveryHook(ctx);

    for (let i = 0; i < 25; i++) {
      await hook.event(upstreamErrorEvent("ses_1"));
      await advanceTimersByTime(30_000);
    }

    expect(captures).toHaveLength(20);
    for (const capture of captures) {
      expect(capture.body.model).toEqual({ providerID: "anthropic", modelID: "claude-sonnet" });
      expect(capture.body.agent).toBe("build");
      expect(capture.body.providerID).toBeUndefined();
      expect(capture.body.modelID).toBeUndefined();
    }
    expect(toastCalls.some((t) => t.title.toLowerCase().includes("exhaust"))).toBe(true);
  });

  it("session.deleted cancels a pending upstream resume timer", async () => {
    const { ctx, captures } = makeCtx();
    const hook = createSessionRecoveryHook(ctx);

    await hook.event(upstreamErrorEvent("ses_1"));
    await hook.event({
      event: { type: "session.deleted", properties: { info: { id: "ses_1" } } },
    });
    await advanceTimersByTime(30_000);

    expect(captures).toHaveLength(0);
  });

  it("non-recoverable upstream-like error (auth) is NOT auto-retried", async () => {
    const { ctx, captures } = makeCtx();
    const hook = createSessionRecoveryHook(ctx);
    await hook.event({
      event: {
        type: "session.error",
        properties: { sessionID: "ses_1", error: "401 unauthorized" },
      },
    });

    await advanceTimersByTime(60_000);
    expect(captures).toHaveLength(0);
  });

  it("preserves hinted provider, model, and agent in nested body.model for upstream message errors", async () => {
    const { ctx, captures } = makeCtx({
      messages: [
        { info: { role: "user", agent: "resolver-agent" }, parts: [{ type: "text", text: "x" }] },
        { info: { role: "assistant", providerID: "resolver-provider", modelID: "resolver-model" } },
      ],
    });
    const hook = createSessionRecoveryHook(ctx);
    await hook.event({
      event: {
        type: "message.updated",
        properties: {
          info: {
            sessionID: "ses_1",
            error: "upstream_error: Upstream request failed",
            providerID: "anthropic",
            modelID: "claude-sonnet",
            agent: "build",
          },
        },
      },
    });

    await advanceTimersByTime(30_000);
    expect(captures[0].body.model).toEqual({ providerID: "anthropic", modelID: "claude-sonnet" });
    expect(captures[0].body.providerID).toBeUndefined();
    expect(captures[0].body.modelID).toBeUndefined();
    expect(captures[0].body.agent).toBe("build");
  });

  it("resolves provider, model, and agent from session messages for session.error", async () => {
    const { ctx, captures } = makeCtx({
      messages: [
        { info: { role: "user", agent: "executor-direct" }, parts: [{ type: "text", text: "x" }] },
        { info: { role: "assistant", providerID: "openai", modelID: "gpt-5.5" } },
      ],
    });
    const hook = createSessionRecoveryHook(ctx);

    await hook.event(upstreamErrorEvent("ses_1"));
    await advanceTimersByTime(30_000);

    expect(captures).toHaveLength(1);
    expect(captures[0].body.model).toEqual({ providerID: "openai", modelID: "gpt-5.5" });
    expect(captures[0].body.agent).toBe("executor-direct");
    expect(captures[0].body.providerID).toBeUndefined();
    expect(captures[0].body.modelID).toBeUndefined();
  });

  it("fails closed with blocked toast when upstream model cannot be resolved", async () => {
    const { ctx, captures, toastCalls } = makeCtx({
      messages: [{ info: { role: "user", agent: "build" }, parts: [{ type: "text", text: "x" }] }],
    });
    const hook = createSessionRecoveryHook(ctx);

    await hook.event(upstreamErrorEvent("ses_1"));
    await advanceTimersByTime(60_000);

    expect(captures).toHaveLength(0);
    expect(toastCalls.some((t) => `${t.title} ${t.message}`.toLowerCase().includes("model unknown"))).toBe(true);
  });

  it("fails closed when resolver sees partial model info", async () => {
    const { ctx, captures, toastCalls } = makeCtx({
      messages: [
        { info: { role: "user", agent: "build" }, parts: [{ type: "text", text: "x" }] },
        { info: { role: "assistant", providerID: "anthropic" } },
      ],
    });
    const hook = createSessionRecoveryHook(ctx);

    await hook.event(upstreamErrorEvent("ses_1"));
    await advanceTimersByTime(60_000);

    expect(captures).toHaveLength(0);
    expect(toastCalls.some((t) => `${t.title} ${t.message}`.toLowerCase().includes("model unknown"))).toBe(true);
  });

  it("prefers internal retry when available and does not send a continuation prompt", async () => {
    const { ctx, captures, retryCalls } = makeCtx({
      messages: [],
      retry: async () => ({}),
    });
    const hook = createSessionRecoveryHook(ctx);

    await hook.event(upstreamErrorEvent("ses_1"));
    await advanceTimersByTime(60_000);

    expect(retryCalls).toEqual(["ses_1"]);
    expect(captures).toHaveLength(0);
  });

  it("existing protocol error recovery still aborts and resumes without 30s delay", async () => {
    restoreTimers();
    const { ctx, captures, abortCalls } = makeCtx();
    const hook = createSessionRecoveryHook(ctx);
    await hook.event({
      event: {
        type: "message.updated",
        properties: {
          info: {
            sessionID: "ses_1",
            error: "tool_result block(s) missing",
            providerID: "anthropic",
            modelID: "claude-sonnet",
            agent: "build",
          },
        },
      },
    });

    expect(abortCalls).toContain("ses_1");
    expect(captures.length).toBeGreaterThanOrEqual(1);
    expect(captures[0].body.model).toEqual({ providerID: "anthropic", modelID: "claude-sonnet" });
    expect(captures[0].body.providerID).toBeUndefined();
    expect(captures[0].body.modelID).toBeUndefined();
  });

  it("session.deleted clears upstream attempt counters", async () => {
    const { ctx, captures } = makeCtx();
    const hook = createSessionRecoveryHook(ctx);
    for (let i = 0; i < 20; i++) {
      await hook.event(upstreamErrorEvent("ses_1"));
      await advanceTimersByTime(30_000);
    }
    const before = captures.length;

    await hook.event({
      event: { type: "session.deleted", properties: { info: { id: "ses_1" } } },
    });
    await hook.event(upstreamErrorEvent("ses_1"));
    await advanceTimersByTime(30_000);

    expect(captures.length).toBeGreaterThan(before);
  });
});
