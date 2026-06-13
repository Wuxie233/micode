---
date: 2026-05-16
topic: "Cap Subagent Upstream Transient Retry Duration"
status: validated
---

## 承诺清单 / Commitments

用户原话：

- “这个重试太久了 应该怎么改？”
- “我只是想单纯限制最长时间 不要一直累加”
- “45秒总预算”
- “同意 你推进”

已确认决策：

- **最长等待语义：** 采用 45 秒总预算，而不是继续依赖重试次数或递增 backoff。
- **改动范围：** 优先限制 micode 可控的 subagent / workflow transient retry；普通聊天/provider 内部策略不做无证据改动。
- **不改 lifecycle 等待：** lifecycle push retry 与 PR check polling 保持现状，避免误伤 GitHub/CI 恢复路径。
- **失败形态：** 达到预算后返回可理解、可恢复的失败，不进入无限等待，也不触发清理、重启或破坏性恢复。

可核对承诺：

- upstream/transient retry 不再因为累计 backoff 让用户看到长时间滚雪球式等待。
- 目标总预算为 45 秒；实现若发现单次 provider 内部等待无法安全中断，必须显式汇报边界，而不是假装已完全覆盖。
- 保留短暂抖动的自动恢复能力。
- 不自动重启 OpenCode。
- 不把 lifecycle merge/push/PR-check 等待缩短到 45 秒。

## Problem Statement

当前用户在 workflow/subagent 执行中遇到 “Upstream service temporarily unavailable” 后长时间重试，截图里已经出现“127 秒后 - 第 7 次”。用户真正要解决的不是某个 retry 次数，而是 **最长等待时间不能无限累加**。

我们要把 transient retry 从“次数驱动 + backoff 累计”约束成“45 秒总预算驱动”，让失败尽快、清楚、可恢复地暴露。

## Constraints

- 这是 retry/runtime/workflow-sensitive 改动，必须 mandatory reviewer 覆盖。
- 45 秒是用户确认的目标总预算。
- 优先复用现有 retry helper 与 config 边界，不引入新的 provider-wide 抽象或 UI 配置面板。
- 不改变普通聊天的 provider 策略，除非实现证据证明截图来源只能在同一可控边界修复。
- 不改变 lifecycle push retry、merge recovery、PR check polling 等独立等待语义。
- 不自动重启 OpenCode；如果 runtime source 改动需要部署，executor 必须明确说明 deploy/runtime 状态。
- 如果单次 `session.prompt` 内部 provider retry 已经进入长等待，只有在可以安全 timeout/cancel 且不遗留孤儿 session 时，才允许把硬截止推进到 in-flight 层。

## Approach

采用 **elapsed wall-clock retry budget**：在 micode 控制的 upstream/transient retry orchestration 边界加入 45 秒总预算。

具体选择：

- **采纳：** 在现有 transient retry helper/config 周围增加总预算语义。
- **采纳：** 每次准备 sleep 或开始下一次 attempt 前检查剩余预算；预算不足就停止继续等待。
- **采纳：** 返回 recoverable/structured outcome，让 coordinator 可以继续 resume 或让用户稍后重试。
- **不采纳：** 单纯降低 retry 次数，因为它不能保证总耗时。
- **不采纳：** 广泛改 provider/OpenCode core 重试，因为当前证据不足且风险更高。
- **不采纳：** 新增用户配置 UI，因为本需求只有一个明确上限。

Discovery Swarm synthesis：

- **采纳 entrypoint-boundary：** `spawn_agent` transient retry 是最小可控边界；`resume_subagent` 和其他 internal session prompts 需要实现阶段确认是否共享同一等待问题。
- **采纳 regression-drift-guard：** 需要测试 elapsed budget，而不只是测试 retry count；lifecycle retry/polling 显式 out of scope。
- **采纳 safety-recovery：** 达到预算不能变成 destructive cleanup，也不能破坏 resumability。
- **采纳 minimal-scope-yagni：** 不做 provider-wide timeout framework，不做新 UI，不做大范围 workflow 改造。
- **Cannot Assess：** 截图中的“第 7 次 / 127 秒”是否来自 micode retry、OpenCode core、或 provider SDK 内部重试；planner/executor 必须先定位证据。

## Architecture

整体结构保持现有 retry 分类和执行边界：

- **Transient classifier** 继续决定哪些错误可重试。
- **Retry orchestrator** 负责按 retry count、backoff 和新增总预算决定是否继续。
- **Subagent runner** 负责把 config 传入 retry orchestrator，并把最终 outcome 映射成 coordinator 能理解的结果。
- **Config defaults** 提供内部默认 45 秒预算，避免魔法常量散落。
- **Lifecycle retry/polling** 保持独立，不复用这个 45 秒预算。

如果定位发现真正长等待发生在 OpenCode/provider 内部，架构上只允许两个安全选择：

- 找到该层已有的 timeout/cancel 配置并在 subagent/workflow 调用处 scoped 使用。
- 如果没有安全 cancellation，保留外层预算并把“单次内部 provider wait 无法被 micode 安全打断”作为已知限制报告。

## Components

**Retry budget policy**

- 表达 45 秒总预算。
- 以 wall-clock elapsed 计算，而不是靠 retry index 推导。
- 在下一次 sleep/attempt 前判断剩余预算。

**Retry helper**

- 继续复用现有 transient-only retry 结构。
- 新增预算判断后返回明确的 budget-exhausted 结果或等价结构化原因。
- 保持测试可注入时间/睡眠，以便覆盖边界。

**Subagent tool boundary**

- 只把预算接入 subagent transient retry。
- 若达到预算，结果必须让上层知道这是 transient retry budget exhausted，而不是普通 permanent failure。
- 不触发 cleanup/restart/lifecycle recovery。

**Config boundary**

- 在 subagent config 附近放默认预算。
- 不引入面向用户的新配置 UI。
- 测试默认值和 override 解析。

**Documentation / Atlas maintenance**

- 如果实现落地改变了长期行为，需要更新 spawn-agent 相关 Atlas impl/behavior 节点或产出 delta。
- 终态汇报必须把“45 秒预算覆盖了哪些边界、没有覆盖哪些边界”讲清楚。

## Data Flow

1. Workflow/coordinator 触发 subagent 调用。
2. Subagent runner 创建一次 attempt，并把 transient retry 交给 retry helper。
3. Retry helper 记录开始时间，执行首次 attempt。
4. 如果成功，直接返回。
5. 如果失败且分类为 transient，retry helper 检查剩余总预算。
6. 如果下一次等待或下一次 attempt 会超过预算，停止继续 retry，返回 budget-exhausted 的 recoverable outcome。
7. Coordinator 收到结果后按既有 task_error/blocked/resume 语义处理；不进入 lifecycle cleanup 或 restart。

## Error Handling

- **Transient within budget：** 按现有 retry/backoff 恢复。
- **Budget exhausted：** 返回明确原因，避免继续等待；结果应可被 coordinator 汇报或恢复。
- **Non-transient failure：** 不因预算策略改变分类，仍按现有 hard/task error 路径处理。
- **In-flight provider cannot cancel：** 不做危险 Promise orphan；报告为已知限制或 BLOCKED evidence，等待后续专门处理 provider 层。
- **Lifecycle retry failure：** 不受本策略影响，继续用 lifecycle recovery hint / bounded recovery。

## Testing Strategy

- Retry helper unit tests：覆盖 45 秒预算、预算不足时不再 sleep、预算耗尽时返回明确结果。
- Config tests：覆盖默认 45 秒预算和显式配置解析。
- Spawn-agent integration-ish tests：覆盖 transient retry budget exhausted 的最终 outcome 映射。
- Regression tests：确认 lifecycle push retry 和 PR check polling 不受 45 秒预算影响。
- Reviewer mandatory：retry/error-handling 改动不可 skip reviewer。

## Open Questions

- 截图里的“第 7 次 / 127 秒”具体来自 micode `spawn_agent` 外层 retry、OpenCode core、还是 provider SDK 内部 retry？实现阶段必须定位。
- 如果真正长等待在 provider 内部，是否存在安全 cancellation/timeout API？没有证据前不做可能遗留 orphan session 的强行中断。
- `resume_subagent` 是否应共享同一 45 秒预算？默认不扩大范围；只有证据显示它也出现相同长等待时才接入。

## Behavior

用户可见行为承诺：

- 当 subagent/workflow 的 upstream transient retry 由 micode 控制时，累计等待不再无界增长，目标上限为 45 秒。
- 45 秒内恢复则继续执行；45 秒内未恢复则停止继续 retry，并给出明确、可恢复的失败说明。
- 用户不应该再看到同一 micode-controlled retry 链路继续滚到“127 秒后 - 第 7 次”这类长等待。
- 普通聊天和 lifecycle push/PR-check 等待不因本次改动被缩短。
- 如果证据显示截图来自 micode 无法安全中断的 provider 内部重试层，终态汇报必须标为已知限制或阻塞，而不是把外层 cap 说成完全解决。

验收方式：

- 人为模拟 subagent transient upstream failure，观察总等待在 45 秒预算附近停止。
- 检查失败结果包含预算耗尽语义，而不是普通不可恢复失败。
- 跑 retry/config/spawn-agent 相关测试，确认短暂 transient 仍会重试。
- 跑 lifecycle 相关回归测试，确认 commit/push/PR check 等待没有被 45 秒预算误伤。

Atlas 关联：本次行为未匹配到现有 atlas/20-behavior 节点；executor 在 batch 完成后应根据实际落地结果更新 spawn-agent 相关行为/实现节点或登记 delta。
