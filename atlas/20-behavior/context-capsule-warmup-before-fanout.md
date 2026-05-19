---
title: Context Capsule fan-out 预热
tags: [atlas, behavior]
sources:
  - code:src/tools/spawn-agent/tool.ts
  - code:src/agents/context-capsule/warmup/*
  - code:src/agents/context-capsule-protocol.ts
  - code:AGENTS.md
  - thoughts:thoughts/shared/designs/2026-05-19-context-capsule-warmup-before-fanout-design.md
---
# Context Capsule fan-out 预热

Context Capsule warmup 是可选的 provider prompt-cache 预热机制：当 coordinator 通过 `spawn_agent` 发起较大 parallel fan-out，且所有任务共享同一个 fresh / safe capsule 时，runtime 可以先发送一次 byte-identical `<context-capsule>...</context-capsule>` prefix 加 `Reply READY only.`。

## 行为

- 默认关闭：`config.subagent.capsuleWarmup.enabled` 为 `false` 时，`spawn_agent` 输出和下游 prompt 保持现有 shared-prefix fan-out baseline。
- Warmup 不是 live session fork、不是 session-state clone，也不复制 hidden KV cache；每个 subagent 仍在独立 internal session 中接收完整任务 prompt。
- Warmup 只由 coordinator 的 `spawn_agent` parallel fan-out 路径触发；leaf agents 不直接触发。
- warmup disabled / skipped / timeout / non-READY / provider error / stale capsule / unsafe capsule 都 fail-open，继续原 fan-out，并在启用时用 `Capsule warmup: ...` / `Capsule warmup status:` 暴露 metrics。
- metrics 对 provider 未返回的 `cached_tokens` 写 `unavailable`，不伪造 `0`。

## 链接

- [[子 Agent 派发工具]] 记录 runtime 集成点。
- [[质量门禁]] 覆盖 typecheck、lint 与行为测试要求。
