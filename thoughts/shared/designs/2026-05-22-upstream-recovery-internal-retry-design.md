---
date: 2026-05-22
topic: "Upstream Recovery Internal Retry First"
status: validated
---

## 承诺清单 / Commitments

**用户原话：**

- “我期望的是 opencode 内部自动重试，而不是发消息给他的重试。”
- “这个机制引入了新的问题……原来是用 gpt5.5 模型对话的，但是他发这个消息是用的 claude opus4.7 发送的。”
- 用户已确认方案：**内部优先（推荐）**。

**已确认决策点：**

- 恢复策略：优先使用真正的 OpenCode internal retry / regenerate 能力。
- fallback 策略：如果 OpenCode SDK 没有暴露 internal retry，才允许 continuation。
- 模型边界：continuation 必须保持原 provider / model / agent；解析不到原模型时 fail closed，不允许落到默认模型。
- 范围默认：不改 retry budget，不改 lifecycle git/GitHub retry，不自动重启 OpenCode，不引入全局 retry controller。

**可核对承诺：**

- Upstream/provider transient recovery 不再把 gpt-5.5 会话悄悄交给 Claude 或其它默认模型续跑。
- 如果能使用内部重试，就不在聊天里追加“恢复 prompt”消息。
- 如果只能走 continuation，它必须携带原模型身份；缺失身份时停止并给出明确提示。
- 现有副作用安全承诺保留：恢复前必须避免重复已经完成的文件写入、命令执行、远程/network mutation。

## Goal Contract

**Objective:** 让 upstream/provider transient recovery 优先成为 OpenCode 内部重试；无法内部重试时，也只能同模型安全续跑，绝不跨模型 fallback。

**Non-goals:**

- 不重写 lifecycle commit / push / merge / PR checks 的恢复机制。
- 不改变 `WORKFLOW_CONTINUATION_RETRY_POLICY` 的 20 次 × 30 秒预算，除非实现证据证明必须单独设计。
- 不自动重启 OpenCode。
- 不新增项目级全局 retry controller 或新 plugin tool。
- 不把 `spawn_agent` 内层 transient retry 和 workflow continuation retry 合并。

**Acceptance items:**

- AC1：实现会先探测或调用可用的 OpenCode internal retry / regenerate 能力；若 SDK 不支持，代码和测试明确记录 fallback 到 continuation 的原因。
- AC2：`session-recovery` 的 continuation fallback 必须携带原 provider / model / agent，且模型字段使用 OpenCode prompt API 的正确 contract。
- AC3：`session.error` 缺少模型信息时，系统会从 session messages 或等价可靠来源解析最近失败请求的原模型；解析失败则停止自动 continuation。
- AC4：Octto auto-resume 的 upstream retry 不再在 model lookup 为 null 时继续 prompt 默认模型；必须同模型恢复或 fail closed。
- AC5：生命周期相关代码仍不导入 workflow retry 模块，git/GitHub 恢复路径不被本次改动影响。
- AC6：文档、Atlas 行为说明、测试契约从“bounded continuation retry”更新为“internal retry first + no cross-model continuation”。

**Required evidence:**

- AC1 evidence：OpenCode SDK/API inspection 结论 + session-recovery 测试覆盖 internal retry 或 fallback 分支。
- AC2 evidence：`session-recovery` 单元测试断言 prompt body 带正确 `model` 结构和 agent。
- AC3 evidence：`session.error` 无模型 metadata 的测试覆盖：可解析时同模型恢复；不可解析时不 prompt。
- AC4 evidence：Octto dispatcher upstream retry 测试覆盖 model lookup null 时不发默认模型 prompt。
- AC5 evidence：lifecycle workflow-retry exclusion 测试仍通过。
- AC6 evidence：README / AGENTS mirror / Atlas behavior 节点或 delta 更新，且 drift-guard 测试通过。

**Blocker policy:**

- 如果 OpenCode SDK 暴露的 internal retry 能力不存在或不可安全调用，不阻塞整体；转入同模型 continuation fallback。
- 如果无法可靠解析原 provider / model / agent，停止自动恢复并报告 blocked，不允许跨模型恢复。
- 如果实现需要重启 OpenCode 才能验证 live runtime，不自动重启；只报告 source 已改、live runtime 未生效。
- 如果 reviewer 发现 lifecycle retry 被污染、跨模型 fallback 仍存在、或 evidence 缺失，必须 CHANGES REQUESTED。

**Completion rule:** 所有 AC 都必须有测试、文档或 reviewer signoff 证据；任何跨模型 fallback 未消除或模型缺失仍自动 prompt 的情况，都不能报 complete。

## Problem Statement

当前 upstream/provider transient recovery 的实际行为是向同一个 session 追加一条恢复 prompt，让 agent 自己继续。这不等价于用户期望的 OpenCode 内部自动重试。

更关键的是，恢复 prompt 可能按默认 agent/model 发送，导致原本 gpt-5.5 的会话被 Claude Opus 4.7 续跑。这改变了执行主体和语义边界，属于 workflow recovery contract 缺陷。

## Constraints

- **模型边界不可破：** recovery 不能悄悄跨 provider/model/agent。
- **内部优先：** 先找 OpenCode 的 true retry / regenerate 能力；没有时才 fallback。
- **fail closed：** 解析不到原模型就停止自动 continuation，而不是用默认模型猜。
- **保留现有安全语义：** 不重复已经完成的文件写入、命令执行和远程/network mutation。
- **不污染 lifecycle：** lifecycle git/GitHub retry 继续走自己的恢复逻辑。
- **范围收敛：** 不改 retry budget、不新增全局 controller、不自动重启。

## Approach

我选 **internal retry first + same-model fallback + fail-closed blocker**。

我考虑过三个方向：

- **纯内部 retry：** 最符合预期，但取决于 OpenCode SDK 是否暴露安全可调用的 retry/regenerate 能力。
- **继续 prompt continuation 但保留模型：** 改动最小，但如果作为主路径仍会污染聊天历史，也不是用户真正想要的机制。
- **手动继续：** 最安全，但退回了用户原本反感的“出错就停”。

最终设计是组合策略：实现先探测 internal retry 能力；没有能力时，fallback 只允许同模型 continuation；模型解析失败则 blocked。

Discovery Swarm 采纳项：

- 采纳 safety-recovery：禁止跨模型 fallback，模型缺失时 fail closed。
- 采纳 entrypoint-boundary：同时覆盖 `session.error`、`message.updated`、Octto auto-resume、spawn_agent/lifecycle 边界。
- 采纳 regression-drift-guard：更新 tests/docs/Atlas，避免旧“bounded continuation retry”契约把实现拉回旧行为。
- 采纳 minimal-scope-yagni：不做模型缓存、不做全局 retry controller、不改预算。
- 采纳 contract-integration：Goal Contract、Project Memory、Atlas、reviewer evidence 必须闭环。

## Architecture

整体仍保留现有两层 retry 分工：

- `spawn_agent` 内层 retry 继续负责 subagent dispatch transient retry。
- workflow recovery 继续负责 built-in Task / executor-direct / Octto auto-resume 的用户可见 continuation 场景。
- lifecycle git/GitHub recovery 继续完全独立。

本次只调整 workflow recovery 的恢复策略和模型 contract：

1. upstream transient 被识别后，先进入 internal retry adapter。
2. 如果 adapter 判断 OpenCode SDK 没有可用能力，进入 fallback continuation adapter。
3. fallback adapter 必须拿到原 provider / model / agent。
4. 拿不到模型身份时，进入 blocked/exhausted-style 用户提示，不发送 prompt。

## Components

- **Upstream predicate：** 继续判断 `upstream_error` / stream 类 transient 是否可恢复，不扩大 token 范围。
- **Retry policy：** 继续提供 20 次 × 30 秒预算和 attempt key，不改数值。
- **Attempt registry：** 继续防止同一 session/error class 在同一窗口重复调度。
- **Session recovery adapter：** 改为 internal retry first，并修正 continuation fallback 的 model/agent preservation。
- **Model resolver：** 复用 Octto owner model lookup 思路，解析最近相关 assistant/message 的 provider/model/agent。
- **Octto auto-resume adapter：** model lookup 为 null 时不再 prompt 默认模型。
- **Docs / Atlas / tests：** 把旧的“bounded continuation retry”描述迁移到“internal retry first + no cross-model continuation”。

## Data Flow

1. OpenCode event hook 收到 `session.error` 或 `message.updated`。
2. upstream predicate 判断错误是否属于 recoverable provider transient。
3. attempt registry 基于 session/error class 去重并记录 attempt。
4. recovery adapter 先尝试 internal retry。
5. internal retry 不可用时，model resolver 解析原 provider / model / agent。
6. 模型解析成功：发送同模型 continuation，并保留原 safety prompt。
7. 模型解析失败：不发送 prompt，toast/log 标记 recovery blocked，等待用户或外部处理。
8. 达到 attempt 上限：保持现有 exhausted 语义。

## Error Handling

- **Internal retry API 不存在：** 走同模型 continuation fallback，并在测试/文档里明确这是降级路径。
- **模型解析失败：** fail closed，不 prompt 默认模型。
- **prompt 失败：** 继续遵循 bounded retry 上限，不无限循环。
- **用户决策/破坏性确认 pending：** 不自动越过确认边界。
- **lifecycle 路径：** 不引入 workflow retry，避免 git/GitHub mutation 被 chat continuation 驱动。

## Testing Strategy

- `session-recovery` tests：覆盖 internal retry branch、fallback model preservation、`session.error` 缺模型解析、解析失败不 prompt。
- Octto dispatcher tests：覆盖 model lookup null 时 fail closed，不发送默认模型 prompt。
- workflow retry tests：保持 policy / predicate / attempt registry 既有语义。
- lifecycle exclusion tests：证明 lifecycle 目录仍不导入 workflow retry。
- docs / AGENTS / Atlas drift tests：更新文字后保持 drift guard 通过。
- reviewer mandatory：所有 recovery/model-routing 相关 task 必须 reviewer 审查，不能 skip。

## Open Questions

- OpenCode SDK 是否暴露真正 internal retry / regenerate failed request 能力。若没有，本设计自动降级到同模型 continuation fallback。
- `session.error` 运行时事件是否能提供更多模型 metadata。若不能，使用 session messages 解析；失败即 blocked。

## Behavior

用户可见行为变为：

- 遇到 `upstream_error` / `stream_read_error` 时，系统优先尝试内部恢复，而不是先往聊天里发一条英文 continuation prompt。
- 如果必须 fallback 到 continuation，它会使用原来的 provider / model / agent；gpt-5.5 会话不会被 Claude Opus 4.7 接管。
- 如果原模型身份不可确认，系统会停止自动恢复并提示原因，而不是用默认模型继续。
- 现有“不要重复副作用”的恢复安全边界继续保留。

验收方式：复现 provider transient 或运行对应测试时，应看到 internal retry / same-model fallback / fail-closed 三类路径都有明确 evidence，且没有跨模型 prompt。

Atlas 关联：本次行为应修订 atlas/20-behavior 中 bounded upstream recovery 相关节点；当前 `atlas_lookup` 未命中精确节点，由 executor 在 batch 完成后更新现有节点或创建 delta。
