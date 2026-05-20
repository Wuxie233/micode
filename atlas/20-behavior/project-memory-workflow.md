---
title: Project Memory 工作流
tags: [atlas, behavior]
sources:
  - code:src/project-memory/*
  - code:src/tools/project-memory/*
  - code:src/agents/project-memory-protocol.ts
  - code:AGENTS.md
---
# Project Memory 工作流

Project Memory 保存“为什么这么选、踩过什么坑、留下什么开放问题”，与描述当前结构的 Atlas 和描述代码写法的 Mindmodel 分工不同。

## 机制

- 非平凡任务开始前使用 `project_memory_lookup` 查询相关决策、教训和风险。
- ops / runbook 类任务（部署、重启、验证、配置微调、重复诊断）在 broad explore 前优先 `project_memory_lookup`，必要时按相关行为 / 决策 / 风险面补充 `atlas_lookup`；命中只作为 discovery hint / hypothesis，必须用最小现场复核（`safe_recheck`）确认后再行动。
- `executor-direct` 与 `investigator` 的 reuse-first preflight 不替代当前回合授权：destructive / restart / commit / push / deploy 仍需显式用户授权；mutation / reviewer 路径仍必须 targeted-read；失配时使用 `Project Memory observation: stale-suspected` 并回到 broad explore。
- coordinator agents 在语义 checkpoint 可用 `project_memory_promote` 写入 durable knowledge。
- leaf agents 不直接 promote 或 forget，只在终态报告里升级 observation。
- 写入时拒绝 secrets、credentials、raw chat transcripts 和未标注 speculation。
- `project_memory_health` 用于体检项目记忆状态。

## 链接

- [[Project Memory 存储]] 实现该行为。
