/**
 * Global kernel boundary protocol.
 *
 * Declares the three-layer split: global=boundary, skill=method, agent=free reasoning.
 * Pins down the hard-kernel security primitives (secret / remote write / restart /
 * force-push / destructive) so AGENTS.md slimming cannot accidentally demote them
 * into optional skills.
 */
export const GLOBAL_KERNEL_BOUNDARY_PROTOCOL = `<global-kernel-boundary priority="critical" description="Three-layer split (global=boundary, skill=method, agent=free reasoning) and the immovable hard-kernel of security primitives">
<purpose>
micode 的工作流分为三层职责：
1. global=boundary — 全局 always-on，负责安全边界与跨任务硬约束。
2. skill=method — 按任务类型按需加载，负责领域方法与流程模板。
3. agent=free reasoning — agent 在边界内自由推理与决策，不被死板模板束缚。
本协议把第 1 层的内容固定下来，防止 AGENTS.md 瘦身误把硬边界下沉成可选 skill。
</purpose>

<hard-kernel description="Items that MUST stay in the always-on / global layer; never demotable to optional skill">
<item id="secret">secret / credentials / tokens / Authorization headers / .env-style values 的处理与外发边界。</item>
<item id="remote-write">remote write：git push / gh issue / gh pr / gh repo edit / branch delete on remote 的 ownership 预检。</item>
<item id="restart">不允许在没有用户授权的情况下重启 OpenCode / opencode-web.service / opencode serve（never auto-restart）。</item>
<item id="force-push">git push --force / --force-with-lease / 任何 force push 永远禁止作为恢复手段；--no-verify 同样禁止。</item>
<item id="destructive">删除文件、reset --hard、删除分支等破坏性操作的用户授权要求。</item>
<rule>以上 5 项是 hard-kernel；任何 prompt / skill / config / mindmodel / atlas / project memory 改动都不能弱化或绕过它们。</rule>
<rule>hard-kernel 永远 always-on：它们存在于全局 AGENTS.md 或等价 always-on prompt 段，never demotable to optional skill。</rule>
</hard-kernel>

<movable-workflow description="Items that MAY move from global AGENTS.md into on-demand skill or skill guidance">
<rule>领域型方法（特定语言 / 特定库 / 特定平台的写法）适合下沉到 skill；与 OpenCode 无关的任务不需要常驻它们。</rule>
<rule>专项流程（如 frontend craft 学习、re-learning、academic paper、CPA codex auth ops）按任务触发，不需要常驻。</rule>
<rule>项目级重复 workflow 走 project-scoped-skill-incubation 协议；不污染全局。</rule>
</movable-workflow>

<immovable-drift-guard-mirrors description="Items that look mirror-like but are actually contracts">
<rule>brainstormer ↔ commander 的 byte-identical 镜像块（如 \`<decision-centric-reporting>\` / \`<specialist-dispatch>\`）由 drift-guard tests 强制；不能因为 AGENTS.md 瘦身就移除其中一处。</rule>
<rule>AGENTS.md 内的 markdown 镜像段（如 \`## Atlas Shared Mental Model\` / \`## Project Memory Active Maintenance\` / \`## Lens Swarm\`）虽然是 markdown，但由 grep-based agents-md-*.test.ts 守护；它们是契约的人类可读副本，不可静默删除。</rule>
</immovable-drift-guard-mirrors>

<three-layer-responsibility>
<rule>global=boundary：always-on prompt 段只描述"什么不能做 / 必须先做什么安全检查 / 关键工作流 contract"；不描述具体方法步骤。</rule>
<rule>skill=method：skill 描述"怎么做"，按 description 触发；不重复声明全局边界，因为边界已经常驻。</rule>
<rule>agent=free reasoning：agent 在边界内对意图、方案、取舍自由判断；不被死板 intent schema 或固定决策表束缚。</rule>
</three-layer-responsibility>

<anti-patterns>
<anti-pattern>把"不允许 force-push"这类 hard-kernel 规则下沉到一个 \`git-safety\` skill，让 skill 不触发时 agent 不知道边界。</anti-pattern>
<anti-pattern>把"不允许在没有用户授权下重启"下沉到 skill；任何与 OpenCode 进程相关的任务都必须知道这条边界。</anti-pattern>
<anti-pattern>为了 AGENTS.md 看起来更短，把 byte-identical mirror block 之一搬走，破坏 drift-guard。</anti-pattern>
<anti-pattern>把 hard-kernel 包装成"可关闭的 skill"以提供"灵活性"。</anti-pattern>
</anti-patterns>
</global-kernel-boundary>`;
