---
date: 2026-05-14
topic: "Question Notify-Only Bridge"
contract: none
---

# Question Notify-Only Bridge Implementation Plan

**Goal:** Reduce `/root/.config/opencode/plugins/askquestion_bridge.js` to notify-only behavior, load it from the active OpenCode plugin config, restore OpenCode built-in `question` notifications without injecting QQ replies, and lock the change in via tests in the micode repo. Runtime activation (OpenCode reload/restart) is explicitly a user action, not an executor action.

**Architecture:** The bridge stays a side-effect-only observer of OpenCode `question.*` events: on `question.asked` it emits a single sanitized QQ notification through the existing autoinfo MCP transport; it never calls `question.reply`, `question.reject`, `remote_ask`, never opens a remote answer session, and never consumes QQ replies as answers. Octto continues to handle complex/bulky question flows on its own path and is not routed through this bridge. The notify-only bridge file is loaded by the active OpenCode runtime via `/root/.config/opencode/opencode.json`'s `"plugin": [...]` array; making the change effective requires a user-approved OpenCode reload/restart, which is out of scope for executor and called out as a manual smoke-check step.

**Design:** `thoughts/shared/designs/2026-05-14-question-notify-only-bridge-design.md`

**Contract:** none (single-domain "general" plan; no frontend/backend split; the bridge talks to OpenCode via SDK and to autoinfo via MCP, both pre-existing surfaces — no new wire contract is introduced)

**Note on lifecycle:** GitHub issue #71 was not retrievable from the remote (`lifecycle_resume` returned `issue_not_found`). The plan is written under the local worktree `issue/71-restore-opencode-built-in-question-notifications`; `lifecycle_commit` is intentionally skipped. The executor must commit the plan with a plain `git commit` only after confirming ownership pre-flight passes for the fork.

**Note on file locations:** the bridge plugin and active OpenCode config live OUTSIDE this git worktree (`/root/.config/opencode/...`). Their tasks are still tracked here for traceability, but git does not version them and they survive worktree cleanup. Tests that lock behavior live inside this repo under `tests/plugins/bridge/`.

---

## Dependency Graph

```
Batch 1 (parallel): 1.1, 1.2, 1.3 [foundation — pure data shapes + helper trim — no deps]
Batch 2 (parallel): 2.1, 2.2 [bridge rewrite + tests — depends on Batch 1]
Batch 3 (parallel): 3.1, 3.2 [activation + smoke checklist — depends on Batch 2]
```

---

## Batch 1: Foundation (parallel — 3 implementers)

All tasks in this batch have NO dependencies and run simultaneously.
Tasks: 1.1, 1.2, 1.3

### Task 1.1: Notify-only helper module (pure)
**File:** `/root/.config/opencode/askquestion_bridge/notify-helpers.js`
**Test:** `tests/plugins/bridge/notify-helpers.test.ts`
**Depends:** none
**Domain:** general
**Atlas-impact:** none

Senior decision: the existing `helpers.js` in `/root/.config/opencode/askquestion_bridge/` is heavily oriented around the old remote-resolve state machine (`markForwarded`, `tryStartRemoteResolve`, `markRemoteResolved`, `buildQuestionReplyParameters`, etc.). Rather than mutate that file (which keeps the unused reply state machine exported), introduce a sibling `notify-helpers.js` that exports ONLY the pure helpers the notify-only bridge needs. The old `helpers.js` stays on disk untouched for now (Task 2.1 stops importing it); we are not deleting it as part of this scope so any operator who reverts only the bridge file still has it.

Helpers to implement (all pure, no I/O):

- `inferProjectName({ directory })` — same semantics as the current `inferProjectName`: last non-empty segment of `directory`, fallback `"OpenCode"`.
- `isQuestionAskedEvent(event)` — type guard. Returns `true` iff `event` is an object, `event.type === "question.asked"`, and `event.properties` is an object with `typeof properties.id === "string"`, `typeof properties.sessionID === "string"`, and `Array.isArray(properties.questions)`.
- `buildNotificationMessage({ projectName, request })` — generic, redaction-safe notification body. Shape: `` `[${projectName}] OpenCode 有一个 question 等待回答（${count} 题），请回到 OpenCode 处理。` `` where `count = request.questions.length`. Must NEVER inline `question.question`, `question.header`, options, or any free-text — design open-question default is "generic or truncated", and we go fully generic to eliminate prompt-leakage risk.
- `shouldNotifyOnce({ seen, requestID })` — in-memory dedupe helper. Given a `Set<string>` and a `requestID`, returns `{ notify: boolean, seen: Set<string> }`. If `requestID` is already in `seen`, returns `{ notify: false, seen }`. Otherwise returns `{ notify: true, seen: new Set([...seen, requestID]) }`. Pure: never mutates the input `Set`.

```javascript
// notify-helpers.test.ts (Bun test) — locked behaviour
import { describe, expect, it } from "bun:test";
import {
  buildNotificationMessage,
  inferProjectName,
  isQuestionAskedEvent,
  shouldNotifyOnce,
} from "/root/.config/opencode/askquestion_bridge/notify-helpers.js";

describe("notify-only bridge helpers", () => {
  describe("inferProjectName", () => {
    it("uses last non-empty path segment", () => {
      expect(inferProjectName({ directory: "/root/CODE/micode" })).toBe("micode");
      expect(inferProjectName({ directory: "/root/CODE/micode/" })).toBe("micode");
    });
    it("falls back to OpenCode for empty / missing directory", () => {
      expect(inferProjectName({ directory: "" })).toBe("OpenCode");
      expect(inferProjectName({ directory: undefined })).toBe("OpenCode");
      expect(inferProjectName({ directory: "/" })).toBe("OpenCode");
    });
  });

  describe("isQuestionAskedEvent", () => {
    it("accepts a well-formed question.asked event", () => {
      const event = {
        type: "question.asked",
        properties: { id: "req-1", sessionID: "sess-1", questions: [] },
      };
      expect(isQuestionAskedEvent(event)).toBe(true);
    });
    it("rejects wrong type", () => {
      expect(
        isQuestionAskedEvent({
          type: "question.replied",
          properties: { id: "req-1", sessionID: "sess-1", questions: [] },
        }),
      ).toBe(false);
    });
    it("rejects missing or wrong-shaped properties", () => {
      expect(isQuestionAskedEvent({ type: "question.asked" })).toBe(false);
      expect(
        isQuestionAskedEvent({
          type: "question.asked",
          properties: { id: 1, sessionID: "s", questions: [] },
        }),
      ).toBe(false);
      expect(
        isQuestionAskedEvent({
          type: "question.asked",
          properties: { id: "r", sessionID: "s", questions: "nope" },
        }),
      ).toBe(false);
    });
    it("rejects non-object input", () => {
      expect(isQuestionAskedEvent(null)).toBe(false);
      expect(isQuestionAskedEvent(undefined)).toBe(false);
      expect(isQuestionAskedEvent("question.asked")).toBe(false);
    });
  });

  describe("buildNotificationMessage", () => {
    it("produces a generic Chinese notification with project and count", () => {
      const message = buildNotificationMessage({
        projectName: "micode",
        request: { id: "r", sessionID: "s", questions: [{ header: "h1" }, { header: "h2" }] },
      });
      expect(message).toBe(
        "[micode] OpenCode 有一个 question 等待回答（2 题），请回到 OpenCode 处理。",
      );
    });
    it("does NOT leak question text, header, or option labels", () => {
      const sensitive = "SECRET_API_KEY=sk-redacted-XYZ";
      const message = buildNotificationMessage({
        projectName: "micode",
        request: {
          id: "r",
          sessionID: "s",
          questions: [
            {
              header: sensitive,
              question: sensitive,
              options: [{ label: sensitive, description: sensitive }],
            },
          ],
        },
      });
      expect(message).not.toContain(sensitive);
      expect(message).not.toContain("SECRET");
      expect(message).not.toContain("sk-redacted");
    });
    it("handles a zero-question payload defensively", () => {
      const message = buildNotificationMessage({
        projectName: "OpenCode",
        request: { id: "r", sessionID: "s", questions: [] },
      });
      expect(message).toBe(
        "[OpenCode] OpenCode 有一个 question 等待回答（0 题），请回到 OpenCode 处理。",
      );
    });
  });

  describe("shouldNotifyOnce", () => {
    it("allows the first occurrence of a requestID", () => {
      const result = shouldNotifyOnce({ seen: new Set(), requestID: "req-1" });
      expect(result.notify).toBe(true);
      expect(result.seen.has("req-1")).toBe(true);
    });
    it("suppresses subsequent duplicates", () => {
      const first = shouldNotifyOnce({ seen: new Set(), requestID: "req-1" });
      const second = shouldNotifyOnce({ seen: first.seen, requestID: "req-1" });
      expect(second.notify).toBe(false);
      expect(second.seen).toBe(first.seen);
    });
    it("does not mutate the input Set", () => {
      const seen = new Set(["req-0"]);
      const result = shouldNotifyOnce({ seen, requestID: "req-1" });
      expect(seen.has("req-1")).toBe(false);
      expect(result.seen).not.toBe(seen);
      expect(result.seen.has("req-0")).toBe(true);
      expect(result.seen.has("req-1")).toBe(true);
    });
  });
});
```

```javascript
// /root/.config/opencode/askquestion_bridge/notify-helpers.js
// Pure helpers for the notify-only askquestion bridge.
// MUST NOT import OpenCode SDK, autoinfo transport, or any I/O surface.
// All functions are referentially transparent and side-effect-free.

function inferProjectName({ directory }) {
  const parts = String(directory ?? "").split("/").filter(Boolean);
  return parts.at(-1) || "OpenCode";
}

function isQuestionAskedEvent(event) {
  if (!event || typeof event !== "object") return false;
  if (event.type !== "question.asked") return false;
  const properties = event.properties;
  if (!properties || typeof properties !== "object") return false;
  return (
    typeof properties.id === "string" &&
    typeof properties.sessionID === "string" &&
    Array.isArray(properties.questions)
  );
}

function buildNotificationMessage({ projectName, request }) {
  const count = Array.isArray(request?.questions) ? request.questions.length : 0;
  // Generic body only — never inline question text, header, or option labels.
  // Rationale: design "Open Questions" recommends generic/truncated text to
  // reduce leakage risk; we choose fully-generic.
  return `[${projectName}] OpenCode 有一个 question 等待回答（${count} 题），请回到 OpenCode 处理。`;
}

function shouldNotifyOnce({ seen, requestID }) {
  if (seen.has(requestID)) {
    return { notify: false, seen };
  }
  const next = new Set(seen);
  next.add(requestID);
  return { notify: true, seen: next };
}

export const notifyHelpers = {
  inferProjectName,
  isQuestionAskedEvent,
  buildNotificationMessage,
  shouldNotifyOnce,
};

export { inferProjectName, isQuestionAskedEvent, buildNotificationMessage, shouldNotifyOnce };
```

**Verify:** `bun test tests/plugins/bridge/notify-helpers.test.ts`
**Commit:** `feat(bridge): add pure notify-only helper module`

---

### Task 1.2: Static-policy guard test (the "thou shalt not" lock)
**File:** `tests/plugins/bridge/notify-only-policy.test.ts`
**Test:** self
**Depends:** none
**Domain:** general
**Atlas-impact:** none

This is a regression guard that reads the bridge plugin file as raw text and asserts the forbidden surfaces are absent. It runs even when the bridge is not loaded, and protects against accidental re-introduction of the remote-answer state machine on future edits. It is written BEFORE Task 2.1 rewrites the bridge so the test goes red first (TDD) — the bridge currently fails this test, which is the correct starting state.

Senior decision: read the file as text rather than dynamic-import + monkey-patching. We want a structural ban, not a runtime ban: even a single literal `"remote_ask"` or `"question.reply"` substring in the source is a policy violation.

Forbidden substrings (all must be absent in the bridge file):

- `remote_ask` — the only autoinfo MCP tool name in scope is `send_qq_notification`.
- `question.reply` — the OpenCode SDK question-resolution method.
- `question.reject` — same.
- `questionClient.question.reply` — the specific call site to ban regardless of namespace renaming.
- `parseRemoteAskResult` — relic of remote-answer flow.
- `buildRemoteAskPayload` — relic of remote-answer flow.
- `buildQuestionReplyParameters` — relic of remote-answer flow.
- `tryStartRemoteResolve` — relic of remote-answer flow.
- `markRemoteResolved` — relic of remote-answer flow.

Required substrings (the notify path must be present):

- `send_qq_notification` — the one and only autoinfo tool the bridge invokes.
- `question.asked` — the event the bridge subscribes to.

```typescript
// tests/plugins/bridge/notify-only-policy.test.ts
import { readFile } from "node:fs/promises";
import { describe, expect, it } from "bun:test";

const BRIDGE_PATH = "/root/.config/opencode/plugins/askquestion_bridge.js";

const FORBIDDEN_TOKENS = [
  "remote_ask",
  "question.reply",
  "question.reject",
  "questionClient.question.reply",
  "parseRemoteAskResult",
  "buildRemoteAskPayload",
  "buildQuestionReplyParameters",
  "tryStartRemoteResolve",
  "markRemoteResolved",
] as const;

const REQUIRED_TOKENS = ["send_qq_notification", "question.asked"] as const;

describe("askquestion_bridge.js static policy", () => {
  it("source file is readable from the active OpenCode plugins dir", async () => {
    const content = await readFile(BRIDGE_PATH, "utf-8");
    expect(content.length).toBeGreaterThan(0);
  });

  for (const token of FORBIDDEN_TOKENS) {
    it(`does NOT contain forbidden token: ${token}`, async () => {
      const content = await readFile(BRIDGE_PATH, "utf-8");
      expect(content).not.toContain(token);
    });
  }

  for (const token of REQUIRED_TOKENS) {
    it(`DOES contain required token: ${token}`, async () => {
      const content = await readFile(BRIDGE_PATH, "utf-8");
      expect(content).toContain(token);
    });
  }

  it("does not import @opencode-ai/sdk v2 client for question resolution", async () => {
    const content = await readFile(BRIDGE_PATH, "utf-8");
    // Notify-only bridge has no business importing the v2 question client.
    expect(content).not.toContain("@opencode-ai/sdk/v2/client");
    expect(content).not.toContain("createOpencodeClient");
  });
});
```

**Verify:** `bun test tests/plugins/bridge/notify-only-policy.test.ts` (expected to FAIL until Task 2.1 lands; this is the TDD red).
**Commit:** `test(bridge): lock notify-only policy with forbidden-token guard`

---

### Task 1.3: Plugin-loading config-shape guard test
**File:** `tests/plugins/bridge/active-config-loads-bridge.test.ts`
**Test:** self
**Depends:** none
**Domain:** general
**Atlas-impact:** none

This is a static check against the active OpenCode config to confirm the bridge is in the `"plugin"` array. It runs against `/root/.config/opencode/opencode.json` directly. Like 1.2, this fails initially (the current config only loads `/root/.micode`) and goes green after Task 3.1.

Senior decision: validate by JSON parse + array membership, not by string search, so the test does not false-trigger on a commented-out path.

```typescript
// tests/plugins/bridge/active-config-loads-bridge.test.ts
import { readFile } from "node:fs/promises";
import { describe, expect, it } from "bun:test";

const CONFIG_PATH = "/root/.config/opencode/opencode.json";
const BRIDGE_ENTRY = "/root/.config/opencode/plugins/askquestion_bridge.js";

interface OpencodeConfig {
  readonly plugin?: readonly string[];
}

async function loadActiveConfig(): Promise<OpencodeConfig> {
  const raw = await readFile(CONFIG_PATH, "utf-8");
  return JSON.parse(raw) as OpencodeConfig;
}

describe("active OpenCode config plugin loading", () => {
  it("declares a plugin array", async () => {
    const cfg = await loadActiveConfig();
    expect(Array.isArray(cfg.plugin)).toBe(true);
    expect((cfg.plugin ?? []).length).toBeGreaterThan(0);
  });

  it("still loads the micode runtime plugin", async () => {
    const cfg = await loadActiveConfig();
    expect(cfg.plugin).toContain("/root/.micode");
  });

  it("loads the notify-only askquestion bridge", async () => {
    const cfg = await loadActiveConfig();
    expect(cfg.plugin).toContain(BRIDGE_ENTRY);
  });
});
```

**Verify:** `bun test tests/plugins/bridge/active-config-loads-bridge.test.ts` (expected to FAIL until Task 3.1 lands).
**Commit:** `test(bridge): lock notify-only bridge in opencode.json plugin array`

---

## Batch 2: Bridge Rewrite + Lock-In (parallel — 2 implementers)

All tasks in this batch depend on Batch 1 completing.
Tasks: 2.1, 2.2

### Task 2.1: Rewrite bridge to notify-only
**File:** `/root/.config/opencode/plugins/askquestion_bridge.js`
**Test:** `tests/plugins/bridge/notify-only-bridge.test.ts`
**Depends:** 1.1, 1.2
**Domain:** general
**Atlas-impact:** none

Senior decision: complete rewrite of the bridge file, not a surgical edit. The current 377-line file is structured around `runAutoinfoRpc` (a raw stdio JSON-RPC client to autoinfo-mcp), `handleQuestionAsked` (which calls `remote_ask` then `questionClient.question.reply`), and event handlers for `question.replied` / `question.rejected` that drive an internal state machine. None of that survives the new policy; trying to keep the scaffolding around would only invite re-entry of the remote-answer path.

New bridge responsibilities (and ONLY these):

1. Export `default async function AskQuestionBridgePlugin({ directory })` returning a hook object.
2. Subscribe to `event` hook. On `event.type === "question.asked"` and valid properties:
   - Compute `projectName` via `inferProjectName({ directory })`.
   - Run `shouldNotifyOnce` against an in-memory `Set<string>` keyed by `requestID`; skip if duplicate.
   - Build a generic notification via `buildNotificationMessage`.
   - Send via the autoinfo MCP `send_qq_notification` tool, best-effort: any thrown error is caught and logged via `console.error("[askq-bridge] ...")` but NEVER rethrown.
3. Ignore all other `question.*` event types completely. No state record, no SDK calls, no remote answering.
4. Use the same `runAutoinfoRpc` / `callAutoinfoTool` plumbing for `send_qq_notification` ONLY. Keep this code in-file (the existing helper is fine to copy in trimmed form). Do NOT call any tool besides `send_qq_notification`.
5. NO imports from `@opencode-ai/sdk/v2/client`. NO imports from `./askquestion_bridge/helpers.js` (the old state-machine helpers).
6. Import the pure helpers from `./askquestion_bridge/notify-helpers.js` (sibling of the file, Task 1.1).

Code skeleton:

```javascript
// /root/.config/opencode/plugins/askquestion_bridge.js
// Notify-only askquestion bridge.
// Observes OpenCode built-in question events and emits a sanitized QQ
// notification via autoinfo MCP. Does NOT answer, reject, or resolve
// questions. Does NOT consume QQ replies as answers.
// Failure of the notification transport must not affect the OpenCode
// question lifecycle.

import { spawn } from "node:child_process";
import {
  buildNotificationMessage,
  inferProjectName,
  isQuestionAskedEvent,
  shouldNotifyOnce,
} from "../askquestion_bridge/notify-helpers.js";

const AUTOINFO_SERVER = {
  command: "node",
  args: ["/root/.copilot/mcp-servers/autoinfo-mcp/index.js"],
  env: {
    NAPCAT_HOST: process.env.NAPCAT_HOST || "117.72.222.56",
    NAPCAT_PORT: process.env.NAPCAT_PORT || "3001",
    NAPCAT_TOKEN: process.env.NAPCAT_TOKEN || "luo88520",
    DEFAULT_QQ: process.env.DEFAULT_QQ || "445714414",
    AUTOINFO_WS_PORT: process.env.AUTOINFO_WS_PORT || "0",
  },
};
const MCP_PROTOCOL_VERSION = "2025-11-25";
const NOTIFY_TIMEOUT_MSEC = 15_000;

function encodeRpc(message) {
  return `${JSON.stringify(message)}\n`;
}

function decodeRpcLines(buffer) {
  const messages = [];
  let rest = buffer;
  while (true) {
    const idx = rest.indexOf("\n");
    if (idx === -1) break;
    const line = rest.slice(0, idx).replace(/\r$/, "");
    rest = rest.slice(idx + 1);
    if (!line) continue;
    try {
      messages.push(JSON.parse(line));
    } catch {
      // ignore malformed lines; transport is best-effort
    }
  }
  return { messages, rest };
}

async function callSendQqNotification(args) {
  return new Promise((resolve, reject) => {
    const child = spawn(AUTOINFO_SERVER.command, AUTOINFO_SERVER.args, {
      env: { ...process.env, ...AUTOINFO_SERVER.env },
      stdio: ["pipe", "pipe", "pipe"],
    });
    let buffer = "";
    let nextId = 1;
    const pending = new Map();
    let settled = false;

    const cleanup = () => {
      try { child.stdin.end(); } catch {}
      try { child.kill("SIGTERM"); } catch {}
    };

    const settle = (fn, value) => {
      if (settled) return;
      settled = true;
      cleanup();
      fn(value);
    };

    const timer = setTimeout(() => {
      settle(reject, new Error("send_qq_notification timed out"));
    }, NOTIFY_TIMEOUT_MSEC);

    child.on("error", (err) => {
      clearTimeout(timer);
      settle(reject, err);
    });
    child.on("close", () => {
      clearTimeout(timer);
      if (!settled) settle(reject, new Error("autoinfo-mcp closed before reply"));
    });

    child.stdout.on("data", (chunk) => {
      buffer += chunk.toString("utf8");
      const decoded = decodeRpcLines(buffer);
      buffer = decoded.rest;
      for (const message of decoded.messages) {
        if (message.id === undefined) continue;
        const entry = pending.get(message.id);
        if (!entry) continue;
        pending.delete(message.id);
        entry.resolve(message);
      }
    });

    const request = (method, params) => {
      const id = nextId++;
      child.stdin.write(encodeRpc({ jsonrpc: "2.0", id, method, params }));
      return new Promise((res, rej) => {
        pending.set(id, { resolve: res, reject: rej });
      });
    };

    const notify = (method, params) => {
      child.stdin.write(encodeRpc({ jsonrpc: "2.0", method, params }));
    };

    (async () => {
      try {
        await request("initialize", {
          protocolVersion: MCP_PROTOCOL_VERSION,
          capabilities: {},
          clientInfo: { name: "askquestion-bridge-notify", version: "2.0.0" },
        });
        notify("notifications/initialized", {});
        const response = await request("tools/call", {
          name: "send_qq_notification",
          arguments: args,
        });
        if (response.error) {
          throw new Error(response.error.message ?? "send_qq_notification rpc error");
        }
        settle(resolve, response.result ?? {});
      } catch (err) {
        clearTimeout(timer);
        settle(reject, err);
      }
    })();
  });
}

export async function createNotifyOnlyBridgeHooks({
  directory,
  sendNotification = callSendQqNotification,
  logger = console,
  seen = new Set(),
}) {
  const projectName = inferProjectName({ directory });
  let seenSet = seen;

  return {
    event: async ({ event }) => {
      if (!isQuestionAskedEvent(event)) {
        // Notify-only bridge ignores question.replied / question.rejected /
        // anything else. OpenCode owns the question lifecycle.
        return;
      }
      const request = event.properties;
      const tag = `[askq-bridge][${request.id.slice(0, 8)}]`;

      const dedupe = shouldNotifyOnce({ seen: seenSet, requestID: request.id });
      seenSet = dedupe.seen;
      if (!dedupe.notify) {
        logger.error(`${tag} duplicate question.asked, notification suppressed`);
        return;
      }

      const message = buildNotificationMessage({ projectName, request });
      try {
        await sendNotification({ message });
        logger.error(`${tag} notify-only QQ sent (questions=${request.questions.length})`);
      } catch (err) {
        // Best-effort; never throw into the OpenCode question lifecycle.
        logger.error(`${tag} send_qq_notification failed: ${err?.message ?? err}`);
      }
    },
  };
}

export default async function AskQuestionBridgePlugin({ directory }) {
  return createNotifyOnlyBridgeHooks({ directory });
}
```

```typescript
// tests/plugins/bridge/notify-only-bridge.test.ts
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
      sendNotification: async (args) => { calls.push(args); return {}; },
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
      sendNotification: async (args) => { calls.push(args); return {}; },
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
      sendNotification: async (args) => { calls.push(args); return {}; },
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
      sendNotification: async (args) => { calls.push(args); return {}; },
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
      sendNotification: async () => { throw new Error("transport down"); },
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
      sendNotification: async (args) => { calls.push(args); return {}; },
      logger: { error: () => {} },
    });
    await hooks.event({ event: { type: "question.asked", properties: { id: 42 } } });
    await hooks.event({ event: { type: "question.asked" } });
    await hooks.event({ event: null });
    expect(calls).toEqual([]);
  });
});
```

**Verify:** `bun test tests/plugins/bridge/notify-only-bridge.test.ts tests/plugins/bridge/notify-only-policy.test.ts`
**Commit:** `feat(bridge): rewrite askquestion_bridge.js to notify-only`

---

### Task 2.2: Tests barrel + path documentation in worktree
**File:** `tests/plugins/bridge/README.md`
**Test:** none
**Depends:** none (parallel-safe with 2.1; documents the test directory established by 1.2 / 1.3 / 2.1)
**Domain:** general
**Atlas-impact:** none

Senior decision: the bridge file lives outside the git repo, but the tests live inside. Future maintainers will see `tests/plugins/bridge/*.test.ts` referencing `/root/.config/opencode/...` and wonder why those tests skip on other hosts. A short README pins down the contract.

```markdown
# Bridge plugin tests

These tests lock the behavior of the active OpenCode plugin at
`/root/.config/opencode/plugins/askquestion_bridge.js` and its
helper at `/root/.config/opencode/askquestion_bridge/notify-helpers.js`.

## Why absolute paths?

The bridge is a host-local OpenCode plugin, not part of this repo's
build output. It is loaded by the OpenCode runtime via the
`"plugin": [...]` array in `/root/.config/opencode/opencode.json`.
The tests here exist so the policy ("notify-only, never reply,
never reject, never remote_ask") is enforced under source control
even though the file itself is operator-local.

## What each test enforces

- `notify-helpers.test.ts` — pure-helper unit tests
  (`inferProjectName`, `isQuestionAskedEvent`,
  `buildNotificationMessage`, `shouldNotifyOnce`).
- `notify-only-policy.test.ts` — static substring scan against the
  bridge file: forbidden tokens (`remote_ask`, `question.reply`,
  `question.reject`, …) and required tokens
  (`send_qq_notification`, `question.asked`).
- `notify-only-bridge.test.ts` — runtime contract tests that import
  the bridge module and exercise its event hook with a fake
  `sendNotification` spy.
- `active-config-loads-bridge.test.ts` — JSON-parse check that the
  active `opencode.json` loads the bridge plugin.

## Host coupling

These tests assume the standard micode host layout. On a different
host (no `/root/.config/opencode/...`), the test suite will fail to
read those files — that is the intended signal, not noise. We do not
skip on missing-file; the bridge is part of the active OpenCode
deploy on this host.

## What this directory does NOT cover

- The runtime smoke check (a real OpenCode `question` prompt) is a
  manual step, gated on a user-approved reload/restart. See the
  plan's Batch 3 task `smoke-checklist.md`.
- The autoinfo MCP transport itself; only that the bridge calls it
  by name (`send_qq_notification`) with a sanitized message.
- Octto flows; Octto is not routed through this bridge and has its
  own test surface under `tests/octto/`.
```

**Verify:** none (documentation only)
**Commit:** `docs(bridge): document tests/plugins/bridge layout and host coupling`

---

## Batch 3: Activation + Smoke (parallel — 2 implementers)

All tasks in this batch depend on Batch 2 completing.
Tasks: 3.1, 3.2

### Task 3.1: Load the bridge in active OpenCode config
**File:** `/root/.config/opencode/opencode.json`
**Test:** `tests/plugins/bridge/active-config-loads-bridge.test.ts` (from Task 1.3, which goes green here)
**Depends:** 2.1, 1.3
**Domain:** general
**Atlas-impact:** none

Senior decision: edit the live `opencode.json` to add the bridge path to the `"plugin"` array. The file is JSON (not JSONC) per its `$schema` — no comments are allowed. Make the minimal-possible diff: insert the bridge path as the SECOND entry, preserving `/root/.micode` as the first so micode runtime ordering is unchanged.

Exact edit:

- Before:
  ```json
  "plugin": [
    "/root/.micode"
  ],
  ```
- After:
  ```json
  "plugin": [
    "/root/.micode",
    "/root/.config/opencode/plugins/askquestion_bridge.js"
  ],
  ```

No other field in `opencode.json` is touched.

Why this is safe to ship before the user reloads:

- The change is a file edit only. The currently running OpenCode process still uses the prior in-memory plugin list until reload/restart.
- The bridge file already passed Task 2.1's static + runtime tests by the time this task runs, so once the operator does reload, the new plugin will not blow up the runtime.
- If the user never reloads, behavior is unchanged: no notification is emitted, but built-in `question` UI still works inside OpenCode. This is the design's stated "bridge not loaded" branch and is acceptable.

Explicit non-action: the executor MUST NOT restart, reload, or send any signal to the running OpenCode service (no `systemctl restart opencode-web.service`, no `/usr/local/bin/restart-opencode-detached`, no `pkill`, no `opencode reload`). The runtime-core memory rule forbids it without user approval, and the design explicitly forbids it as well. Task 3.2 documents the manual smoke flow the user will run.

**Verify:** `bun test tests/plugins/bridge/active-config-loads-bridge.test.ts`
**Commit:** `chore(opencode): load notify-only askquestion bridge plugin`

---

### Task 3.2: Smoke checklist (manual, user-driven)
**File:** `thoughts/shared/plans/2026-05-14-question-notify-only-bridge-smoke-checklist.md`
**Test:** none
**Depends:** 3.1
**Domain:** general
**Atlas-impact:** none

Senior decision: the smoke check is genuinely manual because it requires (a) a user-approved OpenCode reload/restart and (b) a real built-in `question` to be raised, neither of which the executor performs. Capture the steps in a sibling plan file inside the worktree so the user has a copy-paste checklist after the bridge edits land. The file is purely documentation — no code, no test asset.

```markdown
# Question Notify-Only Bridge: Manual Smoke Checklist

This checklist is run by the USER after the implementation tasks land.
The executor does NOT perform any of these steps — every one of them
either modifies the running OpenCode process or relies on observing a
real interactive prompt.

## Pre-conditions

- [ ] Plan tasks 1.x, 2.x, and 3.1 are committed.
- [ ] `bun test tests/plugins/bridge/` passes locally (all four files green).
- [ ] `git status` shows a clean worktree.
- [ ] You are ready to accept a brief OpenCode reload/restart.

## Step 1 — Reload or restart OpenCode (USER ACTION)

Pick whichever matches your deployment. The executor will not run any of these:

- Reload the running plugin set if your OpenCode build supports hot reload.
- Otherwise restart the service via the host-appropriate command (e.g.
  `systemctl restart opencode-web.service`, or the detached restart
  helper, or simply restarting your OpenCode session).

## Step 2 — Confirm the bridge loaded

In OpenCode logs (or wherever `console.error` from plugins lands on
your deployment), confirm at least one of these lines after a question
is raised:

```
[askq-bridge][<shortid>] notify-only QQ sent (questions=N)
```

If you see any of these tokens in the logs, the bridge has reverted to
the old remote-answer flow and you must roll back:

- `remote_ask`
- `question.reply`
- `question.reject`
- `tryStartRemoteResolve`

## Step 3 — Trigger a built-in question

Cause any agent path or OpenCode flow that raises a built-in
`question` prompt (NOT an Octto session — Octto is a separate path).

Expected:

- [ ] OpenCode displays the question in its built-in UI.
- [ ] You receive a QQ notification with body like
      `[<project>] OpenCode 有一个 question 等待回答（N 题），请回到 OpenCode 处理。`
- [ ] The notification body does NOT contain the question text,
      header, or option labels.
- [ ] You answer the question inside OpenCode and the flow continues.
- [ ] No QQ reply was treated as the answer.

## Step 4 — Trigger an Octto session

Run any Octto-driven question flow (4+ batched questions, show_diff,
show_plan, brainstorm — anything that picks Octto via the channel rules
in AGENTS.md).

Expected:

- [ ] Octto opens its browser portal as usual.
- [ ] You do NOT receive a duplicate "OpenCode 有一个 question" QQ
      from the notify-only bridge. (Octto's own notifications still
      apply per existing config.)

## Step 5 — Transport failure resilience (optional)

Temporarily make the autoinfo MCP unreachable (e.g., move
`/root/.copilot/mcp-servers/autoinfo-mcp/index.js` aside, then trigger
a built-in question).

Expected:

- [ ] OpenCode still displays the question normally.
- [ ] No exception bubbles up to the OpenCode runtime from the bridge.
- [ ] You see a single `[askq-bridge][<id>] send_qq_notification failed: ...`
      line in the logs.

Restore the autoinfo MCP path when done.

## Rollback

If anything in Steps 2-4 fails:

1. Revert the `/root/.config/opencode/opencode.json` plugin array
   change so the bridge is no longer loaded.
2. Reload/restart OpenCode again (USER ACTION).
3. File a follow-up issue describing the observed failure mode and
   logs.

The bridge file itself (`/root/.config/opencode/plugins/askquestion_bridge.js`)
can stay on disk after rollback — it is inert if not listed in the
plugin array.
```

**Verify:** none (documentation; correctness validated by user running the checklist).
**Commit:** `docs(bridge): add manual smoke checklist for notify-only bridge`
