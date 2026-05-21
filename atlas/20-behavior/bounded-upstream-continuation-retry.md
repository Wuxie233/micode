---
title: Upstream 恢复优先内部重试
tags: [atlas, behavior]
sources:
  - design:thoughts/shared/designs/2026-05-22-upstream-recovery-internal-retry-design.md
  - design:thoughts/shared/designs/2026-05-16-bounded-upstream-error-continuation-retry-design.md
  - code:src/workflow-retry/*
  - code:src/hooks/session-recovery.ts
  - code:src/octto/auto-resume/dispatcher.ts
---
# Upstream 恢复优先内部重试

## 用户可见行为

- 当可恢复 upstream/provider transient 故障（例如 `upstream_error: Upstream request failed`）通过 `session.error` 或 `message.updated` hook event 暴露给 `session-recovery` 时，系统先尝试 OpenCode runtime 暴露的 internal retry / 内部重试能力，而不是第一时间发一条新的 continuation prompt。
- 当前 SDK 只把 `RetryPart` / `SessionStatus.retry` 作为 runtime signal 暴露，没有 plugin-callable retry method；因此 `internal-retry-capability` 会明确降级到 same-model / 同模型 continuation fallback。
- same-model continuation fallback 必须携带 nested `body.model`（`providerID` + `modelID`），模型来源优先使用 hook payload hint；缺失时由 `session-model-resolver` 从 `session.messages` / 消息历史里的最近 assistant message 推断。
- 如果无法解析 provider/model，系统 fail closed / 失败关闭：不使用默认模型、不跨模型 / no cross-model continuation，只显示 blocked toast 或记录 warn，把决策交还用户。
- 有界次数保持不变：fallback continuation 仍按 20 × 30s 执行；20 次仍失败才以 `Upstream retry exhausted` toast / structured blocked 停止。
- Octto auto-resume 也必须 fail closed：owner session model 解析失败时拒绝发送 prompt；可恢复 upstream_error 只重发同一批 questionIds，并复用已解析出的 `body.model`。
- lifecycle git/GitHub push/merge/PR-check 不受 20×30s 影响；它们禁止导入 `@/workflow-retry/*`，沿用 lifecycle 自己的 recovery / backoff。
- `resume_subagent` 保持原语义：只恢复 preserved `spawn_agent` task_error / blocked session，不被扩展成通用 Task retry 或 workflow continuation retry 入口。

## 验收方式

- 模拟存在 `client.session.retry`：确认 `session-recovery` 优先调用 internal retry，不发 continuation prompt。
- 模拟没有 caller-facing retry method 且 `message.updated` 携带 provider/model/agent：确认 30 秒后 `client.session.prompt` 使用 nested `body.model`，且没有旧式 `body.modelID`。
- 模拟 `session.error` 没有 model hint：确认 `session-model-resolver` 从 `session.messages` 的最近 assistant message 解析 provider/model 后再继续。
- 模拟 provider/model 无法解析：确认 fail closed，不使用默认模型、不发 cross-model prompt。
- 模拟 Octto auto-resume prompt 的 recoverable upstream_error：确认 20 × 30s 有界重试、questionIds 不丢失、`body.model` 复用同一模型。
- grep `src/lifecycle/**` 与 `src/tools/resume-subagent.ts`，确认没有 `@/workflow-retry`、`internal-retry-capability` 或 `session-model-resolver` 导入。

## 排除范围

- 单次 ordinary chat 提问失败。
- `spawn_agent` 内层 45 秒 budget（保留不变）。
- lifecycle remote mutation / PR checks / merge recovery。
- 任何 pending user question / destructive confirm / semantic blocker 进行中的 session。
