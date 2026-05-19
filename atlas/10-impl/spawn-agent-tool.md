---
title: 子 Agent 派发工具
tags: [atlas, impl]
sources:
  - code:src/tools/spawn-agent/*
  - code:src/tools/resume-subagent.ts
  - code:src/agents/context-capsule/*
---
# 子 Agent 派发工具

`src/tools/spawn-agent/*` 与 `src/tools/resume-subagent.ts` 实现 coordinator 到 subagent 的并行派发、失败分类、session preservation 和恢复能力。

## 职责

- 支持一次请求派发多个 subagents，并以 all-settled 语义返回结果表。
- 对 transient、task error、blocked 和 hard failure 做分类。
- `spawn_agent` transient retry 由 `config.subagent.transientRetryBudgetMs` 约束累计预算；默认 45 秒，在下一次 sleep 或下一次 attempt 前检查 wall-clock elapsed，预算耗尽时停止继续累计 backoff。
- 为可恢复失败保留 `session_id`，供 `resume_subagent` 继续同一上下文。
- 限制 primary agent 的模型覆盖逃生口，避免任意 agent 滥用模型选择。
- `spawn-agent` runtime 只把父层传入的 `ContextCapsuleRef` 作为 prompt prefix 注入；v2 的 `conversation_anchor`、`dispatch_kind`、`generated_by`、`parent_capsule` 保持对工具透明，由 primary/coordinator 负责 find / freshness / build 周期。
- `config.subagent.capsuleWarmup.enabled` 打开时，parallel fan-out 可先执行一次可选 Context Capsule warmup：只发送 byte-identical capsule prefix + `Reply READY only.`，用于尝试预热 provider shared upstream prefix cache；默认关闭、失败 fail-open，且不会修改每个 subagent 的 prompt / `contextCapsule`。
- 可选的 Context Capsule warmup 只在 `config.subagent.capsuleWarmup.enabled` 开启且并行 fan-out 共享同一个安全、新鲜 capsule 时运行；它先发送 byte-identical capsule prefix + `Reply READY only.` 作为 provider prompt-cache 预热请求，不 fork live session、不复制 hidden KV cache，也不改变每个 subagent 的完整任务 prompt。
- warmup 是 fail-open 诊断层：disabled 默认不输出诊断；skipped / timeout / non-READY / provider error / partial capsule fan-out 都继续原有 `Promise.allSettled` fan-out，并只记录 `Capsule warmup: ...` metrics（`cached_tokens` 不可得时写 `unavailable`）。

## Retry budget 边界

45 秒预算只覆盖 micode-controlled `retryOnTransient` 外层 orchestration。它不会取消已经进入 `ctx.client.session.prompt(...)` 的 provider/internal in-flight wait；该层需要单独的 cancellation / timeout 设计。

## 与 workflow-retry 的边界

`spawn_agent` 的 45 秒 budget 是 coordinator → subagent 派发链路的 inner retry，只处理派发期间的 transient 分类和 same-session preservation。[[工作流 Continuation Retry]] 是 built-in Task / executor-direct continuation 与 Octto auto-resume 的 outer retry（20 × 30s），两者共享 upstream transient vocabulary，但预算、入口和安全边界相互独立。

## 链接

- [[子 Agent 失败与恢复漂移]] 记录恢复链路中的上下文漂移风险。
- [[工作流 Continuation Retry]] 记录 upstream continuation outer retry 与 spawn_agent 45 秒 inner retry 的分层边界。
- [[工作流 Agent]] 的 executor 和 atlas initializer 都依赖该工具实现并行。
- [[Context Capsule Warmup Before Fan-out]] 记录 warmup 的用户可见边界。
