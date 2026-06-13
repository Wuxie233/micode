---
date: 2026-05-16
topic: "cap-subagent-upstream-transient-retry-duration"
issue: 89
scope: spawn-agent
contract: none
---

# Cap Subagent Upstream Transient Retry Duration Implementation Plan

**Goal:** Add a 45 second elapsed wall-clock total budget to micode-controlled subagent upstream/transient retry without changing ordinary chat/provider or lifecycle retry/polling behavior.

**Architecture:** Keep the change inside the existing spawn-agent transient retry boundary. First prove whether the long “retry 7 / 127 seconds” style wait is owned by micode’s `retryOnTransient` orchestration; then add a budget-aware retry helper, wire the configured default into `spawn_agent`, and add regression tests proving lifecycle retry/polling remains independent.

**Design:** `thoughts/shared/designs/2026-05-16-cap-subagent-upstream-transient-retry-duration-design.md`

**Contract:** none

---

## 行为承诺映射

design.md `## Behavior` / `## 承诺清单 / Commitments` 段列出 9 条行为承诺：

- 承诺“最长等待语义采用 45 秒总预算，而不是继续依赖重试次数或递增 backoff” → 由 Batch 1 Task 1.1 增加配置默认值，Batch 1 Task 1.2 在 retry helper 内用 elapsed wall-clock total budget 实现并验证。
- 承诺“优先限制 micode 可控的 subagent / workflow transient retry；普通聊天/provider 内部策略不做无证据改动” → 由 Batch 0 Task 0.1 先定位证据；由 Batch 2 Task 2.1 只在 `spawn_agent` transient retry 调用处接入预算。
- 承诺“不改 lifecycle 等待：lifecycle push retry 与 PR check polling 保持现状” → 由 Batch 1 Task 1.1 保持 `config.lifecycle` 默认不变；由 Batch 2 Task 2.2 添加 lifecycle regression 测试验证。
- 承诺“达到预算后返回可理解、可恢复的失败，不进入无限等待，也不触发清理、重启或破坏性恢复” → 由 Batch 1 Task 1.2 返回 `budgetExhausted` 结构化标记，Batch 2 Task 2.1 把它映射为 `task_error` 可恢复输出并保持现有 session cleanup 边界。
- 承诺“upstream/transient retry 不再因为累计 backoff 让用户看到长时间滚雪球式等待” → 由 Batch 1 Task 1.2 在下一次 sleep/attempt 前检查剩余预算；由 Batch 2 Task 2.1 覆盖 spawn-agent 输出路径。
- 承诺“目标总预算为 45 秒；实现若发现单次 provider 内部等待无法安全中断，必须显式汇报边界，而不是假装已完全覆盖” → 由 Batch 0 Task 0.1 产出 evidence note；若证据显示归属不在 micode retry，executor 终态必须把该边界列为已知限制。
- 承诺“保留短暂抖动的自动恢复能力” → 由 Batch 1 Task 1.2 的 within-budget success test 验证仍会 sleep/retry；Batch 2 Task 2.1 验证短暂 transient 后成功仍为 success。
- 承诺“不自动重启 OpenCode” → 不需要 implementation task，因为本计划不包含 restart/deploy 操作；executor 终态需说明运行时是否需要用户自行部署/重启。
- Behavior“普通聊天和 lifecycle push/PR-check 等待不因本次改动被缩短” → 普通聊天不需要 task，因为本计划不触碰 `src/index.ts` / octto / hooks 的 `session.prompt` 调用；lifecycle 由 Batch 2 Task 2.2 验证。

**未对应任何 task 的行为**：无。普通聊天/provider 内部 retry 的硬中断只有在 Batch 0 Task 0.1 发现安全 scoped timeout/cancel 且属于同一 owner 时才允许新增后续计划；本计划默认不改该层。

---

## Review Policy

- **Reviewer mandatory:** Task 0.1（证据边界会决定是否能声称覆盖用户截图）、Task 1.1（config contract）、Task 1.2（concurrency/retry/error-handling branch）、Task 2.1（spawn-agent runtime/outcome mapping）、Task 2.2（lifecycle out-of-scope regression）。
- **Reviewer-skip eligible:** none — 本计划全部任务触及 retry/runtime/workflow 或其回归边界，不能跳过 reviewer。
- **Risk observations:** Discovery Swarm 的 owned-boundary、elapsed wall-clock budget、provider internal retry limitation、lifecycle retry out-of-scope、recoverable semantics 均已映射到具体任务；reviewer mandatory always wins.

---

## Dependency Graph

```
Batch 0 (parallel): 0.1 [evidence gate - no deps]
Batch 1 (parallel): 1.1, 1.2 [foundation - depends on evidence read but no code import between tasks]
Batch 2 (parallel): 2.1, 2.2 [integration/regression - 2.1 depends on 1.1 and 1.2; 2.2 depends on 1.1]
```

---

## Batch 0: Evidence Gate (parallel - 1 implementer)

This batch verifies ownership of the long retry symptom before implementation. It must not mutate production code.
Tasks: 0.1

### Task 0.1: Retry Ownership Evidence Note
**File:** `thoughts/shared/plans/2026-05-16-cap-subagent-upstream-transient-retry-duration-evidence.md`
**Test:** none
**Depends:** none
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — mandatory because this evidence gate determines whether the user-visible long retry symptom is actually owned by micode `spawn_agent` retry or by OpenCode/provider internals.

```markdown
# Cap Subagent Upstream Transient Retry Duration Evidence

## Scope

This note records whether the reported long retry symptom (for example, “retry 7 / 127 seconds” or “127 秒后 - 第 7 次”) is owned by micode-controlled `spawn_agent` retry orchestration or by an upstream OpenCode/provider layer.

## Evidence Checklist

- [ ] Searched micode source for the exact visible strings or close variants: `retry 7`, `127`, `temporarily unavailable`, `Upstream service temporarily unavailable`, `第 7 次`, `seconds`.
- [ ] Confirmed current micode-owned `spawn_agent` retry boundary is `src/tools/spawn-agent/retry.ts` called from `src/tools/spawn-agent/tool.ts`.
- [ ] Confirmed current micode-owned retry uses `config.subagent.transientRetries` and `config.subagent.transientBackoffMs`.
- [ ] Confirmed ordinary chat/provider prompt paths such as `src/index.ts`, `src/tools/octto/processor.ts`, `src/octto/auto-resume/dispatcher.ts`, and `src/hooks/session-recovery.ts` are not being modified by this issue.
- [ ] Confirmed lifecycle push retry / PR check polling paths remain under `src/lifecycle/commits.ts`, `src/lifecycle/merge.ts`, and `config.lifecycle` and are not part of the 45 second cap.

## Findings

### micode-owned evidence

- `src/tools/spawn-agent/tool.ts` calls `retryOnTransient(() => runAttempt(...), { retries: config.subagent.transientRetries, backoffMs: config.subagent.transientBackoffMs })`.
- `src/tools/spawn-agent/retry.ts` currently controls only retry count and per-retry sleep; it has no elapsed wall-clock budget.
- `src/utils/config.ts` currently defines `config.subagent.transientRetries` and `config.subagent.transientBackoffMs` near other subagent runtime settings.

### Screenshot/string ownership evidence

- Record the search result here. If the exact “retry 7 / 127 seconds” message or localized equivalent is not found in micode source, write: “No exact visible-string owner found in micode source; the screenshot may be emitted by OpenCode/provider internals.”
- If a source owner is found, record the exact file path and line number.

### Provider/internal limitation

- If the long wait occurs inside a single `ctx.client.session.prompt(...)` call and no safe scoped timeout/cancel API is found, write: “The 45 second cap applies before sleeps/next attempts in micode-controlled transient retry; it cannot safely interrupt one already in-flight provider/internal prompt wait without a separate cancellation design.”

## Implementation Gate Decision

- Default decision: proceed with the scoped micode-owned `spawn_agent` retry budget only.
- Do not modify ordinary chat/provider behavior unless this note records concrete evidence that the same owner is responsible and that a safe scoped timeout/cancel boundary exists.
- Do not modify lifecycle push retry or PR check polling.

## Commands / Searches Run

- Add the exact grep/glob/read commands or tool lookups used by the implementer.

## Executor Terminal Report Reminder

- If screenshot ownership is not micode-owned, terminal report must state the limitation: “本次 45 秒预算覆盖 micode-controlled `spawn_agent` transient retry；截图中的 provider/internal 单次等待若不经过该 helper，仍是已知限制。”
```

**Verify:** Read this evidence note and confirm it has a non-empty “Implementation Gate Decision” plus either an exact owner path or an explicit provider/internal limitation.
**Commit:** `docs(spawn-agent): record transient retry ownership evidence`

---

## Batch 1: Foundation (parallel - 2 implementers)

All tasks in this batch may run simultaneously after Batch 0 evidence is recorded. They touch independent files.
Tasks: 1.1, 1.2

### Task 1.1: Subagent Retry Budget Config
**File:** `src/utils/config.ts`
**Test:** `tests/utils/config.test.ts`
**Depends:** 0.1 (read evidence; do not proceed if evidence says a broader/provider-only change is required)
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — mandatory because this changes runtime retry configuration contract and must not alter lifecycle retry/polling defaults.

```typescript
import { describe, expect, it } from "bun:test";

// Add/adjust these assertions inside the existing tests/utils/config.test.ts file.
// Keep all existing imports and tests. The snippets below are complete replacements
// for the affected assertions only.

describe("issue workflow config", () => {
  it("should have lifecycle defaults", async () => {
    const { config } = await import("../../src/utils/config");

    expect(config.lifecycle).toEqual({
      autoPush: true,
      mergeStrategy: "auto",
      failedSessionTtlHours: 24,
      pushRetryBackoffMs: 5000,
      prCheckTimeoutMs: 600_000,
      postPrSummaryComment: false,
      lifecycleDir: "thoughts/lifecycle",
      journalSuffix: ".journal.jsonl",
      leaseSuffix: ".lease.json",
      leaseTtlMs: 600_000,
      leaseHeartbeatMs: 60_000,
    });
  });

  it("should have subagent defaults", async () => {
    const { config } = await import("../../src/utils/config");

    expect(config.subagent).toEqual({
      transientRetries: 2,
      transientBackoffMs: [5000, 15000],
      transientRetryBudgetMs: 45_000,
      maxResumesPerSession: 3,
      failedSessionTtlHours: 24,
      resumeSweepIntervalMs: 600_000,
      spawnRegistryRunningTtlMs: 3_600_000,
      markerVerification: {
        enabled: true,
        timeoutMs: 15_000,
        maxOutputChars: 4000,
      },
      generationFence: {
        enabled: true,
      },
      diagnostics: {
        logEvents: true,
        includeInOutput: true,
      },
      readGuard: {
        maxExtraReads: 2,
        backoffMs: [200, 500],
      },
    });
  });
});

describe("subagent spawn-registry, verifier, fence config", () => {
  it("preserves prior keys without modification", () => {
    expect(config.subagent.maxResumesPerSession).toBe(3);
    expect(config.subagent.failedSessionTtlHours).toBe(24);
    expect(config.subagent.transientRetries).toBe(2);
    expect(config.subagent.transientRetryBudgetMs).toBe(45_000);
  });
});
```

```typescript
// src/utils/config.ts
// Add this constant near the existing SUBAGENT_TRANSIENT_BACKOFF_* constants.
const SUBAGENT_TRANSIENT_RETRY_BUDGET_MS = 45_000;

// Add this field inside config.subagent, immediately after transientBackoffMs.
transientRetryBudgetMs: SUBAGENT_TRANSIENT_RETRY_BUDGET_MS,
```

**Implementation notes:** Keep `config.lifecycle.pushRetryBackoffMs` and `config.lifecycle.prCheckTimeoutMs` exactly unchanged. Design requires a 45 second total budget; implementing it as `config.subagent.transientRetryBudgetMs = 45_000` because it keeps the budget scoped to subagent retry and avoids provider-wide behavior changes.
**Verify:** `bun test tests/utils/config.test.ts`
**Commit:** `feat(spawn-agent): add subagent retry budget config`

### Task 1.2: Budget-Aware Transient Retry Helper
**File:** `src/tools/spawn-agent/retry.ts`
**Test:** `tests/tools/spawn-agent/retry.test.ts`
**Depends:** 0.1 (read evidence; helper remains scoped to spawn-agent retry)
**Domain:** general
**Atlas-impact:** layer-update
**Review policy:** mandatory — mandatory because this changes concurrency/retry/error-handling behavior and the budget-exhausted outcome semantics.

```typescript
import { describe, expect, it } from "bun:test";

import { INTERNAL_CLASSES, type InternalClass } from "../../../src/tools/spawn-agent/classify";
import { retryOnTransient } from "../../../src/tools/spawn-agent/retry";

interface AttemptOutcome<T> {
  readonly class: InternalClass;
  readonly value: T;
}

const FIRST_DELAY_MS = 10;
const SECOND_DELAY_MS = 20;
const CLAMPED_DELAY_MS = 30;
const TWO_RETRIES = 2;
const THREE_RETRIES = 3;
const TRANSIENT_VALUE = "transient";
const FIRST_TRANSIENT_VALUE = "first transient";
const SECOND_TRANSIENT_VALUE = "second transient";
const FINAL_TRANSIENT_VALUE = "final transient";
const SUCCESS_VALUE = "success";
const BUDGET_MS = 45;

function createAttempt<T>(outcomes: readonly AttemptOutcome<T>[]): () => Promise<AttemptOutcome<T>> {
  let index = 0;

  return async (): Promise<AttemptOutcome<T>> => {
    const outcome = outcomes[Math.min(index, outcomes.length - 1)];
    index += 1;
    return outcome;
  };
}

function createSleep(delays: number[]): (ms: number) => Promise<void> {
  return async (ms: number): Promise<void> => {
    delays.push(ms);
  };
}

function createClock(values: readonly number[]): () => number {
  let index = 0;
  return (): number => {
    const value = values[Math.min(index, values.length - 1)];
    index += 1;
    return value;
  };
}

describe("spawn-agent transient retry", () => {
  it("retries transient outcomes until success and reports used retries", async () => {
    const delays: number[] = [];
    const attempt = createAttempt([
      { class: INTERNAL_CLASSES.TRANSIENT, value: TRANSIENT_VALUE },
      { class: INTERNAL_CLASSES.TRANSIENT, value: TRANSIENT_VALUE },
      { class: INTERNAL_CLASSES.SUCCESS, value: SUCCESS_VALUE },
    ]);

    const outcome = await retryOnTransient(attempt, {
      retries: TWO_RETRIES,
      backoffMs: [FIRST_DELAY_MS, SECOND_DELAY_MS],
      sleep: createSleep(delays),
    });

    expect(outcome).toEqual({
      class: INTERNAL_CLASSES.SUCCESS,
      value: SUCCESS_VALUE,
      retries: TWO_RETRIES,
      budgetExhausted: false,
    });
    expect(delays).toEqual([FIRST_DELAY_MS, SECOND_DELAY_MS]);
  });

  it("returns the last transient outcome when retries are exhausted", async () => {
    const delays: number[] = [];
    const attempt = createAttempt([
      { class: INTERNAL_CLASSES.TRANSIENT, value: FIRST_TRANSIENT_VALUE },
      { class: INTERNAL_CLASSES.TRANSIENT, value: SECOND_TRANSIENT_VALUE },
      { class: INTERNAL_CLASSES.TRANSIENT, value: FINAL_TRANSIENT_VALUE },
    ]);

    const outcome = await retryOnTransient(attempt, {
      retries: TWO_RETRIES,
      backoffMs: [FIRST_DELAY_MS, SECOND_DELAY_MS],
      sleep: createSleep(delays),
    });

    expect(outcome).toEqual({
      class: INTERNAL_CLASSES.TRANSIENT,
      value: FINAL_TRANSIENT_VALUE,
      retries: TWO_RETRIES,
      budgetExhausted: false,
    });
    expect(delays).toEqual([FIRST_DELAY_MS, SECOND_DELAY_MS]);
  });

  it("clamps backoff delays to the last configured entry", async () => {
    const delays: number[] = [];
    const attempt = createAttempt([
      { class: INTERNAL_CLASSES.TRANSIENT, value: TRANSIENT_VALUE },
      { class: INTERNAL_CLASSES.TRANSIENT, value: TRANSIENT_VALUE },
      { class: INTERNAL_CLASSES.TRANSIENT, value: TRANSIENT_VALUE },
      { class: INTERNAL_CLASSES.SUCCESS, value: SUCCESS_VALUE },
    ]);

    const outcome = await retryOnTransient(attempt, {
      retries: THREE_RETRIES,
      backoffMs: [CLAMPED_DELAY_MS],
      sleep: createSleep(delays),
    });

    expect(outcome).toEqual({
      class: INTERNAL_CLASSES.SUCCESS,
      value: SUCCESS_VALUE,
      retries: THREE_RETRIES,
      budgetExhausted: false,
    });
    expect(delays).toEqual([CLAMPED_DELAY_MS, CLAMPED_DELAY_MS, CLAMPED_DELAY_MS]);
  });

  it("does not sleep when the next delay would exceed the elapsed retry budget", async () => {
    const delays: number[] = [];
    const attempt = createAttempt([{ class: INTERNAL_CLASSES.TRANSIENT, value: TRANSIENT_VALUE }]);

    const outcome = await retryOnTransient(attempt, {
      retries: THREE_RETRIES,
      backoffMs: [50],
      retryBudgetMs: BUDGET_MS,
      now: createClock([0, 0]),
      sleep: createSleep(delays),
    });

    expect(outcome).toEqual({
      class: INTERNAL_CLASSES.TRANSIENT,
      value: TRANSIENT_VALUE,
      retries: 0,
      budgetExhausted: true,
    });
    expect(delays).toEqual([]);
  });

  it("stops before the next attempt when elapsed wall-clock budget is exhausted after sleep", async () => {
    const delays: number[] = [];
    const attempt = createAttempt([
      { class: INTERNAL_CLASSES.TRANSIENT, value: FIRST_TRANSIENT_VALUE },
      { class: INTERNAL_CLASSES.TRANSIENT, value: SECOND_TRANSIENT_VALUE },
    ]);

    const outcome = await retryOnTransient(attempt, {
      retries: THREE_RETRIES,
      backoffMs: [10, 10],
      retryBudgetMs: BUDGET_MS,
      now: createClock([0, 0, 50]),
      sleep: createSleep(delays),
    });

    expect(outcome).toEqual({
      class: INTERNAL_CLASSES.TRANSIENT,
      value: FIRST_TRANSIENT_VALUE,
      retries: 1,
      budgetExhausted: true,
    });
    expect(delays).toEqual([10]);
  });

  it("keeps short transient recovery when remaining budget is sufficient", async () => {
    const delays: number[] = [];
    const attempt = createAttempt([
      { class: INTERNAL_CLASSES.TRANSIENT, value: TRANSIENT_VALUE },
      { class: INTERNAL_CLASSES.SUCCESS, value: SUCCESS_VALUE },
    ]);

    const outcome = await retryOnTransient(attempt, {
      retries: THREE_RETRIES,
      backoffMs: [10],
      retryBudgetMs: BUDGET_MS,
      now: createClock([0, 0, 10]),
      sleep: createSleep(delays),
    });

    expect(outcome).toEqual({
      class: INTERNAL_CLASSES.SUCCESS,
      value: SUCCESS_VALUE,
      retries: 1,
      budgetExhausted: false,
    });
    expect(delays).toEqual([10]);
  });
});
```

```typescript
import { INTERNAL_CLASSES, type InternalClass } from "./classify";

export interface RetryOptions {
  readonly retries: number;
  readonly backoffMs: readonly number[];
  readonly retryBudgetMs?: number;
  readonly sleep?: (ms: number) => Promise<void>;
  readonly now?: () => number;
}

const EMPTY_BACKOFF_DELAY_MS = 0;
const INITIAL_RETRIES = 0;
const RETRY_INCREMENT = 1;
const NO_RETRY_BUDGET = Number.POSITIVE_INFINITY;

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(() => {
      resolve();
    }, ms);
  });
}

function defaultNow(): number {
  return Date.now();
}

function getBackoffDelay(backoffMs: readonly number[], retries: number): number {
  if (backoffMs.length === 0) {
    return EMPTY_BACKOFF_DELAY_MS;
  }
  const index = Math.min(retries, backoffMs.length - RETRY_INCREMENT);
  return backoffMs[index] ?? EMPTY_BACKOFF_DELAY_MS;
}

function shouldRetry(outcome: InternalClass, retries: number, limit: number): boolean {
  return outcome === INTERNAL_CLASSES.TRANSIENT && retries < limit;
}

function resolveBudget(options: RetryOptions): number {
  if (options.retryBudgetMs === undefined) return NO_RETRY_BUDGET;
  if (!Number.isFinite(options.retryBudgetMs)) return NO_RETRY_BUDGET;
  return Math.max(0, options.retryBudgetMs);
}

function elapsedMs(startedAt: number, now: () => number): number {
  return Math.max(0, now() - startedAt);
}

function hasBudgetForDelay(startedAt: number, now: () => number, budgetMs: number, delayMs: number): boolean {
  return elapsedMs(startedAt, now) + delayMs <= budgetMs;
}

function hasBudgetRemaining(startedAt: number, now: () => number, budgetMs: number): boolean {
  return elapsedMs(startedAt, now) < budgetMs;
}

export async function retryOnTransient<T>(
  attempt: () => Promise<{ readonly class: InternalClass; readonly value: T }>,
  options: RetryOptions,
): Promise<{
  readonly class: InternalClass;
  readonly value: T;
  readonly retries: number;
  readonly budgetExhausted: boolean;
}> {
  const sleep = options.sleep ?? defaultSleep;
  const now = options.now ?? defaultNow;
  const startedAt = now();
  const budgetMs = resolveBudget(options);
  let retries = INITIAL_RETRIES;
  let outcome = await attempt();
  let budgetExhausted = false;

  while (shouldRetry(outcome.class, retries, options.retries)) {
    const delay = getBackoffDelay(options.backoffMs, retries);
    if (!hasBudgetForDelay(startedAt, now, budgetMs, delay)) {
      budgetExhausted = true;
      break;
    }

    await sleep(delay);
    retries += RETRY_INCREMENT;

    if (!hasBudgetRemaining(startedAt, now, budgetMs)) {
      budgetExhausted = true;
      break;
    }

    outcome = await attempt();
  }

  return { ...outcome, retries, budgetExhausted };
}
```

**Implementation notes:** Design requires elapsed wall-clock budget. Implementing `now?: () => number` and `retryBudgetMs?: number` as injectable options because existing tests already inject `sleep`, and fake time avoids slow tests. The helper intentionally does not cancel an already-running `attempt()`; it only stops before sleeps or next attempts to avoid orphaning provider work.
**Verify:** `bun test tests/tools/spawn-agent/retry.test.ts`
**Commit:** `feat(spawn-agent): enforce elapsed transient retry budget`

---

## Batch 2: Integration and Regression (parallel - 2 implementers)

These tasks depend on Batch 1 completing. They may run in parallel with each other after their dependencies are met.
Tasks: 2.1, 2.2

### Task 2.1: Wire Retry Budget into Spawn-Agent Outcome Mapping
**File:** `src/tools/spawn-agent/tool.ts`
**Test:** `tests/tools/spawn-agent.test.ts`
**Depends:** 1.1, 1.2
**Domain:** backend
**Atlas-impact:** layer-update
**Review policy:** mandatory — mandatory because this changes spawn-agent runtime retry/error-handling behavior and must preserve resumable/task_error semantics.

```typescript
// Add these imports at the top of tests/tools/spawn-agent.test.ts.
import { INTERNAL_CLASSES } from "../../src/tools/spawn-agent/classify";
import type { SpawnAgentToolOptions } from "../../src/tools/spawn-agent";

// Add these helpers near callExecute in tests/tools/spawn-agent.test.ts.
type ToolExecuteContext = Parameters<ReturnType<typeof createSpawnAgentTool>["execute"]>[1];

const callExecuteWithContext = async (
  toolDef: ReturnType<typeof createSpawnAgentTool>,
  args: unknown,
  ctx: ToolExecuteContext,
): Promise<string> => {
  const exec = toolDef.execute.bind(toolDef) as unknown as ExecuteSignature;
  return exec(args, ctx);
};

// Add this describe block inside describe("createSpawnAgentTool execute", ...), after accepted shapes.
describe("transient retry budget", () => {
  it("maps transient retry budget exhaustion to recoverable task_error output", async () => {
    const sleepCalls: number[] = [];
    const metadataTitles: string[] = [];
    const options: SpawnAgentToolOptions = {
      executeAgentSession: async () => {
        throw Object.assign(new Error("Upstream service temporarily unavailable"), { status: 503 });
      },
      retrySleep: async (ms) => {
        sleepCalls.push(ms);
      },
      retryNow: (() => {
        const values = [0, 0, 46_000];
        let index = 0;
        return () => {
          const value = values[Math.min(index, values.length - 1)];
          index += 1;
          return value;
        };
      })(),
    };
    toolDef = createSpawnAgentTool(fake.ctx, options);

    const output = await callExecuteWithContext(toolDef, { agents: [taskA] }, {
      metadata: ({ title }) => {
        if (title) metadataTitles.push(title);
      },
    } as ToolExecuteContext);

    expect(output).toContain("**Outcome**: task_error");
    expect(output).toContain("Transient retry budget exhausted after 45.0s");
    expect(output).toContain("Upstream service temporarily unavailable");
    expect(output).toContain("resume or retry later");
    expect(output).toContain("budget_exhausted=true");
    expect(output).toContain("transient_budget_ms=45000");
    expect(sleepCalls).toEqual([5000]);
    expect(metadataTitles.some((title) => title.includes("retry budget exhausted"))).toBe(true);
  });

  it("preserves successful recovery inside the transient retry budget", async () => {
    const sleepCalls: number[] = [];
    let attempts = 0;
    const options: SpawnAgentToolOptions = {
      executeAgentSession: async () => {
        attempts += 1;
        if (attempts === 1) {
          throw Object.assign(new Error("Upstream service temporarily unavailable"), { status: 503 });
        }
        return { sessionId: "sess-success", output: "subagent recovered" };
      },
      retrySleep: async (ms) => {
        sleepCalls.push(ms);
      },
      retryNow: (() => {
        const values = [0, 0, 5_000, 5_000];
        let index = 0;
        return () => {
          const value = values[Math.min(index, values.length - 1)];
          index += 1;
          return value;
        };
      })(),
    };
    toolDef = createSpawnAgentTool(fake.ctx, options);

    const output = await callExecute(toolDef, { agents: [taskA] });

    expect(output).toContain("### Result");
    expect(output).toContain("subagent recovered");
    expect(output).not.toContain("budget exhausted");
    expect(attempts).toBe(2);
    expect(sleepCalls).toEqual([5000]);
  });
});
```

```typescript
// src/tools/spawn-agent/tool.ts
// Add retry test injection fields to SpawnAgentToolOptions.
export interface SpawnAgentToolOptions {
  readonly registry: PreservedRegistry;
  readonly spawnRegistry?: SpawnSessionRegistry;
  readonly verifier?: (input: VerifyMarkerInput) => Promise<VerifierResult | null>;
  readonly executeAgentSession?: ExecuteAgentSession;
  readonly availableModels?: ReadonlySet<string>;
  readonly retrySleep?: (ms: number) => Promise<void>;
  readonly retryNow?: () => number;
}

const TRANSIENT_RETRY_BUDGET_EXHAUSTED = "transient retry budget exhausted";

function formatSeconds(ms: number): string {
  return `${(ms / MS_PER_SECOND).toFixed(1)}s`;
}

function createTransientBudgetExhaustedAttempt(settled: SettledAttempt): SettledAttempt {
  return {
    ...settled,
    class: INTERNAL_CLASSES.TASK_ERROR,
    value: {
      ...settled.value,
      classification: {
        class: INTERNAL_CLASSES.TASK_ERROR,
        reason: TRANSIENT_RETRY_BUDGET_EXHAUSTED,
        ambiguousKind: INTERNAL_CLASSES.TASK_ERROR,
      },
      error: `Transient retry budget exhausted after ${formatSeconds(
        config.subagent.transientRetryBudgetMs,
      )}; last transient error: ${settled.value.error ?? settled.value.classification.reason}. The subagent did not complete, but this is recoverable: resume or retry later.`,
    },
  };
}

function normalizeBudgetExhaustion(settled: SettledAttempt): SettledAttempt {
  if (!settled.budgetExhausted) return settled;
  if (settled.class !== INTERNAL_CLASSES.TRANSIENT) return settled;
  return createTransientBudgetExhaustedAttempt(settled);
}

function buildClassifierField(settled: SettledAttempt): string {
  const retries = settled.retries > 0 ? ` retries=${settled.retries}` : "";
  const budget = settled.budgetExhausted
    ? ` budget_exhausted=true transient_budget_ms=${config.subagent.transientRetryBudgetMs}`
    : "";
  return `${settled.class}: ${settled.value.classification.reason}${retries}${budget}`;
}

async function runSpawnAttempt(
  ctx: PluginInput,
  task: AgentTask,
  options: ResolvedSpawnAgentToolOptions,
  ownerSessionId: string,
  identity: TaskIdentity,
): Promise<SettledAttempt> {
  let registeredSessionId: string | null = null;
  const onCreated = (sessionId: string): void => {
    if (registeredSessionId === sessionId) return;
    registerRunning(options.spawnRegistry, task, sessionId, ownerSessionId, identity);
    registeredSessionId = sessionId;
  };
  const onTransientSession = (sessionId: string): void => {
    options.spawnRegistry.complete(sessionId);
    if (registeredSessionId === sessionId) registeredSessionId = null;
  };
  const available = options.availableModels ?? EMPTY_MODELS;
  const runSession =
    options.executeAgentSession ??
    ((c: PluginInput, t: AgentTask) => executeAgentSessionWith(c, t, available, ownerSessionId, onCreated));
  const settled = await retryOnTransient(() => runAttempt(ctx, task, runSession, onTransientSession), {
    retries: config.subagent.transientRetries,
    backoffMs: config.subagent.transientBackoffMs,
    retryBudgetMs: config.subagent.transientRetryBudgetMs,
    sleep: options.retrySleep,
    now: options.retryNow,
  });
  if (settled.value.sessionId !== null && registeredSessionId !== settled.value.sessionId)
    onCreated(settled.value.sessionId);
  return normalizeBudgetExhaustion(settled);
}

// In runAgent, after runSpawnAttempt returns and before finalizeSettled, add metadata for budget exhaustion.
const settled = await runSpawnAttempt(ctx, task, options, parentSessionId, identity);
if (settled.budgetExhausted) updateProgress(toolCtx, progress, `${task.agent} retry budget exhausted`);
const elapsedMs = Date.now() - started;
```

**Implementation notes:** Keep `SPAWN_OUTCOMES` unchanged. Budget exhaustion should surface as `task_error` because existing coordinator/resume semantics already treat `task_error` as recoverable when a preserved session boundary exists. Do not call lifecycle recovery or restart. Do not delete any non-transient preserved sessions beyond existing cleanup paths.
**Verify:** `bun test tests/tools/spawn-agent.test.ts tests/tools/spawn-agent/retry.test.ts`
**Commit:** `feat(spawn-agent): map transient retry budget exhaustion`

### Task 2.2: Lifecycle Retry and PR Polling Regression Guard
**File:** `tests/lifecycle/merge.test.ts`
**Test:** `tests/lifecycle/merge.test.ts`
**Depends:** 1.1
**Domain:** backend
**Atlas-impact:** none
**Review policy:** mandatory — mandatory because the design explicitly requires lifecycle push retry and PR check polling to remain out of scope.

```typescript
// Add this import to tests/lifecycle/merge.test.ts.
import { config } from "@/utils/config";

// Add these tests near the existing PR_CHECK_POLL_MS describe block.
describe("lifecycle retry scope regression", () => {
  it("keeps PR check polling timeout independent from the subagent transient retry budget", async () => {
    expect(config.lifecycle.prCheckTimeoutMs).toBe(600_000);
    expect(config.lifecycle.prCheckTimeoutMs).toBeGreaterThan(config.subagent.transientRetryBudgetMs);
  });

  it("does not cap PR check polling at the subagent retry budget", async () => {
    const sleepCalls: number[] = [];
    const runner = createRunner({
      gh: [
        createPrView(),
        createRun(JSON.stringify([{ state: "PENDING", name: "ci" }])),
        createRun(JSON.stringify([{ state: "SUCCESS", name: "ci" }])),
        createRun(),
      ],
    });

    const outcome = await finishLifecycle(runner, {
      cwd: CWD,
      branch: BRANCH,
      worktree: WORKTREE,
      mergeStrategy: "pr",
      waitForChecks: true,
      baseBranch: "main",
      sleep: async (ms) => {
        sleepCalls.push(ms);
      },
    });

    expect(outcome.merged).toBe(true);
    expect(sleepCalls).toEqual([PR_CHECK_POLL_MS]);
    expect(PR_CHECK_POLL_MS).not.toBe(config.subagent.transientRetryBudgetMs);
  });
});
```

```typescript
// No production implementation in this file. This is a regression-only task.
```

**Implementation notes:** This task intentionally modifies only lifecycle tests. Lifecycle commit push retry is already guarded in `tests/lifecycle/commits.test.ts` by `expect(sleep).toHaveBeenCalledWith(config.lifecycle.pushRetryBackoffMs)`. Do not change `src/lifecycle/commits.ts`, `src/lifecycle/merge.ts`, or `config.lifecycle` as part of this issue.
**Verify:** `bun test tests/lifecycle/merge.test.ts tests/lifecycle/commits.test.ts`
**Commit:** `test(lifecycle): guard retry polling budget independence`
