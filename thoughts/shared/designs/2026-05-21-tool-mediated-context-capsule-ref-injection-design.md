---
date: 2026-05-21
topic: "Tool-mediated Context Capsule Ref Injection"
status: validated
---

## 承诺清单 / Commitments

用户原话：

> 父agent给参数 工具解析注入是我预期的方向

> 同意 开始推进 一步到位直接落地 只留给我手动重启 我预期下次手动重启后用上新功能

> 省的是父agent的输出成本 一般都是输出成本会贵很多 现在不让父agent吐大量原文而是工具解析了 那不就是省了吗

已确认决策：

- MVP 范围：**spawn_agent MVP**。本轮只做 `spawn_agent` 的 Context Capsule ref 解析注入，不扩到 built-in `Task`，不改 executor `context-brief` runtime builder。
- 旧 `contextCapsule.content`：**兼容并加 guard**。旧 payload 仍可用，但 spawn-time 也要经过安全 / size / stale guard，并在指标或诊断中可区分 legacy 路径。
- 部署边界：**部署不重启**。本轮可完成源码、测试和 runtime deploy/build，但不自动重启 OpenCode；用户手动重启后生效。

承诺条目：

- 父/coordinator agent 可以只传 capsule 引用参数，而不是输出大段 capsule 原文。
- `spawn_agent` 工具在内部解析 capsule ref，并在最终 provider prompt 组装前完成校验与注入。
- 注入不替代 per-task `<context-brief>`；implementer / reviewer 的 targeted-read 安全边界保持不变。
- 旧 content 路径保持兼容，但补上最终注入前 guard，避免绕过安全策略。
- 终态汇报明确说明手动重启边界：源码已准备好，但 live runtime 需用户手动重启后使用新功能。

## Problem Statement

当前 Context Capsule 复用链路存在一个闭环缺口：`find_reusable_context_capsule` 返回的是引用元数据，但 `spawn_agent` 需要父 agent 传入完整 `content`。这会迫使父 agent 读取并输出大段 capsule 原文，增加父 agent 输出成本，也让安全和 freshness 复核分散在 prompt 约定里。

我们要把 capsule 内容搬运从父 agent 手里移到工具层：父 agent 只传引用和意图，`spawn_agent` 工具负责解析、校验、裁剪和注入。

## Constraints

- 这是 runtime/tool contract 变更，必须走 lifecycle + planner + executor，不走 direct patch。
- MVP 只覆盖 `spawn_agent`；built-in `Task` 不在 micode plugin 可控边界内，本轮不承诺支持。
- 不替换 executor 的 per-task `<context-brief>`，也不把 review policy / behavior commitment / coupling fields 藏进通用 capsule。
- 不取消 mutation / reviewer targeted-read：注入上下文只是 warm start，不是最终事实来源。
- 注入前必须 fail-closed：ref provenance、path allowlist、sha/token match、freshness/stale、secret scan、size guard 都要在 provider prompt 组装前执行。
- 不自动重启 OpenCode。源码和部署产物就绪后，由用户手动重启让新 runtime 生效。

## Approach

采用 **spawn_agent capsule-ref MVP**：给 `spawn_agent` 增加可解析的 capsule 引用路径，同时保持旧 `contextCapsule.content` 兼容。

我选择这个方案，因为它直接解决最痛的成本点：父 agent 不再需要输出大段 capsule 原文。它也比通用 `context_ref` 系统小得多，风险集中在一个已有工具边界内。

我考虑过但暂时拒绝：

- **通用 context_ref 子系统**：覆盖 Atlas / Project Memory / capsule / arbitrary files，能力强但安全面过大，第一版不需要。
- **executor context-brief runtime builder**：长期值得做，但会触碰 planner/executor/reviewer 协同契约，应该单独设计。
- **executor-direct 同步迁移**：executor-direct 是单 session，fan-out/cache 收益弱；本轮不扩大。

## Architecture

新结构分为三层：

- **Reference input**：父 agent 传 `path / sha / token` 等引用参数，不传大段 content。
- **Resolver / guard**：`spawn_agent` 内部读取 capsule、校验引用、运行安全与 freshness guard，并生成可注入 prefix。
- **Prompt assembly**：保持既有注入顺序，把 shared capsule prefix 放在 prompt 顶部，后面接 spawn metadata、per-task `<context-brief>` 和任务指令。

这让工具成为实际注入边界，而不是让父 agent 手写大段上下文。

## Components

- **spawn_agent argument schema**：接受新的 capsule ref 形态，同时兼容旧 content 形态；若两者冲突，采用 fail-closed 或明确优先级，避免歧义。
- **capsule resolver**：只允许解析 Context Capsule 存储区内的引用，禁止 arbitrary local path 扩张。
- **spawn-time guard**：在最终 prompt 组装前重新执行 secret / stale / size / sha/token 相关检查。
- **injector**：复用现有 `<context-capsule>` 渲染与 prefix 注入能力，确保 shared prefix 尽量 byte-identical。
- **metrics / diagnostics**：区分 ref-resolved 路径和 legacy content 路径，并记录注入大小、复用与 reread 指标。
- **tests**：覆盖 schema、ref 解析、sha mismatch、secret block、stale stripping、warmup byte identity、旧 content 兼容。

## Data Flow

父 agent 的数据流从“搬运内容”改成“传引用”：

1. 父 agent 调用或获得 reusable capsule 引用。
2. 父 agent 在 `spawn_agent` task 中传 capsule ref，不输出 capsule 原文。
3. `spawn_agent` 解析引用并读取 capsule。
4. 工具校验 sha/token/path/freshness，并做安全裁剪。
5. 工具渲染 shared `<context-capsule>` prefix。
6. 子 agent 收到注入后的 prompt，但仍按角色要求 targeted-read 目标文件或 review scope。

旧 content 路径的数据流保持可用，但进入同一套 spawn-time guard。

## Error Handling

- **ref 不在允许目录**：拒绝注入并返回清晰错误，不 fallback 到 arbitrary file read。
- **sha/token 不匹配**：fail-closed，避免父层传错或 stale 引用。
- **检测到 secret**：阻断注入，不把原文写入日志或诊断。
- **capsule stale / partial stale**：不注入 stale full body；只保留 stale hint，让 worker targeted-read。
- **content 超预算**：按既有 size guard 降级为 excerpt 或 hint。
- **legacy content 路径**：兼容但标记为 legacy，并经过同样 guard。
- **warmup 不满足条件**：fail-open 到正常注入，不影响实际 worker 派发。

## Testing Strategy

- Schema 测试：新 ref 形态合法、旧 content 形态仍合法、冲突形态按设计拒绝或确定优先级。
- Resolver 测试：路径 allowlist、sha mismatch、token mismatch、缺失文件、非 capsule 文件都 fail-closed。
- Guard 测试：secret、stale full body、超预算 capsule 均不会原样注入。
- Injection 测试：生成的 `<context-capsule>` prefix 位于 prompt 顶部，并保持 existing injector 的 escaping/frontmatter stripping 行为。
- Warmup 测试：shared prefix byte identity 不被 per-task brief 破坏；mixed capsule / legacy path 有明确 skip 或 fallback 行为。
- Integration 测试：父层只传 ref 时，subagent prompt 能收到 capsule prefix；父层不需要传 full content。

## Open Questions

- built-in `Task` 是否未来能支持类似 ref 注入，取决于 OpenCode 核心能力；本轮不承诺。
- metrics 的最终字段名需与既有 `Capsule Reuse Metrics` 对齐，避免 camelCase / snake_case 双轨漂移。
- 如果 legacy content 与 ref 同时存在，planner 应明确最终规则；推荐 fail-closed，避免歧义。

## Behavior

用户可见行为：

- 下次手动重启 OpenCode 后，父/coordinator agent 可以通过 capsule 引用触发工具层注入，不再需要把大段 capsule 原文输出进 `spawn_agent` 参数。
- 对子 agent 来说，收到的 prompt 仍包含正常 `<context-capsule>` prefix；现有 capsule 消费语义保持一致。
- 对安全边界来说，注入上下文仍只是 warm start：实现 / 审查类 subagent 继续 targeted-read 自己的目标文件、测试和 contract。
- 对成本来说，本轮直接降低的是**父 agent 输出成本和工具调用 payload 搬运成本**；worker 侧模型输入 token 是否下降取决于 prefix cache / warmup 命中与注入大小。

验收方式：

- 用只包含 capsule ref 的 `spawn_agent` 调用触发子 agent，确认子 agent prompt 里出现 `<context-capsule>` prefix。
- 检查父 agent 不再需要输出大段 capsule 原文。
- 跑新增/更新的 spawn-agent capsule ref 测试，确认 ref 解析、安全 guard、legacy content 兼容都通过。
- 完成后不自动重启；用户手动重启 OpenCode 后，新 runtime 才生效。

Atlas 关联：atlas_lookup 未找到现有 `atlas/20-behavior` 对应节点；本次行为对应新的 subagent context injection 行为，由 executor 在 batch 完成后评估是否需要维护 Atlas 行为节点或记录 delta。
