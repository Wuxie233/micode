---
date: 2026-05-22
topic: "Upstream Recovery Internal Retry First"
issue: 115
scope: workflow-retry
contract: none
---

# Upstream Recovery Internal Retry First Implementation Plan

**Goal:** Make upstream/provider transient recovery prefer OpenCode internal retry; when internal retry is unavailable, fallback continuation MUST preserve the original provider/model/agent (no cross-model fallback). Fix the `session.prompt` body schema bug that currently sends model fields at the wrong nesting level, and harden Octto auto-resume to fail closed when owner model cannot be resolved.

**Architecture:** Keep the existing two-layer retry split. Within `session-recovery.ts` upstream branch, introduce two new small helpers: `internal-retry-capability.ts` (probe OpenCode SDK for a true retry API; today the SDK exposes `RetryPart` + `SessionStatus.retry` but no caller-facing retry method, so the adapter currently reports `unavailable` and we degrade) and `session-model-resolver.ts` (resolves provider/model/agent for `session.error` events that only carry `sessionID`). Fix the `body.model: { providerID, modelID }` schema in both `session-recovery.ts` and `octto/auto-resume/dispatcher.ts`; in dispatcher, abort the prompt entirely when model lookup returns null. Update docs/atlas/AGENTS.md mirrors plus their drift-guard tests to reflect "internal retry first + same-model continuation + fail closed".

**Design:** [thoughts/shared/designs/2026-05-22-upstream-recovery-internal-retry-design.md](../designs/2026-05-22-upstream-recovery-internal-retry-design.md)

**Contract:** none (single-domain: all `general` tasks; no frontend/backend cross-cutting)

---

## 行为承诺映射

design.md `## 承诺清单 / Commitments` + `## Behavior` 段共列出 6 条可核对承诺与 5 条用户可见行为：

- 承诺 1（upstream recovery 不再把 gpt-5.5 会话悄悄交给 Claude 或其它默认模型续跑）→ 由 Batch 2 Task 2.1（fix session-recovery body schema + model resolver）+ Batch 2 Task 2.2（dispatcher fail-closed）共同实现；由 Batch 4 Task 4.1 / 4.2（更新 session-recovery 与 dispatcher 测试）验证。
- 承诺 2（能用内部重试就不在聊天里追加恢复 prompt）→ 由 Batch 1 Task 1.2（internal-retry-capability adapter）+ Batch 2 Task 2.1（session-recovery 在 capability available 时短路 continuation 路径）实现；由 Batch 4 Task 4.1 验证。
- 承诺 3（只能 continuation 时必须带原模型身份；缺失即停止）→ 由 Batch 1 Task 1.1（session-model-resolver）+ Batch 2 Task 2.1（fail-closed when resolver returns null）实现；由 Batch 4 Task 4.1 验证。
- 承诺 4（恢复前避免重复已完成副作用）→ 保留现有 UPSTREAM_RECOVERY_PROMPT "do not repeat" 文案，Batch 2 Task 2.1 中明确保留；由 Batch 4 Task 4.1 现有测试断言验证。
- 行为 1 / 2 / 3（用户可见的"内部恢复优先 / 同模型 fallback / 模型缺失停止"）→ 同上覆盖。
- 行为 4（lifecycle 不受影响）→ 由 Batch 3 Task 3.4（lifecycle workflow-retry exclusion regression）验证；本计划不修改 `src/lifecycle/**`。
- 行为 5（更新 docs / Atlas / AGENTS mirror）→ 由 Batch 3 Task 3.1 / 3.2 / 3.3 实现；drift-guard 测试在同 task 内更新。

**未对应任何 task 的行为**：无。所有 commitments + behaviors 都被 task 覆盖或显式映射到验证侧。

---

## Goal Contract 映射

design.md `## Goal Contract` 段列出 6 条 acceptance items：

- **AC1**（实现先探测或调用可用的 OpenCode internal retry / regenerate 能力；若 SDK 不支持，代码和测试明确记录 fallback 到 continuation 的原因）→ 由 Batch 1 Task 1.2 实现 `internal-retry-capability.ts` 探测；由 Batch 2 Task 2.1 在 session-recovery 中接入；evidence: `Test: tests/workflow-retry/internal-retry-capability.test.ts` + `Test: tests/hooks/session-recovery-upstream.test.ts (internal-retry-available 与 internal-retry-unavailable 两分支)` + `File diff: src/workflow-retry/internal-retry-capability.ts (added probe + capability report)` + `Reviewer signoff: Batch 2 Task 2.1`.
- **AC2**（`session-recovery` 的 continuation fallback 必须携带原 provider / model / agent，且模型字段使用 OpenCode prompt API 的正确 contract）→ 由 Batch 2 Task 2.1 修复 `body.model: { providerID, modelID }` 嵌套结构；evidence: `Test: tests/hooks/session-recovery-upstream.test.ts (preserves model nested + agent)` + `File diff: src/hooks/session-recovery.ts (replaced top-level providerID/modelID with body.model nested object)` + `Reviewer signoff: Batch 2 Task 2.1`.
- **AC3**（`session.error` 缺少模型信息时，系统会从 session messages 或等价可靠来源解析最近失败请求的原模型；解析失败则停止自动 continuation）→ 由 Batch 1 Task 1.1 实现 resolver；由 Batch 2 Task 2.1 在 `handleSessionError` upstream 分支中调用；evidence: `Test: tests/workflow-retry/session-model-resolver.test.ts` + `Test: tests/hooks/session-recovery-upstream.test.ts (session.error path resolves model and aborts when null)` + `File diff: src/workflow-retry/session-model-resolver.ts` + `Reviewer signoff: Batch 2 Task 2.1`.
- **AC4**（Octto auto-resume 的 upstream retry 不再在 model lookup 为 null 时继续 prompt 默认模型；必须同模型恢复或 fail closed）→ 由 Batch 2 Task 2.2 修改 `dispatcher.ts` `dispatchBatch` 在 `resolveModel` 返回 null 时直接 abort + warn，不调用 `client.session.prompt`；evidence: `Test: tests/octto/auto-resume/dispatcher-upstream-retry.test.ts (fail-closed when model null)` + `File diff: src/octto/auto-resume/dispatcher.ts` + `Reviewer signoff: Batch 2 Task 2.2`.
- **AC5**（生命周期相关代码仍不导入 workflow retry 模块，git/GitHub 恢复路径不被本次改动影响）→ 由 Batch 3 Task 3.4 验证现有 `tests/lifecycle/workflow-retry-exclusion.test.ts` 仍通过；evidence: `Test: tests/lifecycle/workflow-retry-exclusion.test.ts (unchanged, still green)` + `Reviewer signoff: Batch 3 Task 3.4`.
- **AC6**（文档、Atlas 行为说明、测试契约从"bounded continuation retry"更新为"internal retry first + no cross-model continuation"）→ 由 Batch 3 Task 3.1（AGENTS.md + drift-guard test）+ Task 3.2（atlas/20-behavior + atlas/10-impl + drift-guard test）+ Task 3.3（README + drift-guard test）共同实现；evidence: `File diff: AGENTS.md (renamed section + updated body)` + `File diff: atlas/20-behavior/bounded-upstream-continuation-retry.md (or new node with same path)` + `File diff: atlas/10-impl/workflow-retry.md` + `File diff: README.md` + `Test: tests/agents/agents-md-bounded-upstream-retry.test.ts (updated assertions)` + `Test: tests/atlas/bounded-upstream-retry-nodes.test.ts (updated assertions)` + `Test: tests/docs/readme-bounded-upstream-retry.test.ts (updated assertions)` + `Reviewer signoff: Batch 3 Task 3.1 / 3.2 / 3.3`.

**未对应任何 task / 未标 deferred / out-of-scope 的 AC**：无。全部 6 条 AC 已映射。

> **Completion rule (from design):**
> 所有 AC 都必须有测试、文档或 reviewer signoff 证据；任何跨模型 fallback 未消除或模型缺失仍自动 prompt 的情况，都不能报 complete。

> **Blocker policy (from design):**
> 如果 OpenCode SDK 暴露的 internal retry 能力不存在或不可安全调用，不阻塞整体；转入同模型 continuation fallback。如果无法可靠解析原 provider / model / agent，停止自动恢复并报告 blocked，不允许跨模型恢复。如果实现需要重启 OpenCode 才能验证 live runtime，不自动重启；只报告 source 已改、live runtime 未生效。如果 reviewer 发现 lifecycle retry 被污染、跨模型 fallback 仍存在、或 evidence 缺失，必须 CHANGES REQUESTED。

---

## Review Policy

- **Reviewer mandatory:** ALL tasks in this plan are reviewer mandatory. Rationale: every task touches recovery / model-routing surfaces (session-recovery hook, Octto auto-resume dispatcher, workflow-retry helpers, AGENTS.md mirrors, atlas/20-behavior, docs drift guards) — these are explicitly enumerated as mandatory-reviewer surfaces by the planner contract (agent prompts, lifecycle/runtime/recovery, contracts/Behavior commitments, error handling branches, cross-module contract behavior).
- **Reviewer-skip eligible:** none.
- **Risk observations:**
  - **safety-recovery (from design):** cross-model fallback must not happen → enforce fail-closed in both session-recovery and Octto dispatcher (Tasks 2.1 + 2.2).
  - **entrypoint-boundary (from design):** cover `session.error`, `message.updated`, Octto auto-resume; do not pollute `spawn_agent` or lifecycle (Tasks 2.1 + 2.2 + 3.4).
  - **regression-drift-guard (from design):** old "bounded continuation retry" wording in AGENTS / Atlas / README must be updated WITH their drift-guard tests in the same task to avoid stale assertions blocking PR (Tasks 3.1 + 3.2 + 3.3).
  - **minimal-scope-yagni:** no new global controller, no retry-budget changes, no model cache; helpers are tiny and only consumed by session-recovery (Tasks 1.1 + 1.2).
  - **contract-integration:** Goal Contract mapping + Behavior mapping + Project Memory promote at end (Task 4.3).

---

## Dependency Graph

```
Batch 1 (parallel): 1.1, 1.2 [foundation helpers - no deps]
Batch 2 (parallel): 2.1, 2.2 [adapters consuming helpers - depends on 1.1, 1.2]
Batch 3 (parallel): 3.1, 3.2, 3.3, 3.4 [docs / atlas / drift mirrors - independent of code changes' completion but should land after batch 2 to reflect actual code state]
Batch 4 (parallel): 4.1, 4.2, 4.3 [integration tests + project memory promote - depends on batch 2 + 3]
```

Note on Batch 3 dependency: Batch 3 tasks update docs/atlas/AGENTS.md mirrors that DESCRIBE the new behavior implemented in Batch 2. They depend on Batch 2 semantically (the new behavior must exist for the docs to be true) but the file-level coupling is independent (different files). Marking as "depends: 2.1, 2.2" so executor runs Batch 3 after Batch 2.

---

## Batch 1: Foundation Helpers (parallel - 2 implementers)

All tasks in this batch have NO code dependencies and run simultaneously. These are new small helper modules consumed by Batch 2.
Tasks: 1.1, 1.2

### Task 1.1: session-model-resolver helper

**File:** `src/workflow-retry/session-model-resolver.ts`
**Test:** `tests/workflow-retry/session-model-resolver.test.ts`
**Depends:** none
**Domain:** general
**Atlas-impact:** layer-update (atlas/10-impl/workflow-retry.md mentions resolver in Task 3.2)
**Review policy:** mandatory — touches recovery / model-routing surface; resolver decides whether continuation is allowed, fail-closed correctness is critical.
**Coupling surface:** Reads OpenCode SDK `client.session.messages` (path-only). Output type `ResolvedSessionModel` is consumed exclusively by `src/hooks/session-recovery.ts` Task 2.1. Not exposed via `src/index.ts`; pure workflow-retry internal helper.
**Reused wheels:** Reuses the iteration pattern from `src/octto/auto-resume/model-lookup.ts` (walk messages from newest to oldest, accept first assistant with `providerID` + `modelID`). Reuses OpenCode SDK types `AssistantMessage` / `UserMessage` shape (assistant has flat `providerID/modelID`; user has `model: {providerID, modelID}` + `agent`).
**New wheel justification:** A new module is justified because (a) Octto's `OwnerModelLookup` returns only `ModelReference` and does NOT extract `agent`, but session-recovery needs `agent` to preserve the original agent identity on continuation; (b) Octto's lookup uses the dispatcher-specific `OwnerModelClient` minimal type, whereas session-recovery uses the broader `PluginInput.client` with the `directory` query parameter; (c) extracting a tiny shared resolver here AND reusing it would require widening Octto's lookup signature, breaking dispatcher decoupling. The new helper is a minimal sibling, not a generalization. Total ~50 LOC.

```typescript
// tests/workflow-retry/session-model-resolver.test.ts
import { describe, expect, it } from "bun:test";

import { resolveSessionModel, type SessionMessagesClient } from "../../src/workflow-retry/session-model-resolver";

const SESSION_ID = "ses_1";

function createClient(messages: readonly unknown[]): SessionMessagesClient {
  return {
    session: {
      messages: async () => ({ data: messages }),
    },
  };
}

describe("resolveSessionModel", () => {
  it("returns the most recent assistant providerID + modelID and the most recent user agent", async () => {
    const client = createClient([
      { info: { role: "user", agent: "build", model: { providerID: "openai", modelID: "gpt-old" } } },
      { info: { role: "assistant", providerID: "openai", modelID: "gpt-5-old" } },
      { info: { role: "user", agent: "brainstormer", model: { providerID: "openai", modelID: "gpt-5.5" } } },
      { info: { role: "assistant", providerID: "openai", modelID: "gpt-5.5", error: { name: "APIError" } } },
    ]);

    const result = await resolveSessionModel(client, SESSION_ID, "/tmp/work");

    expect(result).toEqual({ providerID: "openai", modelID: "gpt-5.5", agent: "brainstormer" });
  });

  it("returns null when no assistant message has both providerID and modelID", async () => {
    const client = createClient([
      { info: { role: "user", agent: "brainstormer" } },
      { info: { role: "assistant", providerID: "openai" } },
      { info: { role: "assistant", modelID: "gpt-5" } },
    ]);

    const result = await resolveSessionModel(client, SESSION_ID, "/tmp/work");

    expect(result).toBeNull();
  });

  it("returns null when no message exists", async () => {
    const client = createClient([]);
    const result = await resolveSessionModel(client, SESSION_ID, "/tmp/work");
    expect(result).toBeNull();
  });

  it("returns provider/model with undefined agent when no user message carries agent", async () => {
    const client = createClient([
      { info: { role: "assistant", providerID: "wuxie-claude", modelID: "claude-opus-4-7" } },
    ]);

    const result = await resolveSessionModel(client, SESSION_ID, "/tmp/work");

    expect(result).toEqual({ providerID: "wuxie-claude", modelID: "claude-opus-4-7", agent: undefined });
  });

  it("returns null on client error (swallows network failure, fail closed)", async () => {
    const client: SessionMessagesClient = {
      session: {
        messages: async () => {
          throw new Error("network error");
        },
      },
    };

    const result = await resolveSessionModel(client, SESSION_ID, "/tmp/work");
    expect(result).toBeNull();
  });

  it("returns null when response data is undefined", async () => {
    const client: SessionMessagesClient = {
      session: { messages: async () => ({}) },
    };
    const result = await resolveSessionModel(client, SESSION_ID, "/tmp/work");
    expect(result).toBeNull();
  });

  it("ignores assistant entries with empty-string providerID or modelID", async () => {
    const client = createClient([
      { info: { role: "assistant", providerID: "", modelID: "gpt-5" } },
      { info: { role: "assistant", providerID: "openai", modelID: "" } },
      { info: { role: "assistant", providerID: "openai", modelID: "gpt-5.5" } },
    ]);

    const result = await resolveSessionModel(client, SESSION_ID, "/tmp/work");
    expect(result).toEqual({ providerID: "openai", modelID: "gpt-5.5", agent: undefined });
  });
});
```

```typescript
// src/workflow-retry/session-model-resolver.ts
/**
 * Resolve the original provider/model/agent for a session that emitted an
 * upstream/provider transient error.
 *
 * Used by src/hooks/session-recovery.ts to fail-closed when the recovering
 * session's identity cannot be determined: continuation MUST run on the same
 * model as the failed request. Never cross-model fallback.
 *
 * Strategy:
 *   - Read session messages via the OpenCode SDK.
 *   - Walk newest -> oldest; pick first assistant whose providerID + modelID
 *     are both non-empty strings (assistant message shape: flat fields).
 *   - Walk newest -> oldest; pick first user message with a string `agent`
 *     (user message shape: agent is at top-level alongside model object).
 *   - Return null if no assistant carries provider+model; agent may be
 *     undefined when no user message carries it.
 *   - Swallow client errors (return null). session-recovery treats null as
 *     blocked and shows a toast instead of calling session.prompt.
 *
 * Not exposed via src/index.ts. Pure workflow-retry helper.
 */

export interface ResolvedSessionModel {
  readonly providerID: string;
  readonly modelID: string;
  readonly agent: string | undefined;
}

export interface SessionMessagesClient {
  readonly session: {
    readonly messages: (request: {
      readonly path: { readonly id: string };
      readonly query?: { readonly directory?: string };
    }) => Promise<{ readonly data?: readonly unknown[] }>;
  };
}

function extractAssistantModel(message: unknown): Pick<ResolvedSessionModel, "providerID" | "modelID"> | null {
  if (typeof message !== "object" || message === null) return null;
  const info = (message as Record<string, unknown>).info;
  if (typeof info !== "object" || info === null) return null;
  const record = info as Record<string, unknown>;
  if (record.role !== "assistant") return null;

  const providerID = record.providerID;
  const modelID = record.modelID;
  if (typeof providerID !== "string" || providerID.length === 0) return null;
  if (typeof modelID !== "string" || modelID.length === 0) return null;
  return { providerID, modelID };
}

function extractUserAgent(message: unknown): string | null {
  if (typeof message !== "object" || message === null) return null;
  const info = (message as Record<string, unknown>).info;
  if (typeof info !== "object" || info === null) return null;
  const record = info as Record<string, unknown>;
  if (record.role !== "user") return null;
  const agent = record.agent;
  return typeof agent === "string" && agent.length > 0 ? agent : null;
}

export async function resolveSessionModel(
  client: SessionMessagesClient,
  sessionID: string,
  directory: string | undefined,
): Promise<ResolvedSessionModel | null> {
  let messages: readonly unknown[];
  try {
    const response = await client.session.messages({
      path: { id: sessionID },
      query: directory ? { directory } : undefined,
    });
    messages = response.data ?? [];
  } catch {
    return null;
  }

  let modelRef: Pick<ResolvedSessionModel, "providerID" | "modelID"> | null = null;
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const candidate = extractAssistantModel(messages[i]);
    if (candidate) {
      modelRef = candidate;
      break;
    }
  }
  if (!modelRef) return null;

  let agent: string | undefined = undefined;
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const candidate = extractUserAgent(messages[i]);
    if (candidate) {
      agent = candidate;
      break;
    }
  }

  return { providerID: modelRef.providerID, modelID: modelRef.modelID, agent };
}
```

**Verify:** `bun test tests/workflow-retry/session-model-resolver.test.ts`
**Commit:** `feat(workflow-retry): add session-model-resolver for same-model recovery`

### Task 1.2: internal-retry-capability adapter

**File:** `src/workflow-retry/internal-retry-capability.ts`
**Test:** `tests/workflow-retry/internal-retry-capability.test.ts`
**Depends:** none
**Domain:** general
**Atlas-impact:** layer-update (atlas/10-impl/workflow-retry.md will reference this adapter in Task 3.2)
**Review policy:** mandatory — establishes the "internal retry first" contract; incorrect capability detection would silently bypass the design's primary path.
**Coupling surface:** Inspects OpenCode SDK client shape (`client.session.*`) to detect a true caller-facing retry method. Output `InternalRetryCapability` is consumed exclusively by `src/hooks/session-recovery.ts` Task 2.1. Pure read-only probe; no side effects in the probe itself.
**Reused wheels:** Reuses existing `PluginInput` client shape and the project's "optional capability detection" pattern (e.g. how lifecycle code probes for optional config fields). No external dependencies.
**New wheel justification:** A new module is justified because (a) the design explicitly requires probing for "true internal retry / regenerate" capability before falling back to continuation (AC1); (b) keeping the probe in its own module makes it trivial to flip when OpenCode SDK exposes such an API in the future; (c) the probe must produce a structured `{ available: boolean; reason: string }` so tests can assert WHICH degradation path is taken — this rationale cannot be inlined as a one-liner in session-recovery without losing testability. Total ~40 LOC.

```typescript
// tests/workflow-retry/internal-retry-capability.test.ts
import { describe, expect, it } from "bun:test";

import { probeInternalRetryCapability } from "../../src/workflow-retry/internal-retry-capability";

describe("probeInternalRetryCapability", () => {
  it("reports unavailable when client.session has no retry method (current OpenCode SDK)", () => {
    const client = {
      session: {
        prompt: async () => ({}),
        messages: async () => ({ data: [] }),
        abort: async () => ({}),
      },
    };

    const result = probeInternalRetryCapability(client);

    expect(result.available).toBe(false);
    expect(result.reason).toContain("no caller-facing retry");
  });

  it("reports unavailable when client.session is missing entirely", () => {
    const result = probeInternalRetryCapability({});
    expect(result.available).toBe(false);
    expect(result.reason).toContain("client.session");
  });

  it("reports available when client.session exposes a retry function (future SDK shape)", () => {
    const client = {
      session: {
        prompt: async () => ({}),
        retry: async () => ({}),
      },
    };

    const result = probeInternalRetryCapability(client);

    expect(result.available).toBe(true);
    expect(result.invoke).toBeInstanceOf(Function);
  });

  it("reports unavailable when retry is present but not a function", () => {
    const client = { session: { prompt: async () => ({}), retry: "not a function" } };
    const result = probeInternalRetryCapability(client);
    expect(result.available).toBe(false);
    expect(result.reason).toContain("not a function");
  });

  it("when available, invoke() forwards { sessionID, directory } to client.session.retry", async () => {
    const calls: Array<{ path: { id: string }; query?: { directory?: string } }> = [];
    const client = {
      session: {
        retry: async (req: { path: { id: string }; query?: { directory?: string } }) => {
          calls.push(req);
          return { ok: true };
        },
      },
    };

    const result = probeInternalRetryCapability(client);
    expect(result.available).toBe(true);
    if (!result.available) throw new Error("guarded above");
    await result.invoke("ses_1", "/tmp/work");

    expect(calls).toEqual([{ path: { id: "ses_1" }, query: { directory: "/tmp/work" } }]);
  });

  it("invoke() omits query when directory is undefined", async () => {
    const calls: Array<{ path: { id: string }; query?: { directory?: string } }> = [];
    const client = {
      session: {
        retry: async (req: { path: { id: string }; query?: { directory?: string } }) => {
          calls.push(req);
          return {};
        },
      },
    };

    const result = probeInternalRetryCapability(client);
    if (!result.available) throw new Error("guarded above");
    await result.invoke("ses_2", undefined);

    expect(calls).toEqual([{ path: { id: "ses_2" } }]);
  });
});
```

```typescript
// src/workflow-retry/internal-retry-capability.ts
/**
 * Probe the OpenCode SDK client to discover whether a true caller-facing
 * internal retry / regenerate method exists.
 *
 * Design background:
 *   The current OpenCode SDK (see @opencode-ai/sdk types) exposes RetryPart
 *   and SessionStatus.retry as RUNTIME signals — OpenCode itself already
 *   auto-retries internally; if a session.error reaches our hook, that
 *   internal retry has already given up. There is NO caller-facing retry
 *   method on client.session as of this writing.
 *
 *   Per design Goal Contract AC1, this adapter probes the client and reports
 *   `available: false, reason: "no caller-facing retry method"` so session-
 *   recovery degrades to the same-model continuation fallback documented in
 *   the design's Approach section. If a future SDK version exposes
 *   client.session.retry({ path: { id } }), this probe will detect it and
 *   session-recovery will short-circuit the continuation path.
 *
 * Used by src/hooks/session-recovery.ts upstream branch. Not exposed via
 * src/index.ts.
 */

export type InternalRetryCapability =
  | {
      readonly available: true;
      readonly invoke: (sessionID: string, directory: string | undefined) => Promise<unknown>;
    }
  | {
      readonly available: false;
      readonly reason: string;
    };

interface ClientLike {
  readonly session?: {
    readonly retry?: unknown;
  };
}

export function probeInternalRetryCapability(client: unknown): InternalRetryCapability {
  if (typeof client !== "object" || client === null) {
    return { available: false, reason: "client is not an object" };
  }
  const session = (client as ClientLike).session;
  if (typeof session !== "object" || session === null) {
    return { available: false, reason: "client.session missing" };
  }
  const retry = (session as { retry?: unknown }).retry;
  if (retry === undefined) {
    return { available: false, reason: "no caller-facing retry method on client.session" };
  }
  if (typeof retry !== "function") {
    return { available: false, reason: "client.session.retry is not a function" };
  }

  const invoke = async (sessionID: string, directory: string | undefined): Promise<unknown> => {
    const request: { path: { id: string }; query?: { directory: string } } = { path: { id: sessionID } };
    if (directory !== undefined) request.query = { directory };
    return await (retry as (req: typeof request) => Promise<unknown>).call(session, request);
  };

  return { available: true, invoke };
}
```

**Verify:** `bun test tests/workflow-retry/internal-retry-capability.test.ts`
**Commit:** `feat(workflow-retry): add internal-retry-capability probe for true SDK retry`

---

## Batch 2: Adapter Surgery (parallel - 2 implementers)

All tasks in this batch depend on Batch 1 completing. Each modifies one entrypoint file (session-recovery or dispatcher).
Tasks: 2.1, 2.2

### Task 2.1: session-recovery internal-retry-first + same-model continuation + body schema fix

**File:** `src/hooks/session-recovery.ts`
**Test:** `tests/hooks/session-recovery-upstream.test.ts` (rewrite existing assertions to match new contract; add new branches)
**Depends:** 1.1, 1.2 (imports `resolveSessionModel` and `probeInternalRetryCapability`)
**Domain:** general
**Atlas-impact:** layer-update (atlas/10-impl/hooks-pipeline.md + atlas/20-behavior/bounded-upstream-continuation-retry.md updated in Task 3.2)
**Review policy:** mandatory — this is THE recovery surface. Cross-model leak, missing model fail-closed, or wrong body schema would directly recreate the user-reported bug. AC1 + AC2 + AC3 all converge here.
**Coupling surface:** Single file `src/hooks/session-recovery.ts`. Consumes `resolveSessionModel` (Task 1.1) and `probeInternalRetryCapability` (Task 1.2) from `@/workflow-retry/*`. Continues to consume `WORKFLOW_CONTINUATION_RETRY_POLICY`, `createAttemptRegistry`, `isRecoverableUpstreamError`. Coupled to OpenCode SDK `session.prompt` body schema (which expects `body.model: { providerID, modelID }`, NOT top-level `providerID/modelID`). Coupled to test file `tests/hooks/session-recovery-upstream.test.ts` (its assertions about prompt body shape must change in lockstep).
**Reused wheels:** Reuses `WORKFLOW_CONTINUATION_RETRY_POLICY` (20×30s budget, attempt key) — NO change to retry budget per design Non-goal. Reuses existing `AttemptRegistry`, `addPendingUpstreamTimer`, `cleanupSession`, `UPSTREAM_RECOVERY_PROMPT` safety wording. Reuses existing toast helper.
**New wheel justification:** No new wheel. This task is pure surgery on an existing module + correctness fix for an existing bug (top-level `providerID/modelID` → `body.model: { providerID, modelID }`).

```typescript
// tests/hooks/session-recovery-upstream.test.ts
import { afterEach, beforeEach, describe, expect, it } from "bun:test";

import { createSessionRecoveryHook } from "../../src/hooks/session-recovery";

interface PromptCapture {
  readonly path: { readonly id: string };
  readonly body: {
    readonly parts: Array<{ readonly text?: string }>;
    readonly model?: { readonly providerID: string; readonly modelID: string };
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

interface CtxOptions {
  readonly messagesData?: readonly unknown[];
  readonly retry?: ((req: unknown) => Promise<unknown>) | undefined;
}

function makeCtx(opts: CtxOptions = {}): {
  ctx: any;
  captures: PromptCapture[];
  abortCalls: string[];
  toastCalls: Array<{ title: string; variant: string; message: string }>;
  retryCalls: unknown[];
} {
  const captures: PromptCapture[] = [];
  const abortCalls: string[] = [];
  const toastCalls: Array<{ title: string; variant: string; message: string }> = [];
  const retryCalls: unknown[] = [];
  const ctx = {
    directory: "/tmp/test",
    client: {
      session: {
        messages: async () => ({ data: opts.messagesData ?? [] }),
        prompt: async (req: PromptCapture) => {
          captures.push(req);
          return {};
        },
        abort: async (req: { path: { id: string } }) => {
          abortCalls.push(req.path.id);
          return {};
        },
        ...(opts.retry
          ? {
              retry: async (req: unknown) => {
                retryCalls.push(req);
                return await opts.retry!(req);
              },
            }
          : {}),
      },
      tui: {
        showToast: async (req: { body: { title: string; variant: string; message: string } }) => {
          toastCalls.push({ title: req.body.title, variant: req.body.variant, message: req.body.message });
          return {};
        },
      },
    },
  };
  return { ctx, captures, abortCalls, toastCalls, retryCalls };
}

function upstreamMessageUpdatedEvent(opts: {
  sessionID: string;
  providerID?: string;
  modelID?: string;
  agent?: string;
}) {
  return {
    event: {
      type: "message.updated",
      properties: {
        info: {
          sessionID: opts.sessionID,
          role: "assistant",
          providerID: opts.providerID,
          modelID: opts.modelID,
          // agent is not on AssistantMessage but legacy info may carry it; tolerated.
          ...(opts.agent ? { agent: opts.agent } : {}),
          error: { name: "APIError", data: { message: "upstream_error: Upstream request failed" } },
        },
      },
    },
  };
}

function upstreamSessionErrorEvent(sessionID: string) {
  return {
    event: {
      type: "session.error",
      properties: {
        sessionID,
        error: { name: "APIError", data: { message: "upstream_error: Upstream request failed" } },
      },
    },
  };
}

describe("session-recovery upstream internal-retry-first + same-model continuation", () => {
  beforeEach(() => {
    installFakeTimers();
  });

  afterEach(() => {
    restoreTimers();
  });

  it("uses body.model nested object (NOT top-level providerID/modelID) for continuation", async () => {
    const { ctx, captures } = makeCtx();
    const hook = createSessionRecoveryHook(ctx);

    await hook.event(
      upstreamMessageUpdatedEvent({
        sessionID: "ses_1",
        providerID: "openai",
        modelID: "gpt-5.5",
        agent: "brainstormer",
      }),
    );
    await advanceTimersByTime(30_000);

    expect(captures).toHaveLength(1);
    expect(captures[0].body.model).toEqual({ providerID: "openai", modelID: "gpt-5.5" });
    expect(captures[0].body.agent).toBe("brainstormer");
    // The legacy buggy schema MUST NOT be present.
    expect((captures[0].body as any).providerID).toBeUndefined();
    expect((captures[0].body as any).modelID).toBeUndefined();
  });

  it("session.error without model info: resolves provider/model/agent from session.messages and continues same-model", async () => {
    const { ctx, captures } = makeCtx({
      messagesData: [
        { info: { role: "user", agent: "brainstormer" } },
        { info: { role: "assistant", providerID: "openai", modelID: "gpt-5.5" } },
      ],
    });
    const hook = createSessionRecoveryHook(ctx);

    await hook.event(upstreamSessionErrorEvent("ses_1"));
    await advanceTimersByTime(30_000);

    expect(captures).toHaveLength(1);
    expect(captures[0].body.model).toEqual({ providerID: "openai", modelID: "gpt-5.5" });
    expect(captures[0].body.agent).toBe("brainstormer");
  });

  it("session.error with UNRESOLVABLE model: fails closed, no prompt, blocked toast", async () => {
    const { ctx, captures, toastCalls } = makeCtx({ messagesData: [] });
    const hook = createSessionRecoveryHook(ctx);

    await hook.event(upstreamSessionErrorEvent("ses_1"));
    await advanceTimersByTime(60_000);

    expect(captures).toHaveLength(0);
    expect(toastCalls.some((t) => t.title.toLowerCase().includes("blocked") || t.message.toLowerCase().includes("model unknown"))).toBe(true);
  });

  it("message.updated with partial model info (provider only): fails closed", async () => {
    const { ctx, captures, toastCalls } = makeCtx({ messagesData: [] });
    const hook = createSessionRecoveryHook(ctx);

    await hook.event(
      upstreamMessageUpdatedEvent({ sessionID: "ses_1", providerID: "openai" }),
    );
    await advanceTimersByTime(60_000);

    expect(captures).toHaveLength(0);
    expect(toastCalls.some((t) => t.message.toLowerCase().includes("model"))).toBe(true);
  });

  it("internal retry capability AVAILABLE: invokes client.session.retry and does NOT send continuation prompt", async () => {
    const { ctx, captures, retryCalls } = makeCtx({
      retry: async () => ({ ok: true }),
    });
    const hook = createSessionRecoveryHook(ctx);

    await hook.event(
      upstreamMessageUpdatedEvent({
        sessionID: "ses_1",
        providerID: "openai",
        modelID: "gpt-5.5",
        agent: "brainstormer",
      }),
    );
    await advanceTimersByTime(30_000);

    expect(retryCalls).toHaveLength(1);
    expect(captures).toHaveLength(0);
  });

  it("retries upstream up to maxAttempts (20) when continuation fallback is used", async () => {
    const { ctx, captures, toastCalls } = makeCtx();
    const hook = createSessionRecoveryHook(ctx);

    for (let i = 0; i < 25; i++) {
      await hook.event(
        upstreamMessageUpdatedEvent({
          sessionID: "ses_1",
          providerID: "openai",
          modelID: "gpt-5.5",
          agent: "brainstormer",
        }),
      );
      await advanceTimersByTime(30_000);
    }

    expect(captures).toHaveLength(20);
    expect(toastCalls.some((t) => t.title.toLowerCase().includes("exhaust"))).toBe(true);
    // EVERY captured prompt must carry the correct nested body.model
    for (const cap of captures) {
      expect(cap.body.model).toEqual({ providerID: "openai", modelID: "gpt-5.5" });
      expect(cap.body.agent).toBe("brainstormer");
    }
  });

  it("session.deleted cancels pending upstream resume timer", async () => {
    const { ctx, captures } = makeCtx();
    const hook = createSessionRecoveryHook(ctx);

    await hook.event(
      upstreamMessageUpdatedEvent({
        sessionID: "ses_1",
        providerID: "openai",
        modelID: "gpt-5.5",
        agent: "brainstormer",
      }),
    );
    await hook.event({
      event: { type: "session.deleted", properties: { info: { id: "ses_1" } } },
    });
    await advanceTimersByTime(30_000);

    expect(captures).toHaveLength(0);
  });

  it("non-recoverable error (auth) is NOT auto-retried", async () => {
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

  it("preserves safety prompt wording (do not repeat side-effects)", async () => {
    const { ctx, captures } = makeCtx();
    const hook = createSessionRecoveryHook(ctx);
    await hook.event(
      upstreamMessageUpdatedEvent({
        sessionID: "ses_1",
        providerID: "openai",
        modelID: "gpt-5.5",
        agent: "brainstormer",
      }),
    );
    await advanceTimersByTime(30_000);

    const txt = captures[0].body.parts[0]?.text ?? "";
    expect(txt.toLowerCase()).toContain("do not repeat");
    expect(txt.toLowerCase()).toContain("check current state");
  });

  it("existing protocol error recovery (tool_result missing) still aborts and resumes WITHOUT the 30s upstream delay", async () => {
    restoreTimers();
    const { ctx, captures, abortCalls } = makeCtx({
      messagesData: [
        {
          info: { role: "user" },
          parts: [{ type: "text", text: "do something" }],
        },
      ],
    });
    const hook = createSessionRecoveryHook(ctx);
    await hook.event({
      event: {
        type: "session.error",
        properties: { sessionID: "ses_1", error: "tool_result block(s) missing" },
      },
    });

    expect(abortCalls).toContain("ses_1");
    expect(captures.length).toBeGreaterThanOrEqual(1);
  });
});
```

```typescript
// src/hooks/session-recovery.ts
import type { PluginInput } from "@opencode-ai/plugin";

import { type AttemptRegistry, createAttemptRegistry } from "@/workflow-retry/attempt-registry";
import { probeInternalRetryCapability } from "@/workflow-retry/internal-retry-capability";
import { WORKFLOW_CONTINUATION_RETRY_POLICY } from "@/workflow-retry/policy";
import { resolveSessionModel, type ResolvedSessionModel } from "@/workflow-retry/session-model-resolver";
import { isRecoverableUpstreamError } from "@/workflow-retry/upstream-predicate";

// Error patterns we can recover from (semantic/protocol errors handled by the legacy abort+resume path).
const RECOVERABLE_ERRORS = {
  TOOL_RESULT_MISSING: "tool_result block(s) missing",
  THINKING_BLOCK_ORDER: "thinking blocks must be at the start",
  THINKING_DISABLED: "thinking is not enabled",
  EMPTY_CONTENT: "content cannot be empty",
  INVALID_TOOL_RESULT: "tool_result must follow tool_use",
} as const;

type RecoverableErrorType = keyof typeof RECOVERABLE_ERRORS;

interface RecoveryState {
  processingErrors: Set<string>;
  recoveryAttempts: Map<string, number>;
  upstreamScheduledAttempts: Map<string, number>;
  upstreamRegistry: AttemptRegistry;
  upstreamTimers: Map<string, Set<ReturnType<typeof setTimeout>>>;
}

const MAX_RECOVERY_ATTEMPTS = 3;
const ABORT_SETTLE_DELAY_MS = 500;
const RECOVERY_TOAST_DURATION_MS = 3000;
const TOAST_FAILURE_DURATION_MS = 5000;
const ERROR_KEY_EXPIRY_MS = 10000;
const UPSTREAM_ATTEMPT_EXPIRY_MS = 60000;
const MS_PER_SECOND = 1000;
const UPSTREAM_ERROR_CLASS = "upstream_error";
const UPSTREAM_RECOVERY_PROMPT =
  "Upstream/provider transient failure detected; resuming this session. " +
  "First check current state — do not repeat any file write, command execution, " +
  "or remote/network mutation that already completed. Continue from the last verified step only.";
const RECOVERY_BLOCKED_NO_MODEL =
  "Upstream recovery blocked: original provider/model unknown. Auto-continuation refuses to use the default model. " +
  "Manually re-prompt with the original model selected.";

function extractErrorInfo(error: unknown): { message: string; messageIndex?: number } | null {
  if (!error) return null;
  let errorStr: string;
  if (typeof error === "string") errorStr = error;
  else if (error instanceof Error) errorStr = error.message;
  else errorStr = JSON.stringify(error);
  const errorLower = errorStr.toLowerCase();
  const indexMatch = errorStr.match(/messages?[.\s](\d+)/i);
  const messageIndex = indexMatch ? parseInt(indexMatch[1], 10) : undefined;
  return { message: errorLower, messageIndex };
}

function identifyErrorType(errorMessage: string): RecoverableErrorType | null {
  for (const [type, pattern] of Object.entries(RECOVERABLE_ERRORS)) {
    if (errorMessage.includes(pattern.toLowerCase())) return type as RecoverableErrorType;
  }
  return null;
}

interface RecoveryContext {
  ctx: PluginInput;
  state: RecoveryState;
}

async function getSessionMessages(rc: RecoveryContext, sessionID: string): Promise<unknown[]> {
  try {
    const resp = await rc.ctx.client.session.messages({
      path: { id: sessionID },
      query: { directory: rc.ctx.directory },
    });
    return (resp as { data?: unknown[] }).data || [];
  } catch {
    return [];
  }
}

async function abortSession(rc: RecoveryContext, sessionID: string): Promise<void> {
  try {
    await rc.ctx.client.session.abort({
      path: { id: sessionID },
      query: { directory: rc.ctx.directory },
    });
  } catch {
    /* Ignore abort errors */
  }
}

/**
 * Same-session continuation for SEMANTIC/PROTOCOL errors (tool_result missing, etc).
 * This path does NOT include the upstream 30s delay; it aborts + re-prompts immediately
 * and continues to use the existing "re-send last user message" wording.
 *
 * IMPORTANT: body.model must be a NESTED object { providerID, modelID } per OpenCode
 * SDK SessionPromptData schema. The previous implementation passed providerID/modelID
 * at the top level of body, which silently dropped the model and let OpenCode fall
 * back to the default model — this is exactly the cross-model bug we are fixing.
 */
async function resumeSession(
  rc: RecoveryContext,
  sessionID: string,
  providerID?: string,
  modelID?: string,
  agent?: string,
): Promise<void> {
  try {
    const messages = await getSessionMessages(rc, sessionID);
    const lastUserMsg = [...messages].reverse().find((m) => {
      const msg = m as Record<string, unknown>;
      const info = msg.info as Record<string, unknown> | undefined;
      return info?.role === "user";
    });
    if (!lastUserMsg) return;
    const parts = (lastUserMsg as Record<string, unknown>).parts as Array<{ type: string; text?: string }>;
    const text = parts?.find((p) => p.type === "text")?.text;
    if (!text) return;

    await rc.ctx.client.session.prompt({
      path: { id: sessionID },
      body: {
        parts: [{ type: "text", text: "Continue from where you left off." }],
        ...(providerID && modelID ? { model: { providerID, modelID } } : {}),
        ...(agent ? { agent } : {}),
      },
      query: { directory: rc.ctx.directory },
    });
  } catch {
    /* Resume failed - user will need to manually continue */
  }
}

function showToast(
  rc: RecoveryContext,
  title: string,
  message: string,
  variant: "info" | "success" | "warning" | "error",
  duration: number,
): void {
  rc.ctx.client.tui.showToast({ body: { title, message, variant, duration } }).catch((_e: unknown) => {
    /* fire-and-forget */
  });
}

async function attemptRecovery(
  rc: RecoveryContext,
  sessionID: string,
  errorType: RecoverableErrorType,
  providerID?: string,
  modelID?: string,
  agent?: string,
): Promise<boolean> {
  const recoveryKey = `${sessionID}:${errorType}`;
  const attempts = rc.state.recoveryAttempts.get(recoveryKey) || 0;
  if (attempts >= MAX_RECOVERY_ATTEMPTS) {
    showToast(rc, "Recovery Failed", `Max attempts reached for ${errorType}. Manual intervention needed.`, "error", TOAST_FAILURE_DURATION_MS);
    return false;
  }
  rc.state.recoveryAttempts.set(recoveryKey, attempts + 1);
  showToast(rc, "Session Recovery", `Recovering from ${errorType.toLowerCase().replace(/_/g, " ")}...`, "warning", RECOVERY_TOAST_DURATION_MS);
  await abortSession(rc, sessionID);
  await new Promise((resolve) => setTimeout(resolve, ABORT_SETTLE_DELAY_MS));
  await resumeSession(rc, sessionID, providerID, modelID, agent);
  showToast(rc, "Recovery Complete", "Session resumed. Continuing...", "success", RECOVERY_TOAST_DURATION_MS);
  return true;
}

interface UpstreamRecoveryDeps {
  readonly rc: RecoveryContext;
  readonly sessionID: string;
  readonly resolved: ResolvedSessionModel;
}

function buildUpstreamAttemptKey(sessionID: string): string {
  return WORKFLOW_CONTINUATION_RETRY_POLICY.attemptKey(sessionID, UPSTREAM_ERROR_CLASS);
}

function showUpstreamRetryExhaustedToast(rc: RecoveryContext): void {
  showToast(
    rc,
    "Upstream retry exhausted",
    `Reached ${WORKFLOW_CONTINUATION_RETRY_POLICY.maxAttempts} attempts; manual intervention needed.`,
    "error",
    TOAST_FAILURE_DURATION_MS,
  );
}

function showRecoveryBlockedNoModelToast(rc: RecoveryContext): void {
  showToast(rc, "Recovery blocked: model unknown", RECOVERY_BLOCKED_NO_MODEL, "error", TOAST_FAILURE_DURATION_MS);
}

function addPendingUpstreamTimer(state: RecoveryState, sessionID: string, timer: ReturnType<typeof setTimeout>): void {
  const timers = state.upstreamTimers.get(sessionID) ?? new Set<ReturnType<typeof setTimeout>>();
  timers.add(timer);
  state.upstreamTimers.set(sessionID, timers);
}

function removePendingUpstreamTimer(state: RecoveryState, sessionID: string, timer: ReturnType<typeof setTimeout>): void {
  const timers = state.upstreamTimers.get(sessionID);
  if (!timers) return;
  timers.delete(timer);
  if (timers.size === 0) state.upstreamTimers.delete(sessionID);
}

function clearPendingUpstreamTimers(state: RecoveryState, sessionID: string): void {
  const timers = state.upstreamTimers.get(sessionID);
  if (!timers) return;
  for (const timer of timers) clearTimeout(timer);
  state.upstreamTimers.delete(sessionID);
}

/**
 * Upstream/provider transient recovery path.
 *
 * Per design Goal Contract AC1+AC2+AC3:
 *   1. Probe for OpenCode internal retry capability. If available, invoke it
 *      and do NOT send a continuation prompt.
 *   2. Otherwise, schedule a same-model continuation after 30s. The continuation
 *      MUST carry body.model: { providerID, modelID } nested per SDK schema.
 *   3. If we cannot resolve provider+model (resolved === null), FAIL CLOSED:
 *      do not prompt, show a "Recovery blocked: model unknown" toast.
 *
 * Bounded at WORKFLOW_CONTINUATION_RETRY_POLICY.maxAttempts (20). The 20×30s
 * budget is NOT changed by this issue per design Non-goal.
 */
async function handleUpstreamRecoverable(deps: UpstreamRecoveryDeps): Promise<void> {
  const key = buildUpstreamAttemptKey(deps.sessionID);
  if (!deps.rc.state.upstreamRegistry.beginProcessing(key)) return;

  const scheduledAttempts = deps.rc.state.upstreamScheduledAttempts.get(key) ?? 0;
  if (scheduledAttempts >= WORKFLOW_CONTINUATION_RETRY_POLICY.maxAttempts) {
    deps.rc.state.upstreamRegistry.endProcessing(key);
    showUpstreamRetryExhaustedToast(deps.rc);
    return;
  }
  const attempt = scheduledAttempts + 1;
  deps.rc.state.upstreamScheduledAttempts.set(key, attempt);

  // Try internal retry first.
  const capability = probeInternalRetryCapability(deps.rc.ctx.client);
  if (capability.available) {
    deps.rc.state.upstreamRegistry.endProcessing(key);
    try {
      await capability.invoke(deps.sessionID, deps.rc.ctx.directory);
      showToast(deps.rc, "Upstream internal retry", "OpenCode retried the failed request internally.", "info", RECOVERY_TOAST_DURATION_MS);
    } catch {
      // Internal retry threw — leave to next event cycle; do NOT fall through to continuation in this attempt.
    }
    return;
  }

  // Fallback: same-model continuation after 30s.
  showToast(
    deps.rc,
    "Upstream auto-retry",
    `Will resume session in ${Math.round(WORKFLOW_CONTINUATION_RETRY_POLICY.intervalMs / MS_PER_SECOND)}s with original model (attempt ${attempt}/${WORKFLOW_CONTINUATION_RETRY_POLICY.maxAttempts}).`,
    "warning",
    RECOVERY_TOAST_DURATION_MS,
  );

  const timer = setTimeout(() => {
    removePendingUpstreamTimer(deps.rc.state, deps.sessionID, timer);
    deps.rc.state.upstreamRegistry.endProcessing(key);
    void deps.rc.ctx.client.session
      .prompt({
        path: { id: deps.sessionID },
        body: {
          parts: [{ type: "text", text: UPSTREAM_RECOVERY_PROMPT }],
          model: { providerID: deps.resolved.providerID, modelID: deps.resolved.modelID },
          ...(deps.resolved.agent ? { agent: deps.resolved.agent } : {}),
        },
        query: { directory: deps.rc.ctx.directory },
      })
      .catch(() => {
        // Prompt failure is left to the next event cycle.
      });
  }, WORKFLOW_CONTINUATION_RETRY_POLICY.intervalMs);
  addPendingUpstreamTimer(deps.rc.state, deps.sessionID, timer);
}

function cleanupSession(state: RecoveryState, sessionID: string): void {
  clearPendingUpstreamTimers(state, sessionID);
  state.upstreamRegistry.clearSession(sessionID);
  for (const key of state.upstreamScheduledAttempts.keys()) {
    if (key.startsWith(`${sessionID}:`)) state.upstreamScheduledAttempts.delete(key);
  }
  for (const key of state.recoveryAttempts.keys()) {
    if (key.startsWith(`${sessionID}:`)) state.recoveryAttempts.delete(key);
  }
  for (const key of state.processingErrors) {
    if (key.startsWith(`${sessionID}:`)) state.processingErrors.delete(key);
  }
}

function deduplicateError(state: RecoveryState, sessionID: string, errorType: RecoverableErrorType): boolean {
  const errorKey = `${sessionID}:${errorType}`;
  if (state.processingErrors.has(errorKey)) return false;
  state.processingErrors.add(errorKey);
  setTimeout(() => state.processingErrors.delete(errorKey), ERROR_KEY_EXPIRY_MS);
  return true;
}

function classifyError(error: unknown): RecoverableErrorType | null {
  const errorInfo = extractErrorInfo(error);
  if (!errorInfo) return null;
  return identifyErrorType(errorInfo.message);
}

/**
 * Resolve provider/model/agent for an upstream-recoverable event.
 *
 * For message.updated events, the AssistantMessage info carries flat providerID/modelID;
 * agent is not on AssistantMessage but legacy/test payloads may set it. We try that first.
 *
 * For session.error events (sessionID + error only), and for any event where info lacks
 * provider+model, fall back to session-model-resolver which walks session messages.
 *
 * Returns null when nothing reliable can be determined. Caller MUST fail closed.
 */
async function resolveModelForUpstream(
  rc: RecoveryContext,
  sessionID: string,
  hintedProviderID: string | undefined,
  hintedModelID: string | undefined,
  hintedAgent: string | undefined,
): Promise<ResolvedSessionModel | null> {
  if (hintedProviderID && hintedModelID) {
    return { providerID: hintedProviderID, modelID: hintedModelID, agent: hintedAgent };
  }
  return await resolveSessionModel(rc.ctx.client, sessionID, rc.ctx.directory);
}

async function handleSessionError(rc: RecoveryContext, props: Record<string, unknown> | undefined): Promise<void> {
  const sessionID = props?.sessionID as string | undefined;
  const error = props?.error;
  if (!sessionID || !error) return;

  if (isRecoverableUpstreamError(error)) {
    const resolved = await resolveModelForUpstream(rc, sessionID, undefined, undefined, undefined);
    if (!resolved) {
      showRecoveryBlockedNoModelToast(rc);
      return;
    }
    await handleUpstreamRecoverable({ rc, sessionID, resolved });
    return;
  }

  const errorType = classifyError(error);
  if (!errorType) return;
  if (!deduplicateError(rc.state, sessionID, errorType)) return;
  await attemptRecovery(rc, sessionID, errorType);
}

async function handleMessageError(rc: RecoveryContext, props: Record<string, unknown> | undefined): Promise<void> {
  const info = props?.info as Record<string, unknown> | undefined;
  const sessionID = info?.sessionID as string | undefined;
  const error = info?.error;
  if (!sessionID || !error) return;

  const providerID = info.providerID as string | undefined;
  const modelID = info.modelID as string | undefined;
  const agent = info.agent as string | undefined;

  if (isRecoverableUpstreamError(error)) {
    const resolved = await resolveModelForUpstream(rc, sessionID, providerID, modelID, agent);
    if (!resolved) {
      showRecoveryBlockedNoModelToast(rc);
      return;
    }
    await handleUpstreamRecoverable({ rc, sessionID, resolved });
    return;
  }

  const errorType = classifyError(error);
  if (!errorType) return;
  if (!deduplicateError(rc.state, sessionID, errorType)) return;
  await attemptRecovery(rc, sessionID, errorType, providerID, modelID, agent);
}

interface SessionRecoveryHooks {
  event: (input: { event: { type: string; properties?: unknown } }) => Promise<void>;
}

export function createSessionRecoveryHook(ctx: PluginInput): SessionRecoveryHooks {
  const rc: RecoveryContext = {
    ctx,
    state: {
      processingErrors: new Set(),
      recoveryAttempts: new Map(),
      upstreamScheduledAttempts: new Map(),
      upstreamRegistry: createAttemptRegistry({
        maxAttempts: WORKFLOW_CONTINUATION_RETRY_POLICY.maxAttempts,
        expiryMs: UPSTREAM_ATTEMPT_EXPIRY_MS,
      }),
      upstreamTimers: new Map(),
    },
  };

  return {
    event: async ({ event }: { event: { type: string; properties?: unknown } }) => {
      const props = event.properties as Record<string, unknown> | undefined;

      if (event.type === "session.deleted") {
        const sessionInfo = props?.info as { id?: string } | undefined;
        if (sessionInfo?.id) cleanupSession(rc.state, sessionInfo.id);
        return;
      }

      if (event.type === "session.error") await handleSessionError(rc, props);
      if (event.type === "message.updated") await handleMessageError(rc, props);
    },
  };
}
```

**Verify:** `bun test tests/hooks/session-recovery-upstream.test.ts tests/hooks/session-recovery.test.ts`
**Commit:** `fix(session-recovery): internal-retry first + same-model continuation + body.model schema fix`

### Task 2.2: Octto auto-resume dispatcher fail-closed on null model

**File:** `src/octto/auto-resume/dispatcher.ts`
**Test:** `tests/octto/auto-resume/dispatcher-upstream-retry.test.ts` (update existing assertions + add fail-closed branch)
**Depends:** 1.1, 1.2 (none directly imported, but lives in same Batch-2 logical change; can technically start without them — listed to ensure executor runs after Batch 1 alongside Task 2.1)
**Domain:** general
**Atlas-impact:** layer-update (atlas/10-impl/octto-session-system.md updated in Task 3.2)
**Review policy:** mandatory — directly enforces AC4 (no default-model prompt when owner model is unknown). Failure here would silently cross-model on Octto answer dispatch.
**Coupling surface:** Single file `src/octto/auto-resume/dispatcher.ts`. Consumes `OwnerModelLookup` (existing). Body shape of `ClientPromptRequest` already uses correct `body.model: ModelReference` schema; no schema bug here. Behavioral change only: when `resolveModel` returns null, ABORT the prompt and log a warning + return (no `client.session.prompt` call, no upstream retry scheduling).
**Reused wheels:** Reuses `OwnerModelLookup`, `WORKFLOW_CONTINUATION_RETRY_POLICY`, `AttemptRegistry`, `Scheduler`, `extractErrorMessage`, `log.warn`. No new abstractions.
**New wheel justification:** No new wheel. Pure behavioral change inside existing `dispatchBatch` function.

```typescript
// tests/octto/auto-resume/dispatcher-upstream-retry.test.ts
import { describe, expect, it } from "bun:test";

import type { ClientPromptRequest } from "../../../src/octto/auto-resume/dispatcher";
import { type AutoResumeEvent, createAutoResumeDispatcher } from "../../../src/octto/auto-resume/dispatcher";
import type { OwnerModelLookup } from "../../../src/octto/auto-resume/model-lookup";
import { createAutoResumeRegistry } from "../../../src/octto/auto-resume/registry";
import type { Scheduler } from "../../../src/octto/auto-resume/scheduler";
import { WORKFLOW_CONTINUATION_RETRY_POLICY } from "../../../src/workflow-retry/policy";

const OWNER_SESSION_ID = "owner-session-1";
const CONVERSATION_ID = "conversation-1";
const QUESTION_ID = "question-1";
const QUIET_WINDOW_MS = 50;
const ANSWERED_AT = 1_774_220_000_000;

interface TimedScheduler extends Scheduler {
  readonly pendingCount: () => number;
  readonly scheduledDelays: () => number[];
  readonly advanceBy: (ms: number) => Promise<void>;
}

const EVENT: AutoResumeEvent = {
  conversationId: CONVERSATION_ID,
  ownerSessionId: OWNER_SESSION_ID,
  questionId: QUESTION_ID,
  answeredAt: ANSWERED_AT,
};

function createTimedScheduler(): TimedScheduler {
  let now = 0;
  const pending: Array<{ active: boolean; callback: () => void; runAt: number; delayMs: number }> = [];
  return {
    pendingCount: () => pending.filter((entry) => entry.active).length,
    scheduledDelays: () => pending.filter((entry) => entry.active).map((entry) => entry.delayMs),
    advanceBy: async (ms) => {
      now += ms;
      while (true) {
        const next = pending.filter((entry) => entry.active && entry.runAt <= now).sort((a, b) => a.runAt - b.runAt)[0];
        if (!next) return;
        next.active = false;
        next.callback();
        await Promise.resolve();
        await Promise.resolve();
      }
    },
    schedule: (callback, delayMs) => {
      const entry = { active: true, callback, runAt: now + delayMs, delayMs };
      pending.push(entry);
      return { cancel: () => { entry.active = false; } };
    },
  };
}

function createModelLookup(model: { providerID: string; modelID: string } | null): OwnerModelLookup {
  return { resolve: async () => model };
}

function buildPrompt(input: { conversationId: string; questionIds: readonly string[] }): string {
  return `${input.conversationId}:${input.questionIds.join(",")}`;
}

async function captureWarnings(callback: () => Promise<void>): Promise<string[]> {
  const warnings: string[] = [];
  const original = console.warn;
  console.warn = (...args: unknown[]) => { warnings.push(args.map(String).join(" ")); };
  try {
    await callback();
  } finally {
    console.warn = original;
  }
  return warnings;
}

describe("auto-resume dispatcher upstream + model fail-closed", () => {
  it("FAIL CLOSED: owner model lookup returns null → no prompt is sent, no upstream retry is scheduled", async () => {
    const calls: ClientPromptRequest[] = [];
    const client = {
      session: {
        prompt: async (request: ClientPromptRequest) => {
          calls.push(request);
        },
      },
    };
    const registry = createAutoResumeRegistry();
    const scheduler = createTimedScheduler();
    registry.register(CONVERSATION_ID, OWNER_SESSION_ID);
    const dispatcher = createAutoResumeDispatcher({
      client,
      registry,
      buildPrompt,
      modelLookup: createModelLookup(null),
      scheduler,
      quietWindowMs: QUIET_WINDOW_MS,
    });

    const warnings = await captureWarnings(async () => {
      await dispatcher.handle(EVENT);
      await scheduler.advanceBy(QUIET_WINDOW_MS);
      await scheduler.advanceBy(WORKFLOW_CONTINUATION_RETRY_POLICY.intervalMs * 2);
    });

    expect(calls).toHaveLength(0);
    expect(scheduler.pendingCount()).toBe(0);
    expect(warnings.some((w) => w.toLowerCase().includes("model"))).toBe(true);
  });

  it("succeeds when model is resolved: sends prompt with body.model nested object", async () => {
    const calls: ClientPromptRequest[] = [];
    const client = {
      session: {
        prompt: async (request: ClientPromptRequest) => {
          calls.push(request);
        },
      },
    };
    const registry = createAutoResumeRegistry();
    const scheduler = createTimedScheduler();
    registry.register(CONVERSATION_ID, OWNER_SESSION_ID);
    const dispatcher = createAutoResumeDispatcher({
      client,
      registry,
      buildPrompt,
      modelLookup: createModelLookup({ providerID: "openai", modelID: "gpt-5.5" }),
      scheduler,
      quietWindowMs: QUIET_WINDOW_MS,
    });

    await dispatcher.handle(EVENT);
    await scheduler.advanceBy(QUIET_WINDOW_MS);

    expect(calls).toHaveLength(1);
    expect(calls[0].body.model).toEqual({ providerID: "openai", modelID: "gpt-5.5" });
  });

  it("retries upstream prompt failures with same model identity", async () => {
    const calls: ClientPromptRequest[] = [];
    const client = {
      session: {
        prompt: async (request: ClientPromptRequest) => {
          calls.push(request);
          if (calls.length === 1) throw new Error("upstream_error: Upstream request failed");
        },
      },
    };
    const registry = createAutoResumeRegistry();
    const scheduler = createTimedScheduler();
    registry.register(CONVERSATION_ID, OWNER_SESSION_ID);
    const dispatcher = createAutoResumeDispatcher({
      client,
      registry,
      buildPrompt,
      modelLookup: createModelLookup({ providerID: "openai", modelID: "gpt-5.5" }),
      scheduler,
      quietWindowMs: QUIET_WINDOW_MS,
    });

    await dispatcher.handle(EVENT);
    await scheduler.advanceBy(QUIET_WINDOW_MS);
    expect(calls).toHaveLength(1);
    await scheduler.advanceBy(WORKFLOW_CONTINUATION_RETRY_POLICY.intervalMs);

    expect(calls).toHaveLength(2);
    expect(calls[0].body.model).toEqual({ providerID: "openai", modelID: "gpt-5.5" });
    expect(calls[1].body.model).toEqual({ providerID: "openai", modelID: "gpt-5.5" });
  });

  it("keeps non-upstream prompt failures as warn-only without retry", async () => {
    const calls: ClientPromptRequest[] = [];
    const client = {
      session: {
        prompt: async (request: ClientPromptRequest) => {
          calls.push(request);
          throw new Error("prompt failed");
        },
      },
    };
    const registry = createAutoResumeRegistry();
    const scheduler = createTimedScheduler();
    registry.register(CONVERSATION_ID, OWNER_SESSION_ID);
    const dispatcher = createAutoResumeDispatcher({
      client,
      registry,
      buildPrompt,
      modelLookup: createModelLookup({ providerID: "openai", modelID: "gpt-5.5" }),
      scheduler,
      quietWindowMs: QUIET_WINDOW_MS,
    });

    const warnings = await captureWarnings(async () => {
      await dispatcher.handle(EVENT);
      await scheduler.advanceBy(QUIET_WINDOW_MS);
      await scheduler.advanceBy(WORKFLOW_CONTINUATION_RETRY_POLICY.intervalMs * 2);
    });

    expect(calls).toHaveLength(1);
    expect(scheduler.pendingCount()).toBe(0);
    expect(warnings.some((w) => w.includes("prompt failed"))).toBe(true);
  });

  it("caps upstream retry prompt attempts at the workflow policy limit", async () => {
    const calls: ClientPromptRequest[] = [];
    const registry = createAutoResumeRegistry();
    const scheduler = createTimedScheduler();
    registry.register(CONVERSATION_ID, OWNER_SESSION_ID);
    const dispatcher = createAutoResumeDispatcher({
      client: {
        session: {
          prompt: async (request) => {
            calls.push(request);
            throw new Error("upstream_error: Upstream request failed");
          },
        },
      },
      registry,
      buildPrompt,
      modelLookup: createModelLookup({ providerID: "openai", modelID: "gpt-5.5" }),
      scheduler,
      quietWindowMs: QUIET_WINDOW_MS,
    });

    await dispatcher.handle(EVENT);
    await scheduler.advanceBy(QUIET_WINDOW_MS);
    for (let i = 0; i < WORKFLOW_CONTINUATION_RETRY_POLICY.maxAttempts; i++) {
      await scheduler.advanceBy(WORKFLOW_CONTINUATION_RETRY_POLICY.intervalMs);
    }

    expect(calls).toHaveLength(WORKFLOW_CONTINUATION_RETRY_POLICY.maxAttempts);
    expect(scheduler.pendingCount()).toBe(0);
  });

  it("does not retry when conversation has no owner session", async () => {
    const calls: ClientPromptRequest[] = [];
    const registry = createAutoResumeRegistry();
    const scheduler = createTimedScheduler();
    const dispatcher = createAutoResumeDispatcher({
      client: {
        session: {
          prompt: async (request) => { calls.push(request); throw new Error("upstream_error: Upstream request failed"); },
        },
      },
      registry,
      buildPrompt,
      modelLookup: createModelLookup({ providerID: "openai", modelID: "gpt-5.5" }),
      scheduler,
      quietWindowMs: QUIET_WINDOW_MS,
    });

    await dispatcher.handle(EVENT);
    await scheduler.advanceBy(QUIET_WINDOW_MS + WORKFLOW_CONTINUATION_RETRY_POLICY.intervalMs);

    expect(calls).toHaveLength(0);
    expect(scheduler.pendingCount()).toBe(0);
  });
});
```

```typescript
// src/octto/auto-resume/dispatcher.ts
import { extractErrorMessage } from "@/utils/errors";
import { log } from "@/utils/logger";
import type { ModelReference } from "@/utils/model-selection";
import { type AttemptRegistry, createAttemptRegistry } from "@/workflow-retry/attempt-registry";
import { WORKFLOW_CONTINUATION_RETRY_POLICY } from "@/workflow-retry/policy";
import { isRecoverableUpstreamError } from "@/workflow-retry/upstream-predicate";
import type { OwnerModelLookup } from "./model-lookup";
import type { AutoResumeRegistry } from "./registry";
import { createDefaultScheduler, type ScheduledHandle, type Scheduler } from "./scheduler";

export interface AutoResumeEvent {
  readonly conversationId: string;
  readonly ownerSessionId: string;
  readonly questionId: string;
  readonly answeredAt: number;
}

export interface ClientPromptRequest {
  readonly path: { readonly id: string };
  readonly body: {
    readonly parts: readonly [{ readonly type: "text"; readonly text: string }];
    readonly model?: ModelReference;
  };
}

export interface AutoResumeDispatcher {
  readonly handle: (event: AutoResumeEvent) => Promise<void>;
}

interface AutoResumeClient {
  readonly session: { readonly prompt: (request: ClientPromptRequest) => Promise<unknown> };
}

interface ContinuePromptInput {
  readonly conversationId: string;
  readonly questionIds: readonly string[];
}

interface AutoResumeDispatcherInput {
  readonly client: AutoResumeClient;
  readonly registry: AutoResumeRegistry;
  readonly buildPrompt: (input: ContinuePromptInput) => string;
  readonly modelLookup: OwnerModelLookup;
  readonly scheduler?: Scheduler;
  readonly quietWindowMs?: number;
}

interface PendingBatch {
  readonly conversationId: string;
  readonly questionIds: string[];
  readonly questionIdSet: Set<string>;
  handle: ScheduledHandle | null;
}

interface DispatchBatch {
  readonly conversationId: string;
  readonly questionIds: readonly string[];
}

const LOG_SCOPE = "octto.auto-resume";
const DISPATCH_WARNING = "Failed to dispatch auto-resume prompt";
const BLOCKED_NO_MODEL_WARNING =
  "Auto-resume blocked: owner session model unknown; refusing to send default-model prompt to avoid cross-model continuation.";
const DEFAULT_QUIET_WINDOW_MS = 200;
const UPSTREAM_ERROR_CLASS = "upstream_error";
const UPSTREAM_ATTEMPT_EXPIRY_MS = WORKFLOW_CONTINUATION_RETRY_POLICY.intervalMs * 2;

const createPromptRequest = (
  ownerSessionId: string,
  text: string,
  model: ModelReference,
): ClientPromptRequest => ({
  path: { id: ownerSessionId },
  body: {
    parts: [{ type: "text", text }],
    model,
  },
});

function appendQuestionId(batch: PendingBatch, questionId: string): void {
  if (batch.questionIdSet.has(questionId)) return;
  batch.questionIdSet.add(questionId);
  batch.questionIds.push(questionId);
}

async function resolveModel(input: AutoResumeDispatcherInput, ownerSessionId: string): Promise<ModelReference | null> {
  try {
    return await input.modelLookup.resolve(ownerSessionId);
  } catch (error: unknown) {
    log.warn(LOG_SCOPE, `${DISPATCH_WARNING}: ${extractErrorMessage(error)}`);
    return null;
  }
}

function buildPendingKey(ownerSessionId: string, conversationId: string): string {
  return `${ownerSessionId}:${conversationId}`;
}

function snapshotBatch(batch: PendingBatch): DispatchBatch {
  return { conversationId: batch.conversationId, questionIds: [...batch.questionIds] };
}

function buildUpstreamAttemptKey(ownerSessionId: string, conversationId: string): string {
  return WORKFLOW_CONTINUATION_RETRY_POLICY.attemptKey(`${ownerSessionId}:${conversationId}`, UPSTREAM_ERROR_CLASS);
}

function scheduleUpstreamRetry(
  input: AutoResumeDispatcherInput,
  scheduler: Scheduler,
  upstreamAttempts: AttemptRegistry,
  ownerSessionId: string,
  batch: DispatchBatch,
): void {
  const key = buildUpstreamAttemptKey(ownerSessionId, batch.conversationId);
  if (!upstreamAttempts.beginProcessing(key)) return;

  const { exhausted } = upstreamAttempts.record(key);
  if (exhausted) {
    upstreamAttempts.endProcessing(key);
    log.warn(
      LOG_SCOPE,
      `${DISPATCH_WARNING}: upstream retry exhausted after ${WORKFLOW_CONTINUATION_RETRY_POLICY.maxAttempts} attempts`,
    );
    return;
  }

  scheduler.schedule(() => {
    upstreamAttempts.endProcessing(key);
    void dispatchBatch(input, scheduler, upstreamAttempts, ownerSessionId, batch);
  }, WORKFLOW_CONTINUATION_RETRY_POLICY.intervalMs);
}

/**
 * Dispatch one batch.
 *
 * Per design Goal Contract AC4: if model lookup returns null, FAIL CLOSED.
 * Do not send the prompt (which would otherwise fall through to the agent's
 * default model and cause cross-model continuation), and do not schedule an
 * upstream retry. Log a warning and let the user manually re-prompt with the
 * correct model.
 */
async function dispatchBatch(
  input: AutoResumeDispatcherInput,
  scheduler: Scheduler,
  upstreamAttempts: AttemptRegistry,
  ownerSessionId: string,
  batch: DispatchBatch,
): Promise<void> {
  const model = await resolveModel(input, ownerSessionId);
  if (!model) {
    log.warn(LOG_SCOPE, `${BLOCKED_NO_MODEL_WARNING} (owner=${ownerSessionId}, conversation=${batch.conversationId})`);
    upstreamAttempts.clearSession(ownerSessionId);
    return;
  }

  try {
    const text = input.buildPrompt({ conversationId: batch.conversationId, questionIds: batch.questionIds });
    await input.client.session.prompt(createPromptRequest(ownerSessionId, text, model));
    upstreamAttempts.clearSession(ownerSessionId);
  } catch (error: unknown) {
    log.warn(LOG_SCOPE, `${DISPATCH_WARNING}: ${extractErrorMessage(error)}`);
    if (isRecoverableUpstreamError(error)) {
      scheduleUpstreamRetry(input, scheduler, upstreamAttempts, ownerSessionId, batch);
    }
  }
}

async function flush(
  input: AutoResumeDispatcherInput,
  pending: Map<string, PendingBatch>,
  scheduler: Scheduler,
  upstreamAttempts: AttemptRegistry,
  ownerSessionId: string,
  pendingKey: string,
): Promise<void> {
  const batch = pending.get(pendingKey);
  if (!batch) return;
  pending.delete(pendingKey);
  await dispatchBatch(input, scheduler, upstreamAttempts, ownerSessionId, snapshotBatch(batch));
}

function scheduleFlush(
  input: AutoResumeDispatcherInput,
  pending: Map<string, PendingBatch>,
  scheduler: Scheduler,
  upstreamAttempts: AttemptRegistry,
  quietWindowMs: number,
  ownerSessionId: string,
  pendingKey: string,
): ScheduledHandle {
  return scheduler.schedule(() => {
    void flush(input, pending, scheduler, upstreamAttempts, ownerSessionId, pendingKey);
  }, quietWindowMs);
}

export function createAutoResumeDispatcher(input: AutoResumeDispatcherInput): AutoResumeDispatcher {
  const scheduler = input.scheduler ?? createDefaultScheduler();
  const quietWindowMs = input.quietWindowMs ?? DEFAULT_QUIET_WINDOW_MS;
  const pending = new Map<string, PendingBatch>();
  const upstreamAttempts = createAttemptRegistry({
    maxAttempts: WORKFLOW_CONTINUATION_RETRY_POLICY.maxAttempts,
    expiryMs: UPSTREAM_ATTEMPT_EXPIRY_MS,
  });

  return {
    handle: async (event) => {
      const ownerSessionId = input.registry.lookup(event.conversationId);
      if (!ownerSessionId) return;

      const pendingKey = buildPendingKey(ownerSessionId, event.conversationId);
      const batch = pending.get(pendingKey) ?? {
        conversationId: event.conversationId,
        questionIds: [],
        questionIdSet: new Set<string>(),
        handle: null,
      };

      batch.handle?.cancel();
      appendQuestionId(batch, event.questionId);
      batch.handle = scheduleFlush(
        input,
        pending,
        scheduler,
        upstreamAttempts,
        quietWindowMs,
        ownerSessionId,
        pendingKey,
      );
      pending.set(pendingKey, batch);
    },
  };
}
```

**Verify:** `bun test tests/octto/auto-resume/dispatcher-upstream-retry.test.ts tests/octto/auto-resume/dispatcher.test.ts`
**Commit:** `fix(octto/auto-resume): fail closed when owner model unknown to prevent cross-model continuation`

---

## Batch 3: Docs / Atlas / Drift Mirrors (parallel - 4 implementers)

All tasks in this batch depend on Batch 2 completing semantically (the new behavior must exist to be described). File-level they touch different files.
Tasks: 3.1, 3.2, 3.3, 3.4

### Task 3.1: Update AGENTS.md "Bounded Upstream Continuation Retry" → "Internal Retry First + Same-Model Continuation"

**File:** `AGENTS.md`
**Test:** `tests/agents/agents-md-bounded-upstream-retry.test.ts` (rename or update assertions; keep the test file path unchanged to preserve git history; update the section-heading regex to accept the new title and add new assertions)
**Depends:** 2.1, 2.2
**Domain:** general
**Atlas-impact:** none (AGENTS.md is the project-local agent doc, not atlas vault)
**Review policy:** mandatory — AGENTS.md is an agent-prompt mirror (one of the explicitly-named high-risk surfaces in the planner contract). A wrong title or stale claim would mislead all future agents reading this section.
**Coupling surface:** Single file `AGENTS.md` + its drift-guard test `tests/agents/agents-md-bounded-upstream-retry.test.ts` (the test file path is preserved to minimize PR diff noise even though semantics evolve). The two files share one mirror/test coupling surface and MUST be edited together.
**Reused wheels:** Reuses the existing markdown section structure of AGENTS.md (heading + paragraph + bulleted contract). No new structure.
**New wheel justification:** No new wheel. Pure documentation update + drift-guard test update.

```typescript
// tests/agents/agents-md-bounded-upstream-retry.test.ts (UPDATED)
import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const AGENTS_MD = readFileSync(join(__dirname, "..", "..", "AGENTS.md"), "utf-8");

describe("AGENTS.md Internal Retry First + Same-Model Continuation section", () => {
  it("section exists with the new canonical heading", () => {
    expect(AGENTS_MD).toMatch(/##\s+Internal Retry First \+ Same-Model Continuation/);
  });

  it("section explicitly states internal retry is preferred over chat continuation", () => {
    expect(AGENTS_MD).toMatch(/internal retry/i);
    expect(AGENTS_MD).toMatch(/优先|first|prefer/i);
  });

  it("section forbids cross-model fallback and names same-model continuation as fallback", () => {
    expect(AGENTS_MD).toMatch(/cross[- ]model|跨模型/i);
    expect(AGENTS_MD).toMatch(/same[- ]model|同模型/i);
  });

  it("section requires fail-closed when original model cannot be resolved", () => {
    expect(AGENTS_MD).toMatch(/fail closed|fail-closed|fail closed|模型缺失|model unknown/i);
  });

  it("section names both adapters (session-recovery and Octto auto-resume)", () => {
    expect(AGENTS_MD).toContain("session-recovery");
    expect(AGENTS_MD).toContain("auto-resume");
  });

  it("section explicitly excludes lifecycle", () => {
    expect(AGENTS_MD).toMatch(/lifecycle/);
    expect(AGENTS_MD.toLowerCase()).toMatch(/排除|exclude/);
  });

  it("section keeps the two-layer boundary (spawn_agent 45s vs continuation 20x30s) unchanged", () => {
    expect(AGENTS_MD).toMatch(/45/);
    expect(AGENTS_MD).toMatch(/20/);
    expect(AGENTS_MD).toMatch(/30/);
  });

  it("section reaffirms resume_subagent is NOT broadened", () => {
    expect(AGENTS_MD).toMatch(/resume_subagent/);
  });

  it("section references the correct body.model nested schema (not top-level providerID/modelID)", () => {
    expect(AGENTS_MD).toMatch(/body\.model|body\\\.model/);
  });
});
```

```markdown
<!-- AGENTS.md — REPLACE the section that previously started with "## Bounded Upstream Continuation Retry" with the following block. Keep all other sections unchanged. -->

## Internal Retry First + Same-Model Continuation

micode 的 upstream/provider transient recovery 路径在 built-in Task / executor-direct continuation 与 Octto auto-resume answer→owner prompt 中遵循"内部重试优先 + 同模型 continuation fallback + 模型缺失则 fail closed"。完整代码协议块单源在 `src/workflow-retry/upstream-predicate.ts`、`src/workflow-retry/policy.ts`、`src/workflow-retry/attempt-registry.ts`、`src/workflow-retry/internal-retry-capability.ts`、`src/workflow-retry/session-model-resolver.ts`、`src/hooks/session-recovery.ts`（upstream 分支）、`src/octto/auto-resume/dispatcher.ts`（upstream 分支）。本节是 markdown 镜像。

### 两层 retry 边界（不变）

| 层 | 模块 | 默认参数 | 用途 |
|---|---|---|---|
| spawn_agent inner retry | `src/tools/spawn-agent/retry.ts` + `config.subagent.transientRetryBudgetMs` | 2 次，≤ 45 秒 wall-clock | coordinator → subagent 派发链路的 fast inner retry |
| workflow continuation outer retry | `src/workflow-retry/policy.ts` + session-recovery / Octto auto-resume adapters | 20 次 × 30 秒 | 面向用户的 continuation card / answer dispatch slow outer retry（同模型续跑） |

两层独立、参数刻意不同；本次 issue 不改任何数值。

### 行为承诺

- **Internal retry first.** 遇到可恢复 `upstream_error` 时，hook 先探测 OpenCode SDK 是否暴露 caller-facing retry/regenerate 方法（`client.session.retry`）。若可用，直接调用，不在聊天里追加 continuation prompt。
- **Same-model continuation fallback.** SDK 没有暴露 internal retry 时（当前 OpenCode 行为），自动等待 ~30 秒后用同一 session 续跑；continuation MUST 携带原 provider/model/agent，prompt body 使用 OpenCode SDK 正确的嵌套 schema `body.model: { providerID, modelID }`（NOT 顶层 `providerID/modelID`，这是本次 issue 修复的 bug）。
- **Fail closed when model unknown.** `session.error` 事件只带 sessionID 时，hook 用 `session-model-resolver` 从 `session.messages` 解析最近 assistant 的 providerID/modelID 与最近 user 的 agent；解析失败则不发送任何 prompt，显示 "Recovery blocked: model unknown" toast。绝不用默认 model 续跑。
- **No cross-model fallback.** Octto auto-resume 在 owner session 的 model lookup 返回 null 时也 fail closed：不调用 `client.session.prompt`，不调度 upstream retry，只 `log.warn`。
- **20 次上限不变。** 同模型 continuation fallback 自动恢复最多 20 次，仍按 `WORKFLOW_CONTINUATION_RETRY_POLICY` 30 秒间隔；耗尽后 `Upstream retry exhausted` toast 并停止。
- **Side-effect safety unchanged.** "First check current state — do not repeat any file write, command execution, or remote/network mutation" 安全 prompt 仍带在 continuation 文案中。

### 排除范围（不变）

- lifecycle git/GitHub commit / push / merge / PR-check 路径**禁止**导入 `@/workflow-retry/*`；`tests/lifecycle/workflow-retry-exclusion.test.ts` drift-guard 守护。
- ordinary chat / `src/index.ts` prompt 路径不在本机制范围。
- `resume_subagent`（`src/tools/resume-subagent.ts`）语义不被扩展；它仍只处理 preserved `spawn_agent` task_error / blocked sessions；`tests/tools/resume-subagent-non-expansion.test.ts` drift-guard 守护。
- `spawn_agent` 内层 45 秒 budget 不变。

### Drift guard

`src/workflow-retry/policy.ts` 是 maxAttempts / intervalMs 的唯一权威来源；`src/workflow-retry/upstream-predicate.ts` 是 recoverable upstream token set 的唯一权威来源；`src/workflow-retry/internal-retry-capability.ts` 是 internal-retry probe 的唯一权威来源；`src/workflow-retry/session-model-resolver.ts` 是 same-model resolution 的唯一权威来源。本节是 markdown 镜像，drift 由 `tests/agents/agents-md-bounded-upstream-retry.test.ts` 用 grep-based 关键字符串守护。
```

**Verify:** `bun test tests/agents/agents-md-bounded-upstream-retry.test.ts`
**Commit:** `docs(agents): retitle to Internal Retry First + Same-Model Continuation`

### Task 3.2: Update Atlas behavior + 10-impl nodes

**File:** `atlas/20-behavior/bounded-upstream-continuation-retry.md` (rewrite content; keep filename to preserve atlas wikilinks and `tests/atlas/bounded-upstream-retry-nodes.test.ts` references)
**Test:** `tests/atlas/bounded-upstream-retry-nodes.test.ts` (update assertions for new behavior wording; assertions on existing `10-impl/workflow-retry.md`, `10-impl/spawn-agent-tool.md`, `10-impl/hooks-pipeline.md`, `10-impl/octto-session-system.md` continue but with new tokens)
**Depends:** 2.1, 2.2
**Domain:** general
**Atlas-impact:** layer-update (rewrites the existing atlas/20-behavior node + extends two atlas/10-impl nodes to reference the new helpers)
**Review policy:** mandatory — atlas/20-behavior is the user-visible behavior contract; an inaccurate node would mislead future agents AND the user reading the shared mental model.
**Coupling surface:** Files `atlas/20-behavior/bounded-upstream-continuation-retry.md` and `atlas/10-impl/workflow-retry.md` and `atlas/10-impl/hooks-pipeline.md` and `atlas/10-impl/octto-session-system.md` and their shared drift-guard test `tests/atlas/bounded-upstream-retry-nodes.test.ts`. All five files belong to one atlas-mirror coupling surface and MUST be edited together. The behavior node + impl nodes + drift test are tightly coupled by shared token assertions.
**Reused wheels:** Reuses existing atlas markdown frontmatter conventions (`title`, `tags`, `sources:`), existing wikilink syntax, existing 中文优先 prose style. Reuses the existing node file paths (no rename) to preserve cross-references.
**New wheel justification:** No new wheel. Documentation update spanning four atlas nodes + one drift-guard test.

```typescript
// tests/atlas/bounded-upstream-retry-nodes.test.ts (UPDATED)
import { describe, expect, test } from "bun:test";
import { promises as fs } from "node:fs";
import { resolve } from "node:path";

const ATLAS = resolve(__dirname, "..", "..", "atlas");

async function read(rel: string): Promise<string> {
  return fs.readFile(resolve(ATLAS, rel), "utf8");
}

describe("Atlas nodes for internal-retry-first + same-model continuation", () => {
  test("10-impl/workflow-retry.md exists and documents internal retry probe + session-model-resolver", async () => {
    const text = await read("10-impl/workflow-retry.md");
    expect(text).toMatch(/title:\s*工作流|title:\s*Workflow/);
    expect(text).toMatch(/upstream-predicate|policy|attempt-registry/);
    expect(text).toMatch(/internal-retry-capability/);
    expect(text).toMatch(/session-model-resolver/);
    expect(text).toMatch(/built-in Task.*executor-direct|executor-direct.*built-in Task/);
    expect(text).toMatch(/session-recovery/);
    expect(text).toMatch(/session\.error|message\.updated|hook event/);
    expect(text).toMatch(/body\.model/);
    expect(text).toMatch(/20/);
    expect(text).toMatch(/30/);
  });

  test("20-behavior/bounded-upstream-continuation-retry.md documents internal-retry-first contract", async () => {
    const text = await read("20-behavior/bounded-upstream-continuation-retry.md");
    expect(text).toMatch(/upstream_error/);
    expect(text).toMatch(/internal retry|内部重试/i);
    expect(text).toMatch(/same[- ]model|同模型/i);
    expect(text).toMatch(/cross[- ]model|跨模型/i);
    expect(text).toMatch(/fail closed|fail-closed|model unknown|模型缺失/i);
    expect(text).toMatch(/body\.model/);
    expect(text).toMatch(/session\.error/);
    expect(text).toMatch(/message\.updated/);
    expect(text).toMatch(/hook event|hook 事件/);
    expect(text).toMatch(/20/);
    expect(text).toMatch(/30/);
  });

  test("spawn-agent-tool.md still references the outer continuation layer and 45s inner budget", async () => {
    const text = await read("10-impl/spawn-agent-tool.md");
    expect(text).toMatch(/workflow-retry|continuation/i);
    expect(text).toMatch(/45/);
  });

  test("hooks-pipeline.md documents session-recovery upstream branch + internal retry probe", async () => {
    const text = await read("10-impl/hooks-pipeline.md");
    expect(text.toLowerCase()).toMatch(/upstream|continuation/);
    expect(text).toMatch(/internal retry|internal-retry|same[- ]model|同模型/i);
  });

  test("octto-session-system.md documents auto-resume same-model fail-closed", async () => {
    const text = await read("10-impl/octto-session-system.md");
    expect(text.toLowerCase()).toMatch(/upstream|continuation/);
    expect(text).toMatch(/fail closed|fail-closed|model unknown|模型缺失|same[- ]model|同模型/i);
  });
});
```

```markdown
<!-- atlas/20-behavior/bounded-upstream-continuation-retry.md — REWRITTEN -->

---
title: Upstream Recovery 内部重试优先 + 同模型 Continuation
tags: [atlas, behavior]
sources:
  - design:thoughts/shared/designs/2026-05-22-upstream-recovery-internal-retry-design.md
  - design:thoughts/shared/designs/2026-05-16-bounded-upstream-error-continuation-retry-design.md
  - code:src/workflow-retry/*
  - code:src/hooks/session-recovery.ts
  - code:src/octto/auto-resume/dispatcher.ts
---
# Upstream Recovery 内部重试优先 + 同模型 Continuation

## 用户可见行为

- 当可恢复 upstream/provider transient 故障（如 `upstream_error: Upstream request failed`）通过 `session.error` 或 `message.updated` hook event 暴露给 `session-recovery` 时，系统首先探测 OpenCode SDK 是否有 caller-facing internal retry 能力（`client.session.retry`）；可用就调用，不再往聊天里追加 continuation prompt。
- internal retry 不可用时（当前 OpenCode SDK 现状），系统等待 ~30 秒并用**同一 session、同一 provider/model/agent** 续跑；continuation prompt body 使用正确的 SDK 嵌套 schema `body.model: { providerID, modelID }`。
- `session.error` 事件只带 sessionID 没带模型信息时，`session-model-resolver` 从 session messages 解析最近 assistant 的 providerID/modelID 与最近 user 的 agent；解析失败则**绝不**用默认模型续跑——显示 "Recovery blocked: model unknown" toast 并停止自动恢复。
- Octto auto-resume 在 owner session 的 model lookup 返回 null 时同样 fail closed：不调用 `client.session.prompt`，不调度 upstream retry，只 `log.warn`。
- 同模型 continuation fallback 最多 20 次，间隔 30 秒；耗尽后以 `Upstream retry exhausted` toast 交还用户决策。
- 现有副作用安全 prompt（"do not repeat any file write, command execution, or remote/network mutation"）继续保留。
- lifecycle git/GitHub push/merge/PR-check 不受 20×30s 影响；它们沿用 `config.lifecycle.*` 自己的 backoff。
- `resume_subagent` 不被扩展成通用 Task retry 入口。

## 验收方式

- 模拟 `message.updated` 事件 payload 为 assistant `error: upstream_error` + `providerID="openai", modelID="gpt-5.5"`，确认延迟 30 秒后 `client.session.prompt` 被调用，body 为 `{ model: { providerID: "openai", modelID: "gpt-5.5" }, agent: ..., parts: [{ text: ... }] }`——**不是**顶层 `providerID/modelID`。
- 模拟 `session.error` 事件只带 `sessionID` + `error: upstream_error`，且 `session.messages` 返回最近 assistant 有 providerID/modelID，确认 resolver 解析成功并发出同模型 prompt。
- 模拟 `session.error` 事件且 `session.messages` 返回空或不含 assistant providerID，确认 prompt **不被调用**，并发出 "Recovery blocked: model unknown" toast。
- 模拟 Octto dispatcher 的 `OwnerModelLookup.resolve` 返回 null，确认 prompt **不被调用**，调度器无待执行的 upstream retry。
- 重复 25 次相同 upstream 事件，确认 prompt 调用最多 20 次，最后一次伴随 `Upstream retry exhausted` toast。
- grep `src/lifecycle/**` 确认无 `@/workflow-retry` 导入。
- grep `src/tools/resume-subagent.ts` 确认无 `@/workflow-retry` 导入。

## 排除范围

- 单次 ordinary chat 提问失败。
- `spawn_agent` 内层 45 秒 budget（保留不变）。
- 任何 destructive remote mutation 或 pending user question 进行中的 session。
- lifecycle git/GitHub commit / push / merge / PR-check（独立 backoff，绝不接入 workflow-retry）。
- TUI-only upstream_error 如果没有对应的 `session.error` / `message.updated` hook event，则对本机制不可观测（unobservable），无法捕获 / cannot be captured，也不会触发自动 continuation retry。
```

```markdown
<!-- atlas/10-impl/workflow-retry.md — EXTEND existing content with two new helpers; keep existing structure -->

<!-- Add the following bullets / sections under the existing 模块组成 / Modules section: -->

- `src/workflow-retry/internal-retry-capability.ts`：探测 OpenCode SDK 是否暴露 caller-facing retry/regenerate 方法（`client.session.retry`）；当前 SDK 报告 `available: false`，session-recovery 因此走 same-model continuation fallback。结构化输出 `{ available, invoke }` 或 `{ available: false, reason }`。
- `src/workflow-retry/session-model-resolver.ts`：当 `session.error` 事件只带 sessionID 时，从 `client.session.messages` 解析最近 assistant 的 providerID/modelID + 最近 user 的 agent。返回 null 时调用方必须 fail closed。

<!-- Add to 已知行为 / Known behavior section: -->

- session-recovery upstream 分支使用嵌套 schema `body.model: { providerID, modelID }`（per OpenCode SDK `SessionPromptData`）。顶层 `providerID/modelID` 是 issue #115 之前的 bug——会导致 OpenCode 丢弃模型字段并 fallback 到 agent 默认模型，触发跨模型续跑。
```

```markdown
<!-- atlas/10-impl/hooks-pipeline.md — EXTEND existing session-recovery description with the upstream branch -->

<!-- Add to the section describing src/hooks/session-recovery.ts: -->

- upstream branch：识别 `isRecoverableUpstreamError` 后，先 `probeInternalRetryCapability`；可用则调用 `client.session.retry`，不发 continuation prompt。不可用时通过 `resolveSessionModel` 获取原 provider/model/agent（用 message.updated 携带的提示，或退回 session.messages 解析）；解析成功后 30 秒延迟同模型续跑，body 用嵌套 `model: { providerID, modelID }` schema；解析失败 fail closed，显示 "Recovery blocked: model unknown" toast。
```

```markdown
<!-- atlas/10-impl/octto-session-system.md — EXTEND existing auto-resume section -->

<!-- Add to the section describing src/octto/auto-resume/dispatcher.ts: -->

- dispatcher 在调用 `client.session.prompt` 之前先调 `modelLookup.resolve(ownerSessionId)`；返回 null 时 fail closed：不发 prompt、不调度 upstream retry，只 `log.warn` "Auto-resume blocked: owner session model unknown"。该 same-model fail-closed 行为与 `src/hooks/session-recovery.ts` upstream 分支对称，共同实现 design Goal Contract AC4。
```

**Verify:** `bun test tests/atlas/bounded-upstream-retry-nodes.test.ts`
**Commit:** `docs(atlas): update behavior + impl nodes to internal-retry-first + same-model`

### Task 3.3: Update README cross-reference

**File:** `README.md`
**Test:** `tests/docs/readme-bounded-upstream-retry.test.ts` (update assertions to point at the new design path and the updated AGENTS.md section name; keep cross-reference invariants)
**Depends:** 2.1, 2.2
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — README is the public cross-reference; stale design path or stale section title would mislead any external reader. Drift-guard test must update in lockstep.
**Coupling surface:** Files `README.md` and `tests/docs/readme-bounded-upstream-retry.test.ts`. Tightly coupled (one mirror/test surface).
**Reused wheels:** Reuses existing README markdown structure and existing cross-reference table style. No new structure.
**New wheel justification:** No new wheel.

```typescript
// tests/docs/readme-bounded-upstream-retry.test.ts (UPDATED — switch from vitest to bun:test to match other docs tests; if README test currently uses vitest and the project supports it, keep vitest; otherwise prefer bun:test as below)
import { describe, expect, test } from "bun:test";
import { promises as fs } from "node:fs";
import { resolve } from "node:path";

const README = resolve(__dirname, "..", "..", "README.md");

describe("README cross-reference for internal-retry-first + same-model continuation", () => {
  test("README mentions upstream continuation OR internal retry", async () => {
    const text = await fs.readFile(README, "utf8");
    expect(text.toLowerCase()).toMatch(/upstream|continuation retry|internal retry|internal-retry/);
  });

  test("README does not contradict the 20x30s numbers when it documents the policy", async () => {
    const text = await fs.readFile(README, "utf8");
    if (/internal[- ]retry|continuation retry|bounded.*retry/i.test(text)) {
      expect(text).toMatch(/20/);
      expect(text).toMatch(/30/);
    }
  });

  test("README points readers to the new design, the AGENTS.md section, atlas node, and exclusions", async () => {
    const text = await fs.readFile(README, "utf8");
    expect(text).toContain("AGENTS.md");
    expect(text).toContain("atlas/20-behavior/bounded-upstream-continuation-retry.md");
    // Either the new design or the old one is acceptable; the new one MUST be referenced
    expect(text).toContain("thoughts/shared/designs/2026-05-22-upstream-recovery-internal-retry-design.md");
    expect(text).toMatch(/spawn_agent.*45/i);
    expect(text).toMatch(/lifecycle/);
    expect(text).toMatch(/resume_subagent/);
  });

  test("README mentions same-model or no-cross-model invariant", async () => {
    const text = await fs.readFile(README, "utf8");
    expect(text).toMatch(/same[- ]model|同模型|no cross[- ]model|不跨模型|跨模型/i);
  });
});
```

```markdown
<!-- README.md — UPDATE the section that previously cross-referenced "Bounded Upstream Continuation Retry" to: -->

### Internal Retry First + Same-Model Continuation

- AGENTS.md mirror: `AGENTS.md` § "Internal Retry First + Same-Model Continuation"
- Atlas behavior node: `atlas/20-behavior/bounded-upstream-continuation-retry.md`
- Design (current): `thoughts/shared/designs/2026-05-22-upstream-recovery-internal-retry-design.md`
- Design (previous, 20×30s baseline): `thoughts/shared/designs/2026-05-16-bounded-upstream-error-continuation-retry-design.md`
- Code: `src/workflow-retry/*` + `src/hooks/session-recovery.ts` (upstream branch) + `src/octto/auto-resume/dispatcher.ts`
- Excluded surfaces: `src/lifecycle/**` (uses its own `config.lifecycle.*` backoff), `src/tools/spawn-agent/retry.ts` (45s inner budget unchanged), `src/tools/resume-subagent.ts` (semantics not broadened), ordinary chat path.
- Guarantee: same-model continuation only. When the original provider/model cannot be resolved, the recovery fails closed and does NOT prompt the default model.
- Numbers (unchanged this issue): 20 attempts × 30 seconds for the continuation outer layer.
```

**Verify:** `bun test tests/docs/readme-bounded-upstream-retry.test.ts`
**Commit:** `docs(readme): update cross-reference to internal-retry-first design`

### Task 3.4: Lifecycle workflow-retry exclusion regression check

**File:** `tests/lifecycle/workflow-retry-exclusion.test.ts` (NO source changes — this task is a verification-only checkpoint to confirm AC5 still holds after Batch 2)
**Test:** same file (run-only)
**Depends:** 2.1, 2.2
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — AC5 ("lifecycle workflow-retry exclusion still passes") is a hard invariant. Even though no file is modified, this task explicitly gates Batch 2 against accidental imports from `src/lifecycle/**` to `@/workflow-retry/*`.
**Coupling surface:** Read-only verification against `src/lifecycle/**` + `src/tools/lifecycle/**` + `src/utils/config.ts`. Coupled to the unchanged invariant.
**Reused wheels:** Reuses the existing exclusion test entirely. No edits.
**New wheel justification:** No new wheel. Verification-only task.

```typescript
// tests/lifecycle/workflow-retry-exclusion.test.ts (UNCHANGED — kept here for completeness; reviewer must confirm this test still passes after Batch 2 lands)
import { describe, expect, it } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { config } from "@/utils/config";

const SCAN_DIRS = ["src/lifecycle", "src/tools/lifecycle"] as const;

const FORBIDDEN_WORKFLOW_RETRY_PATTERNS = [
  /workflow-retry/u,
  /WORKFLOW_CONTINUATION_RETRY_POLICY/u,
  /WorkflowContinuationRetryPolicy/u,
  /isRecoverableUpstreamError/u,
  /createAttemptRegistry/u,
  /AttemptRegistry/u,
  /config\.workflowRetry/u,
  // New for issue #115: new helpers introduced in Batch 1 must ALSO be excluded from lifecycle
  /internal-retry-capability/u,
  /probeInternalRetryCapability/u,
  /session-model-resolver/u,
  /resolveSessionModel/u,
] as const;

const walk = (dir: string, out: string[]): void => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (entry.isFile() && entry.name.endsWith(".ts")) out.push(full);
  }
};

describe("lifecycle excludes workflow continuation retry policy and helpers", () => {
  for (const dir of SCAN_DIRS) {
    it(`${dir} does not reference workflow-retry policy, predicate, registry, internal-retry-capability, or session-model-resolver`, () => {
      const files: string[] = [];
      walk(dir, files);
      expect(files.length).toBeGreaterThan(0);

      for (const file of files) {
        const src = readFileSync(file, "utf8");
        for (const pattern of FORBIDDEN_WORKFLOW_RETRY_PATTERNS) {
          expect({ file, matched: pattern.toString(), hit: pattern.test(src) }).toEqual({
            file,
            matched: pattern.toString(),
            hit: false,
          });
        }
      }
    });
  }

  it("lifecycle config keeps its own retry and timeout controls (unchanged)", () => {
    expect(config.lifecycle.pushRetryBackoffMs).toBe(5000);
    expect(config.lifecycle.prCheckTimeoutMs).toBe(600_000);
    expect(config.lifecycle.failedSessionTtlHours).toBe(24);
    expect(config.lifecycle.leaseTtlMs).toBe(600_000);

    const configSrc = readFileSync("src/utils/config.ts", "utf8");
    expect(configSrc).toContain("pushRetryBackoffMs");
    expect(configSrc).toContain("prCheckTimeoutMs");
    expect(configSrc).toContain("failedSessionTtlHours");
    expect(configSrc).not.toContain("workflowRetry");
  });
});
```

```typescript
// NO IMPLEMENTATION CHANGES.
// This task is the AC5 gate. The reviewer runs `bun test tests/lifecycle/workflow-retry-exclusion.test.ts`
// and confirms green BEFORE approving Batch 4. The exclusion patterns now include the two new helpers
// introduced in Batch 1; if any Batch-2 or accidental refactor imports `internal-retry-capability` or
// `session-model-resolver` into `src/lifecycle/**`, this test will fail and block the PR.
```

**Verify:** `bun test tests/lifecycle/workflow-retry-exclusion.test.ts`
**Commit:** `test(lifecycle): extend workflow-retry exclusion to new helpers (no source change)`

---

## Batch 4: Integration + Memory (parallel - 3 implementers)

All tasks in this batch depend on Batch 2 + Batch 3 completing.
Tasks: 4.1, 4.2, 4.3

### Task 4.1: Update session-recovery integration test for new contract

**File:** `tests/hooks/session-recovery-upstream-integration.test.ts`
**Test:** same file (this IS the test; no separate test-of-test)
**Depends:** 2.1
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — integration test asserts the end-to-end recovery contract. If it still asserts the buggy top-level `providerID/modelID` schema or omits the fail-closed branch, AC1+AC2+AC3 evidence is incomplete.
**Coupling surface:** Single integration test file. Tightly coupled to `src/hooks/session-recovery.ts` (Task 2.1) behavior contract. Same recovery surface as Task 2.1 but at integration scope.
**Reused wheels:** Reuses the existing integration test harness (fake timers, mock ctx). Reuses `WORKFLOW_CONTINUATION_RETRY_POLICY` constants.
**New wheel justification:** No new wheel.

```typescript
// tests/hooks/session-recovery-upstream-integration.test.ts (UPDATED)
import { afterEach, beforeEach, describe, expect, it } from "bun:test";

import { createSessionRecoveryHook } from "../../src/hooks/session-recovery";
import { WORKFLOW_CONTINUATION_RETRY_POLICY } from "../../src/workflow-retry/policy";

// Reuse a minimal fake-timer harness (see session-recovery-upstream.test.ts for the same pattern).
const realSetTimeout = globalThis.setTimeout;
const realClearTimeout = globalThis.clearTimeout;
interface TimerEntry { id: number; runAt: number; callback: () => void; cleared: boolean }
let timers: TimerEntry[] = [];
let nextTimerId = 1;
let nowMs = 0;

function installFakeTimers(): void {
  timers = [];
  nextTimerId = 1;
  nowMs = 0;
  globalThis.setTimeout = ((cb: () => void, delay?: number) => {
    const id = nextTimerId++;
    timers.push({ id, runAt: nowMs + (delay ?? 0), callback: cb, cleared: false });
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
    const t = timers[i];
    if (!t || t.cleared || t.runAt > nowMs) continue;
    t.cleared = true;
    t.callback();
    await Promise.resolve();
    if (i + 1 >= initialLength) break;
  }
}

describe("session-recovery upstream integration: end-to-end same-model continuation", () => {
  beforeEach(installFakeTimers);
  afterEach(restoreTimers);

  it("gpt-5.5 conversation: upstream_error → 30s later → same-model continuation prompt (NOT default-model)", async () => {
    const captures: Array<{ body: { model?: { providerID: string; modelID: string }; agent?: string } }> = [];
    const ctx: any = {
      directory: "/tmp/test",
      client: {
        session: {
          messages: async () => ({
            data: [
              { info: { role: "user", agent: "brainstormer" } },
              { info: { role: "assistant", providerID: "openai", modelID: "gpt-5.5" } },
            ],
          }),
          prompt: async (req: any) => { captures.push(req); return {}; },
          abort: async () => ({}),
        },
        tui: { showToast: async () => ({}) },
      },
    };

    const hook = createSessionRecoveryHook(ctx);
    await hook.event({
      event: {
        type: "session.error",
        properties: { sessionID: "ses_1", error: { name: "APIError", data: { message: "upstream_error: Upstream request failed" } } },
      },
    });
    await advanceTimersByTime(WORKFLOW_CONTINUATION_RETRY_POLICY.intervalMs);

    expect(captures).toHaveLength(1);
    expect(captures[0].body.model).toEqual({ providerID: "openai", modelID: "gpt-5.5" });
    expect(captures[0].body.agent).toBe("brainstormer");
    // BUG REGRESSION GUARD: legacy top-level shape MUST NOT appear.
    expect((captures[0].body as any).providerID).toBeUndefined();
    expect((captures[0].body as any).modelID).toBeUndefined();
  });

  it("session.messages returns no assistant: integration confirms NO prompt and a blocked toast", async () => {
    const captures: any[] = [];
    const toasts: any[] = [];
    const ctx: any = {
      directory: "/tmp/test",
      client: {
        session: {
          messages: async () => ({ data: [{ info: { role: "user" } }] }),
          prompt: async (req: any) => { captures.push(req); return {}; },
          abort: async () => ({}),
        },
        tui: { showToast: async (req: any) => { toasts.push(req.body); return {}; } },
      },
    };

    const hook = createSessionRecoveryHook(ctx);
    await hook.event({
      event: {
        type: "session.error",
        properties: { sessionID: "ses_2", error: "upstream_error: Upstream request failed" },
      },
    });
    await advanceTimersByTime(60_000);

    expect(captures).toHaveLength(0);
    expect(toasts.some((t) => t.title.toLowerCase().includes("blocked") || (t.message ?? "").toLowerCase().includes("model unknown"))).toBe(true);
  });

  it("internal-retry-capability available: integration confirms client.session.retry is called and prompt is NOT", async () => {
    const captures: any[] = [];
    const retries: any[] = [];
    const ctx: any = {
      directory: "/tmp/test",
      client: {
        session: {
          messages: async () => ({
            data: [
              { info: { role: "user", agent: "brainstormer" } },
              { info: { role: "assistant", providerID: "openai", modelID: "gpt-5.5" } },
            ],
          }),
          prompt: async (req: any) => { captures.push(req); return {}; },
          abort: async () => ({}),
          retry: async (req: any) => { retries.push(req); return { ok: true }; },
        },
        tui: { showToast: async () => ({}) },
      },
    };

    const hook = createSessionRecoveryHook(ctx);
    await hook.event({
      event: {
        type: "session.error",
        properties: { sessionID: "ses_3", error: "upstream_error: Upstream request failed" },
      },
    });
    await advanceTimersByTime(WORKFLOW_CONTINUATION_RETRY_POLICY.intervalMs);

    expect(retries).toHaveLength(1);
    expect(retries[0].path.id).toBe("ses_3");
    expect(captures).toHaveLength(0);
  });
});
```

```typescript
// NO src/ CHANGES IN THIS TASK. Test file ONLY.
```

**Verify:** `bun test tests/hooks/session-recovery-upstream-integration.test.ts`
**Commit:** `test(session-recovery): integration tests for internal-retry + same-model + fail-closed`

### Task 4.2: Update Octto dispatcher integration test for fail-closed contract

**File:** `tests/octto/auto-resume/dispatcher-upstream-integration.test.ts`
**Test:** same file
**Depends:** 2.2
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — integration test asserts the AC4 contract end-to-end. Stale assertions about default-model prompt would let cross-model fallback regress.
**Coupling surface:** Single integration test file. Coupled to `src/octto/auto-resume/dispatcher.ts` Task 2.2 behavior. Same auto-resume surface as Task 2.2.
**Reused wheels:** Reuses the existing dispatcher integration harness (`createTimedScheduler`, `createAutoResumeRegistry`, mock client). Reuses `WORKFLOW_CONTINUATION_RETRY_POLICY`.
**New wheel justification:** No new wheel.

```typescript
// tests/octto/auto-resume/dispatcher-upstream-integration.test.ts (UPDATED)
import { describe, expect, it } from "bun:test";

import type { ClientPromptRequest } from "../../../src/octto/auto-resume/dispatcher";
import { type AutoResumeEvent, createAutoResumeDispatcher } from "../../../src/octto/auto-resume/dispatcher";
import type { OwnerModelLookup } from "../../../src/octto/auto-resume/model-lookup";
import { createAutoResumeRegistry } from "../../../src/octto/auto-resume/registry";
import type { Scheduler } from "../../../src/octto/auto-resume/scheduler";
import { WORKFLOW_CONTINUATION_RETRY_POLICY } from "../../../src/workflow-retry/policy";

const OWNER = "owner-session-1";
const CONV = "conv-1";
const Q = "q-1";

interface TimedScheduler extends Scheduler {
  readonly advanceBy: (ms: number) => Promise<void>;
}

function createTimedScheduler(): TimedScheduler {
  let now = 0;
  const pending: Array<{ active: boolean; callback: () => void; runAt: number; delayMs: number }> = [];
  return {
    advanceBy: async (ms) => {
      now += ms;
      while (true) {
        const next = pending.filter((e) => e.active && e.runAt <= now).sort((a, b) => a.runAt - b.runAt)[0];
        if (!next) return;
        next.active = false;
        next.callback();
        await Promise.resolve();
        await Promise.resolve();
      }
    },
    schedule: (callback, delayMs) => {
      const entry = { active: true, callback, runAt: now + delayMs, delayMs };
      pending.push(entry);
      return { cancel: () => { entry.active = false; } };
    },
  };
}

function makeLookup(model: { providerID: string; modelID: string } | null): OwnerModelLookup {
  return { resolve: async () => model };
}

const EVENT: AutoResumeEvent = {
  conversationId: CONV,
  ownerSessionId: OWNER,
  questionId: Q,
  answeredAt: Date.now(),
};

describe("Octto auto-resume integration: same-model fail-closed", () => {
  it("end-to-end: model resolved → prompt with body.model nested object", async () => {
    const calls: ClientPromptRequest[] = [];
    const registry = createAutoResumeRegistry();
    registry.register(CONV, OWNER);
    const scheduler = createTimedScheduler();
    const dispatcher = createAutoResumeDispatcher({
      client: { session: { prompt: async (r) => { calls.push(r); return {}; } } },
      registry,
      buildPrompt: () => "continue",
      modelLookup: makeLookup({ providerID: "openai", modelID: "gpt-5.5" }),
      scheduler,
      quietWindowMs: 10,
    });

    await dispatcher.handle(EVENT);
    await scheduler.advanceBy(10);

    expect(calls).toHaveLength(1);
    expect(calls[0].body.model).toEqual({ providerID: "openai", modelID: "gpt-5.5" });
  });

  it("end-to-end: model null → NO prompt, NO upstream retry scheduled, only warn log", async () => {
    const calls: ClientPromptRequest[] = [];
    const registry = createAutoResumeRegistry();
    registry.register(CONV, OWNER);
    const scheduler = createTimedScheduler();
    const warnings: string[] = [];
    const original = console.warn;
    console.warn = (...args: unknown[]) => { warnings.push(args.map(String).join(" ")); };

    try {
      const dispatcher = createAutoResumeDispatcher({
        client: { session: { prompt: async (r) => { calls.push(r); return {}; } } },
        registry,
        buildPrompt: () => "continue",
        modelLookup: makeLookup(null),
        scheduler,
        quietWindowMs: 10,
      });

      await dispatcher.handle(EVENT);
      await scheduler.advanceBy(10 + WORKFLOW_CONTINUATION_RETRY_POLICY.intervalMs * 2);

      expect(calls).toHaveLength(0);
      expect(warnings.some((w) => w.toLowerCase().includes("model"))).toBe(true);
    } finally {
      console.warn = original;
    }
  });

  it("end-to-end: prompt failure with upstream_error retries with SAME model identity", async () => {
    const calls: ClientPromptRequest[] = [];
    const registry = createAutoResumeRegistry();
    registry.register(CONV, OWNER);
    const scheduler = createTimedScheduler();
    let count = 0;
    const dispatcher = createAutoResumeDispatcher({
      client: {
        session: {
          prompt: async (r) => {
            calls.push(r);
            count += 1;
            if (count === 1) throw new Error("upstream_error: Upstream request failed");
            return {};
          },
        },
      },
      registry,
      buildPrompt: () => "continue",
      modelLookup: makeLookup({ providerID: "openai", modelID: "gpt-5.5" }),
      scheduler,
      quietWindowMs: 10,
    });

    await dispatcher.handle(EVENT);
    await scheduler.advanceBy(10);
    await scheduler.advanceBy(WORKFLOW_CONTINUATION_RETRY_POLICY.intervalMs);

    expect(calls).toHaveLength(2);
    expect(calls[0].body.model).toEqual({ providerID: "openai", modelID: "gpt-5.5" });
    expect(calls[1].body.model).toEqual({ providerID: "openai", modelID: "gpt-5.5" });
  });
});
```

```typescript
// NO src/ CHANGES IN THIS TASK. Test file ONLY.
```

**Verify:** `bun test tests/octto/auto-resume/dispatcher-upstream-integration.test.ts`
**Commit:** `test(octto/auto-resume): integration tests for fail-closed same-model contract`

### Task 4.3: Promote design decisions to Project Memory

**File:** `thoughts/lifecycle/notes/2026-05-22-upstream-recovery-internal-retry-promote.md` (small markdown file recording the promote payload + entity_name; this file is the source pointer that `project_memory_promote` consumes via the `manual` source kind; alternative: the executor calls `project_memory_promote` directly without a file — both are acceptable, but recording the payload here gives reviewer evidence)
**Test:** none (this task is a manual `project_memory_promote` call; the markdown file records the decision text for evidence and reviewer traceability)
**Depends:** 2.1, 2.2, 3.1, 3.2, 3.3, 3.4 (must run last so promoted text reflects landed code + landed docs)
**Domain:** general
**Atlas-impact:** none (Atlas update is handled in Task 3.2; this task targets Project Memory which is a separate knowledge layer per AGENTS.md "Project Memory Active Maintenance")
**Review policy:** mandatory — Project Memory write of a non-trivial architecture decision (cross-model fallback is forbidden). A wrong or speculative promotion would mislead all future agents reading this entry. Per AGENTS.md, planner / executor is responsible for promoting; reviewer verifies the entry is well-scoped and source-pointed.
**Coupling surface:** Single markdown evidence file + one Project Memory `decision` entry under entity `upstream-recovery-internal-retry-contract` (or reuse the existing `upstream-retry-recovery-contract` entity surfaced by `project_memory_lookup`). Coupled to the design document (source pointer) and the landed code in Tasks 2.1 + 2.2.
**Reused wheels:** Reuses existing `project_memory_promote` tool, existing entity-name conventions from `project_memory_lookup` results. Reuses the design document as `source_kind=design` pointer.
**New wheel justification:** No new wheel. Manual promotion via the existing tool.

```markdown
<!-- thoughts/lifecycle/notes/2026-05-22-upstream-recovery-internal-retry-promote.md -->

# Project Memory promotion payload — issue #115

This file records the decision text and source pointers the executor MUST promote to Project Memory at the end of Batch 4. It exists for reviewer evidence and is referenced by the `source_kind=design` pointer on the promoted entries.

## Promotion call (executor runs this)

```text
project_memory_promote(
  markdown=`<see Decision block below>`,
  entity_name="upstream-recovery-internal-retry-contract",
  source_kind="design",
  pointer="design:thoughts/shared/designs/2026-05-22-upstream-recovery-internal-retry-design.md",
)
```

## Decision block (markdown to promote)

```markdown
## Decision: upstream recovery prefers OpenCode internal retry; fallback is same-model continuation only

For upstream/provider transient recovery in built-in Task / executor-direct continuation (`src/hooks/session-recovery.ts` upstream branch) and Octto auto-resume (`src/octto/auto-resume/dispatcher.ts`):

1. **Internal retry first.** The recovery adapter probes the OpenCode SDK for a caller-facing retry method (`client.session.retry`). When available, it is invoked and NO continuation prompt is sent. As of OpenCode SDK at issue #115 land time, the SDK exposes `RetryPart` and `SessionStatus.retry` only as runtime signals — there is no caller-facing retry method — so the probe reports `available: false` and the system degrades to step 2.

2. **Same-model continuation fallback.** When internal retry is unavailable, the adapter schedules a 30-second-delayed continuation prompt on the SAME session, carrying the ORIGINAL provider/model/agent. The prompt body uses the correct OpenCode SDK schema `body.model: { providerID, modelID }` (NOT top-level `providerID/modelID`, which was the bug fixed in issue #115).

3. **Fail closed when model unknown.** When the original provider/model cannot be resolved (session.error event without model metadata, session.messages returns no assistant entry, Octto OwnerModelLookup returns null), the recovery DOES NOT prompt the default model. It shows a "Recovery blocked: model unknown" toast (session-recovery) or logs a warn (Octto auto-resume), and the user must manually re-prompt with the correct model selected.

4. **No retry-budget change.** The 20×30s `WORKFLOW_CONTINUATION_RETRY_POLICY` baseline is preserved. The spawn_agent inner 45-second budget is preserved. Lifecycle git/GitHub recovery continues to use `config.lifecycle.*` and is forbidden from importing `@/workflow-retry/*`.

## Rationale

A gpt-5.5 conversation that hit `upstream_error: Upstream request failed` was being continued by Claude Opus 4.7 because the session-recovery hook passed `providerID`/`modelID` at the top level of `body` instead of inside `body.model`. OpenCode silently dropped the unknown fields and fell back to the agent's default model. This violated the user-visible commitment that recovery must not silently change the execution agent.

## Risk

If a future OpenCode SDK introduces a caller-facing `client.session.retry`, the probe will detect it and bypass continuation. If the new API has different semantics (e.g. it does NOT preserve model identity), the existing same-model continuation fallback remains a safer default; the probe can be tightened or temporarily disabled.

## Sources

- design:thoughts/shared/designs/2026-05-22-upstream-recovery-internal-retry-design.md
- plan:thoughts/shared/plans/2026-05-22-upstream-recovery-internal-retry.md
- code:src/workflow-retry/internal-retry-capability.ts
- code:src/workflow-retry/session-model-resolver.ts
- code:src/hooks/session-recovery.ts (upstream branch)
- code:src/octto/auto-resume/dispatcher.ts (dispatchBatch fail-closed)
- atlas:atlas/20-behavior/bounded-upstream-continuation-retry.md
- lifecycle:#115
```

## Executor instructions

After Tasks 2.1, 2.2, 3.1, 3.2, 3.3, 3.4 land green, the executor calls `project_memory_promote` exactly once with the markdown above. The returned entry id is recorded in the lifecycle ledger comment for traceability. If `project_memory_promote` is unavailable in the current session, the executor surfaces `Project Memory status: cannot-assess` in the terminal report and the user can manually run `/memory remember` later using this file as the canonical text.
```

```typescript
// NO CODE CHANGES IN THIS TASK. Markdown evidence file + one project_memory_promote call.
```

**Verify:** `cat thoughts/lifecycle/notes/2026-05-22-upstream-recovery-internal-retry-promote.md && echo "executor MUST run project_memory_promote per the file"`
**Commit:** `chore(memory): record upstream-recovery-internal-retry decision for project memory promote`
