---
title: 工作流 Continuation Retry
tags: [atlas, impl]
sources:
  - code:src/workflow-retry/internal-retry-capability.ts
  - code:src/workflow-retry/session-model-resolver.ts
  - code:src/workflow-retry/*
  - code:src/hooks/session-recovery.ts
  - code:src/octto/auto-resume/dispatcher.ts
  - design:thoughts/shared/designs/2026-05-22-upstream-recovery-internal-retry-design.md
  - design:thoughts/shared/designs/2026-05-16-bounded-upstream-error-continuation-retry-design.md
---
# 工作流 Continuation Retry

`src/workflow-retry/*` 提供面向 hook-observable built-in Task / executor-direct continuation（经 `src/hooks/session-recovery.ts` 观测到 `session.error` 或 `message.updated` hook event）和 Octto answer→owner prompt 的 upstream/provider transient 恢复基础设施。恢复顺序是 internal retry first；当前 runtime 没有 plugin-callable retry method 时，才降级到 same-model continuation fallback。

## 职责

- 提供共享 predicate (`isRecoverableUpstreamError`)，识别可恢复 upstream/provider transient（`upstream_error: Upstream request failed`、stream `INTERNAL_ERROR` 等），排除 auth/quota/config/user-cancel/semantic 错误。
- 提供 bounded policy (`WORKFLOW_CONTINUATION_RETRY_POLICY`)：默认 maxAttempts = 20、intervalMs = 30_000。
- 提供 in-memory attempt registry (`createAttemptRegistry`)：dedup processing window + per-session attempt counter，session 删除时由 hook `cleanupSession` 清理。
- 提供 `internal-retry-capability`：探测未来可能存在的 `client.session.retry` caller-facing endpoint；若不可用，记录当前 SDK 只有 `RetryPart` / `SessionStatus.retry` runtime signal，并安全降级。
- 提供 `session-model-resolver`：从 `session.messages` / message history 的最近 assistant message 解析 `providerID` + `modelID`，并从最近 user message 解析 agent，供 same-model fallback 使用。
- 被 `src/hooks/session-recovery.ts` 的 upstream 分支和 `src/octto/auto-resume/dispatcher.ts` 的 catch 分支消费；built-in Task / executor-direct continuation 只覆盖可被 hook event 观测到的 upstream_error。
- fallback prompt 必须写入 nested `body.model`，不写旧式 `body.modelID`；无法解析 provider/model 时 fail closed / 失败关闭，不使用默认模型、不做 cross-model / 跨模型 continuation。

## 两层 retry 边界

- 本模块 = workflow continuation outer retry（20 × 30s，面向用户的 continuation 体验）。
- `src/tools/spawn-agent/retry.ts` + `config.subagent.transientRetryBudgetMs` = spawn_agent inner retry（≤ 2 次 / ≤ 45 秒，coordinator → subagent 派发链路）。
- 两者独立，参数不同；`tests/tools/spawn-agent/classify-no-regression.test.ts` 强制守护。

## 恢复顺序

1. `session-recovery` 收到 `session.error` / `message.updated` upstream_error 后先调用 `probeInternalRetryCapability`。
2. 若 `client.session.retry` 可用，直接执行 internal retry，并且同一 attempt 内不再 fall through 到 continuation prompt。
3. 若 internal retry 不可用，用 hook hint 或 `session-model-resolver` 解析 same-model continuation 所需模型。
4. 模型未知时 fail closed；模型已知时延迟 30 秒调用 `client.session.prompt({ body: { parts, model } })`，最多 20 次。
5. Octto auto-resume 没有内部 retry surface；它在 owner model unknown 时 fail closed，在 prompt upstream_error 时复用已解析 `body.model` 做 20 × 30s retry。

## 排除范围

- `src/lifecycle/**` 严禁导入本模块；`tests/lifecycle/workflow-retry-exclusion.test.ts` drift-guard 守护。
- `src/tools/resume-subagent.ts` 不被本模块影响；`tests/tools/resume-subagent-non-expansion.test.ts` drift-guard 守护。
- ordinary chat / `src/index.ts` prompt 路径不在范围。

## 链接

- [[子 Agent 派发工具]] 解释 spawn_agent 的 45 秒 inner retry。
- [[Hooks 管线]] 解释 session-recovery hook 的 upstream 分支位置。
- [[Octto 会话系统]] 解释 auto-resume dispatcher 的 bounded retry 接入点。
