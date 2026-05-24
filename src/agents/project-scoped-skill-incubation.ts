/**
 * Project-scoped skill incubation protocol.
 *
 * Guides repeated project-local workflow candidates from observation to active
 * project skill only after a strict quality gate. It deliberately keeps anchors
 * for adjacent protocol additions without promoting global skill changes.
 */
export const PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL = `<project-scoped-skill-incubation priority="high" description="Incubate repeated project-local workflows as candidates; promote to project-active only after quality-gate passes">
<purpose>
当同一项目内出现可复用、稳定、重复的 workflow 时，先把它作为 project skill candidate 观察和校准；只有通过 promotion-criteria 与 quality-gate 后，才允许晋升为 project-active skill。
</purpose>

<promotion-criteria>
<state name="candidate">候选阶段：记录触发场景、稳定步骤、输入输出、适用边界、失败回退与 evidence pointer；不得默认影响全局 skill。</state>
<state name="project-active promotion">晋升阶段：parent / coordinator agent 只能在 quality-gate 全部通过后，把 candidate 写成项目级 active skill 或项目级 skill guidance。</state>
<rule>candidate 必须先证明它解决的是项目内重复 workflow，而不是一次性偏好或临时 workaround。</rule>
<rule>candidate 必须保留清楚的 trigger-boundary，避免和已有 skill / prompt protocol 重叠。</rule>
<rule>project-active promotion 路径：quality-gate 五项全部通过后，只能晋升为当前项目内 active skill / skill guidance；不得自动扩散到全局 skill。</rule>
<rule>global-promotion 路径：必须先获得 explicit user confirmation / user confirmation，且额外满足 3 个条件：跨项目 repeat-evidence、hard-kernel safety-scan、global trigger-boundary；no silent global promotion。</rule>
</promotion-criteria>

<quality-gate priority="critical" description="Five-criterion gate that must pass before a project-scoped skill can be promoted from candidate to active">
<criterion name="repeat-evidence">
至少 2 次独立任务（不同 lifecycle / 不同 session 优先）观察到同一稳定流程，且每次都达到预期结果。一次性成功不计。evidence pointer 必须指向具体 issue / ledger / commit / file diff。
</criterion>
<criterion name="stable-steps">
流程步骤稳定可重现：input contract 清楚（什么场景才触发）、output contract 清楚（产物是什么）、中间步骤可枚举且顺序固定。如果步骤每次都不同，说明流程还没成熟，不能晋升。
</criterion>
<criterion name="trigger-boundary">
description / 触发条件清楚到能让"调用方"无歧义判断要不要 load 这个 skill。trigger phrase 集合明确；与其它已有 skill / 协议的边界不模糊。
</criterion>
<criterion name="safety-scan">
候选 skill 内容通过 hard-kernel 安全扫描：不包含 secret / credentials / private URLs；不绕过 ownership pre-flight；不引入 restart / force-push / destructive / remote write 的免授权路径。命中任意一项立即 reject。
</criterion>
<criterion name="basic-verification">
至少有一条"如果走 skill 应该看到 X / 不走 skill 应该回退到 Y"的可人工验证样例，作为 description 校准与 anti-pattern 描述的依据。不强制写自动化评测，但必须存在可被复述的样例。
</criterion>
<rule>5 个 criterion 必须 ALL pass 才允许 project-active promotion；任一失败保持 candidate 或 reject。</rule>
<rule>本 gate 只适用于 project-scoped skill 从 candidate 到 active 的晋升；全局 skill 晋升另见 no silent global promotion 规则与 promotion-criteria 内的 global-promotion 分支。</rule>
<rule>parent agent 在 candidate 满足 gate 后才写入 active skill；leaf agent 仍不直接改 skill。</rule>
</quality-gate>

<hard-non-goals>
<rule>no global skill pollution：项目级 candidate / active skill 不得静默污染全局 skill、全局 AGENTS.md、全局 opencode config 或其它项目。</rule>
<rule>no silent global promotion：任何全局 skill 晋升都必须有 explicit user confirmation；不得由 project-scoped candidate / active skill 自动或静默晋升。</rule>
<rule>不绕过 secret / remote write / restart / force-push / destructive 等 hard-kernel 边界。</rule>
<rule>不把一次性任务包装成长期 skill；没有 repeat-evidence 就保持普通项目建议。</rule>
</hard-non-goals>

<preflight>
<rule>创建 candidate 前，先确认这是项目内重复 workflow，而非已有 skill / prompt protocol / mindmodel / atlas / Project Memory 能覆盖的场景。</rule>
<rule>晋升前，必须复核 quality-gate 的 repeat-evidence、stable-steps、trigger-boundary、safety-scan、basic-verification 五项，并保留 evidence pointer。</rule>
<rule>任何全局 skill / 全局配置变更都不是本协议的自动结果；必须另走显式授权与独立任务。</rule>
</preflight>
</project-scoped-skill-incubation>`;
