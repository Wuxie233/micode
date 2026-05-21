---
title: Hooks 管线
tags: [atlas, impl]
sources:
  - code:src/hooks/index.ts
  - code:src/hooks/*
---
# Hooks 管线

`src/hooks/` 将上下文注入、ledger 加载、auto-compact、token truncation、file/fetch tracking、artifact indexing、constraint review、Atlas/Mindmodel 注入和 session recovery 包装为 OpenCode lifecycle hooks。

## 职责

- 在消息和工具输出路径上补充项目上下文，而不是让每个 agent 重复读取。
- 维护 `thoughts/` artifact 索引和文件操作记录。
- `session-recovery` hook 对 `session.error` / `message.updated` 中的 `upstream_error` / provider transient 走 [[工作流 Continuation Retry]]：先探测 `internal-retry-capability`，不可用时才进入 20 × 30s same-model continuation fallback。
- upstream fallback 会把 provider/model 写入 nested `body.model`；模型来自 hook hint 或 `session-model-resolver` 对 `session.messages` 的解析。解析失败时 fail closed / 失败关闭，不使用默认模型。
- 上述 upstream 分支与既有四类 protocol-error 立即恢复路径分离；protocol-error recovery 仍可 abort + resume，但 upstream retry 不跨模型、不跳过用户决策。
- 在 `Write` / `Edit` 后触发 mindmodel constraint review。
- 对大输出进行 token-aware truncation，降低上下文污染。

## 链接

- [[Artifact 索引]] 依赖 hook 捕捉写入事件。
- [[Mindmodel 约束执行]] 依赖 injector 与 constraint reviewer。
- [[工作流 Continuation Retry]] 依赖本管线中的 `session-recovery` upstream 分支接入 continuation card 自动恢复。
