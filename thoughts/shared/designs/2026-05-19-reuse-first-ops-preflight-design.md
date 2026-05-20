---
date: 2026-05-19
topic: "Reuse-first ops preflight for executor-direct and investigator"
status: validated
---

## 承诺清单 / Commitments

> 用户原话节选：
> - "明确的东西就沉淀下来记录下来啊 然后优先看本地记录有没有相关的记录 有的话就直接复用本地事实"
> - "风险点可能是事实偏移 收益是效率提高和成本降低"

本轮承诺：

- 把明确的 ops 结论沉淀到 Project Memory / Atlas，让后续同类任务先查再行动，不再每次重新探索一遍。
- 不新建第四层知识库；继续用 Project Memory + Atlas + Context Capsule + Mindmodel。
- 不破坏 mutation / reviewer 的 targeted-read 安全线。
- 不自动把 raw 日志 / secrets 写进 Project Memory。
- Lookup 命中只是 discovery hint，仍需现场最小复核才能动手。
- 失配时复用既有词汇：`Project Memory observation: stale-suspected` / `Brief mismatch` / `Atlas observation: stale-detected`。

## Problem Statement

实际痛点：同一对话里、或不同对话里，遇到相似 ops 任务时，子代理仍然广泛 read/grep 文件、日志、配置，把已经在历史里被确认过的事实又走一遍。

典型案例：

- 第一次：明确诊断 selector 登录失败，root cause 是 `IllegalArgumentException: The name of the profile contains invalid characters`，修复 `unsupported-settings.perform-username-validation=false` 后重启 selector。
- 之后：beta gate 部署后又出 `failed to verify username`，父 agent 在 prompt 里已经写了 "Earlier fix found root cause..."，但子代理 (executor-direct / investigator) 仍然广读 Paper config / selector log。
- 跨对话再出类似问题：再次重复探索。

这并不是 capsule 机制不存在，而是 **ops 路径 (executor-direct / investigator) 没有 reuse-first preflight**。  
Project Memory / Atlas 里即使有相关结论，prompt 也不要求他们先查。

## Constraints

- workflow-sensitive：改 agent prompt contract / 协议块 / mirror，必须走 lifecycle + planner + executor。
- 不允许新增知识层；只能扩展 Project Memory / Atlas / Context Capsule 协议的使用方式。
- 不允许放松：
  - implementer 的 mutation-target targeted-read
  - reviewer 的 changed-file targeted-read
  - executor-direct 的 execution envelope / verification / destructive op 用户确认
- 不允许自动 persist raw 日志、secrets、credentials、private URL / UUID / IP。
- 不强制 Project Memory 新 schema：`applies_when` / `evidence_pointer` / `safe_recheck_command` / `invalidation_triggers` / `last_verified_at` 是 prose guidance，不做 schema 校验。
- 不允许让 leaf agent 默认主动 lookup PM / Atlas（仍然 brief-first，只允许 fallback）。
- 不允许声称 session fork / 上下文克隆等不存在的能力。

## Approach

把 reuse-first 落在 **coordinator 与 ops 直达 / 诊断入口**，不下沉到 leaf。

边界规则：

- **coordinator reuse-first**：brainstormer / commander / octto / planner / executor 非平凡任务前查 Project Memory + Atlas。
- **executor-direct ops reuse-first**：作为 ops 最常见入口，必须在 envelope 之后、broad explore 之前调用 `project_memory_lookup`（必要时 `atlas_lookup`）。
- **investigator lookup-first**：诊断流程先 lookup 同症状 / 服务 / 错误码 / 文件路径，再决定是否广 grep。
- **leaf brief-first**：implementer-* / reviewer 默认信任父层 brief，不做主动 lookup，只在 brief 缺失或与代码冲突时 fallback。
- **mutation / reviewer verify-first**：lookup 命中 ≠ 跳过 targeted-read；命中只是 discovery hint。

可观察行为：

- ops 重复任务在终态报告中明确 “复用了哪些本地事实 / 跳过哪些重复探索 / 还做了哪些 targeted 复核”。
- 失配走 stale-suspected / Brief mismatch / Atlas observation: stale-detected 词汇，不静默走旧 fact。

## Architecture

不引入新模块。改动集中在三类资产：

1. **Agent prompt 文件**
   - `src/agents/executor-direct.ts`：加入 `<reuse-first-ops-preflight>` 块。
   - `src/agents/investigator.ts`：加入 `<lookup-first-diagnosis>` 块。
2. **协议块**
   - `src/agents/project-memory-protocol.ts`：补 Read 步关于 ops/runbook 复用的语义，并列出 ops 条目建议字段。
   - `src/agents/atlas-mental-model.ts`：Read 步对 ops 触发点的提示。
3. **AGENTS.md 镜像**：保持中文镜像同步说明，但不引入新的 byte-identical 镜像。

测试与漂移守护：

- `tests/agents/executor-direct-reuse-first-ops.test.ts`：grep-guard 关键词。
- `tests/agents/investigator-reuse-first-ops.test.ts`：grep-guard 关键词。
- 复用既有：`tests/agents/leaf-no-knowledge-write.test.ts`、`tests/agents/agent-prompt-capsule-coverage.test.ts`、`tests/agents/context-capsule-drift-guard.test.ts`。

## Components

### executor-direct reuse-first preflight

- prompt 增加显式步骤：在 Execution Envelope 之后、broad file/log read 之前：
  - 调 `project_memory_lookup(topic, type?)`，topic 至少包含错误码 / 服务名 / 关键路径关键词。
  - 命中相关 decision / lesson / risk / runbook 时，**当作 discovery hint**：直接执行 "safe_recheck" 性质的现场最小复核命令，再决定是否要 broad explore。
  - 仍要遵守：
    - destructive / restart 类操作必须用户已显式授权
    - secrets / IP / UUID / raw log 不能出现在终态汇报
    - execution envelope / verification 必须照常输出

### investigator lookup-first diagnosis

- prompt 增加显式步骤：在 hypothesis / broad grep 之前：
  - 调 `project_memory_lookup` 查相同症状 / 服务 / 错误码 / 文件路径 / 早期修复记录。
  - 调 `atlas_lookup` 当问题触及行为节点 / 风险节点。
  - 命中作为 hypothesis，再用当前证据复核；不命中或冲突时 fallback broad explore，并显式标注 `Project Memory observation: stale-suspected`。
- 仍要遵守：read-only / 不动文件 / 输出 confirmed facts、likely cause、uncertainty、escalation。

### Project Memory ops prose guidance

- 在 Project Memory 协议 Read 段补一段：
  - ops/runbook 类 entry 建议在正文里写明 `applies_when` / `evidence_pointer` / `safe_recheck_command` / `invalidation_triggers` / `last_verified_at`。
  - 这是给 agent 自然语言阅读的指引，不强制 schema。
- 不改 lookup/promote/forget 工具行为。

### Atlas ops touchpoint guidance

- 在 Atlas 协议 Read 段补一段：
  - 当 ops 任务触及 atlas/20-behavior / atlas/40-decisions / atlas/50-risks 节点时，先 `atlas_lookup` 再决定是否广读源码。
- 不改 Atlas vault 写入语义；leaf 不调 `atlas_lookup`。

## Data Flow

ops 直达路径：

1. 用户 → primary (brainstormer / commander / octto)
2. primary 派 executor-direct，附 context-brief（已含 PM/Atlas 摘要）
3. executor-direct 接到任务后：
   - 输出 Execution Envelope
   - 执行 reuse-first preflight：`project_memory_lookup` (+ `atlas_lookup` if 触行为/决策/风险)
   - 命中 → 现场最小复核命令 → 必要时 targeted read
   - 不命中 / 冲突 → broad explore，标注 stale-suspected
   - 执行授权动作 / verification
   - 汇报中明确：复用了哪些事实、跳过了哪些重复探索、做了哪些 targeted 复核

诊断路径：

1. primary 派 investigator
2. investigator 执行 lookup-first：`project_memory_lookup` + `atlas_lookup`
3. 命中 → 作为 hypothesis，用当前 evidence 验证
4. 不命中 / 冲突 → 广 grep/read，stale-suspected
5. 输出 confirmed facts / likely cause / uncertainty / escalation

## Error Handling

- `project_memory_lookup` / `atlas_lookup` 不可用：fallback 现有 broad explore，并在汇报中说明 lookup unavailable。
- lookup 命中但现场复核失败：必须输出 `Project Memory observation: stale-suspected`，不直接动手。
- ops fact 与现场证据冲突：升级为 investigator-style 诊断流程，不直接套旧 runbook。
- 子代理拿到的 brief 已含 PM 摘要：不再重复 lookup（保留 leaf brief-first 边界）。
- destructive / restart 类操作没有用户显式授权：拒绝执行，输出 blocked。

## Testing Strategy

- `tests/agents/executor-direct-reuse-first-ops.test.ts`
  - 断言 prompt 含 reuse-first preflight 关键串：`project_memory_lookup`、`atlas_lookup` (optional 条件)、`runbook` 或 `discovery hint` 字样、`safe_recheck` 字样、`destructive` / `restart` 仍需用户授权字样、`stale-suspected` 失配词。
- `tests/agents/investigator-reuse-first-ops.test.ts`
  - 断言 prompt 含 lookup-first diagnosis 关键串：`project_memory_lookup`、`atlas_lookup` (条件)、broad grep/read 仅在 lookup insufficient 时、`stale-suspected` 词。
- Project Memory 协议块更新后：
  - 复用现有 `tests/agents/project-memory-protocol.test.ts` 检查关键字符串不丢，且新增 ops prose guidance 关键字 (`applies_when` / `evidence_pointer` / `safe_recheck_command` / `invalidation_triggers` / `last_verified_at`)。
- Atlas 协议块更新后：
  - 复用现有 `tests/agents/atlas-mental-model.test.ts` 检查关键字串不丢。
- AGENTS.md 镜像 grep guard：
  - 新增小 grep-based 测试断言 AGENTS.md 含 reuse-first ops 段标题或关键字串，避免文档 drift。
- 不引入新的 byte-identical mirror，避免扩大维护面。
- 不引入 schema 校验；ops prose guidance 由测试关键字检测。

## Open Questions

- ops `project_memory_lookup` 是否需要专门的查询模板（按 service / error code / file path 组合）。  
  默认：不引入查询模板，agent 自行组合 topic；executor 在 batch report 中报告查询字串。
- Atlas 是否需要新建 `atlas/20-behavior/reuse-first-ops-preflight.md` 节点。  
  默认：executor 在 Maintain 阶段决定是否新增；本设计不强制。
- Project Memory ops prose guidance 是否未来升级为 schema。  
  默认：本轮保持 prose；如果 lookup 命中率长期低于预期再讨论 schema。

## Behavior

用户可见行为承诺：

- 同一对话或不同对话里出现相似 ops 任务时，executor-direct / investigator 在动手前会先查本地 Project Memory（必要时 Atlas）。
- 命中相关历史结论时，子代理会复用为 hypothesis，并执行最小现场复核命令，不再机械重新读一整圈 Paper config / selector log / proxy 配置等。
- 不命中或现场证据与历史结论冲突时，子代理输出 `Project Memory observation: stale-suspected`，回到广探索路径，不静默套旧 runbook。
- destructive / restart 类操作仍需用户显式授权；命中历史 runbook 不等于自动执行。
- mutation / reviewer 路径仍然 targeted-read 目标文件，命中本地记忆不替代验证。
- 终态汇报里能直接看出：复用了哪些事实、跳过了哪些重复探索、做了哪些 targeted 复核。

Atlas 关联：未找到现有 atlas/20-behavior 节点；本次行为应由 executor 在 batch 完成后新增或更新对应行为节点。
