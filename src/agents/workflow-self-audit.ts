/**
 * Workflow self-audit protocol.
 *
 * Coordinator agents (brainstormer / commander / executor / reviewer) observe
 * workflow friction during normal work and surface it as a project-workflow
 * improvement suggestion at semantic checkpoints. This is observation-only;
 * it never silently edits global config, never runs as a background daemon.
 */
export const WORKFLOW_SELF_AUDIT_PROTOCOL = `<workflow-self-audit priority="high" description="Coordinator-side friction observation that turns into project workflow suggestions; never a daemon, never auto-edits global">
<purpose>
当 agent 在 plan / execute / review / recover 阶段反复碰到同类摩擦（如同一类决策反复打断流程、同一类 lifecycle/git/网络错误反复出现、同一类 reviewer pushback 反复触发、同一类用户澄清反复要问），coordinator agent 在 checkpoint 把摩擦点归纳为 project workflow 改进建议。这是 workflow-self-audit。它的输出是建议或 candidate，不是静默修改。
</purpose>

<observation-rules>
<rule>observation-only：本协议只让 coordinator 记录 friction-point 与影响，不允许自动改全局 AGENTS / 全局 skill / 全局 mindmodel / 全局 config / lifecycle 工具行为。</rule>
<rule>触发场景示例：同一类 lifecycle ambiguity 反复出现 → 建议 lifecycle hint 改进；同一类 reviewer mismatch 反复出现 → 建议 planner 任务字段补强；同一类用户澄清反复要问 → 建议 brainstormer 在 understanding 阶段补一条 sub-decision 识别清单。</rule>
<rule>frequency 阈值：默认在同一项目内观察到 ≥2 次同类 friction-point 才记录；一次性问题不记录。阈值是软标准，不是机器校验。</rule>
</observation-rules>

<output-channels description="Where an observation legally lands">
<channel name="Project Memory lesson">通过 \`project_memory_promote(type=lesson)\` 写入，描述 applies_when / rationale / evidence_pointer / usage_guidance。适用：可复用的判断教训。</channel>
<channel name="atlas risk">通过常规 atlas Maintain 流程更新 \`atlas/50-risks/\` 节点。适用：长期存在的已知边界，本任务不修。</channel>
<channel name="project skill candidate">通过 project-scoped-skill-incubation 协议产出 candidate（不晋升 active 除非过 quality-gate）。适用：稳定步骤的重复 workflow。</channel>
<channel name="project workflow suggestion in terminal report">在终态汇报「已知限制 / 下一步」段列一条改进建议，由用户决定是否单独立 design task 推进。适用：跨多个 agent 的协议级建议，agent 无权直接落地。</channel>
</output-channels>

<hard-non-goals>
<rule>no background daemon：不引入后台 long-running observer / cron / watcher；本协议只在常规 agent checkpoint 触发。</rule>
<rule>no autonomous global config edit：observation 永远不变成静默改全局 AGENTS / 全局 skill / mindmodel / opencode.json。若改全局，必须走正常 lifecycle + planner + executor 路径，由用户授权。</rule>
<rule>不绕过 safety pre-flight / ownership awareness / secret handling。</rule>
<rule>不替代 Project Memory / Atlas 自身的 Read / Maintain / Verify / Report 协议；workflow-self-audit 是一个 friction 视角的补充，复用既有写入通道。</rule>
<rule>不在终态汇报里暴露 skill 读取清单（与 no-skill-read-list 协议一致）。</rule>
</hard-non-goals>

<anti-patterns>
<anti-pattern>把"我刚刚一次性踩了一个坑"直接写成 lesson；应等同类摩擦再次出现再记录。</anti-pattern>
<anti-pattern>observation 触发后直接编辑全局 AGENTS.md 或全局 skill；任何全局改动必须走 lifecycle + planner + executor + 用户授权。</anti-pattern>
<anti-pattern>把 workflow-self-audit 实现为后台 daemon、定时器或 hook；它只是 agent checkpoint 上的判断。</anti-pattern>
<anti-pattern>把摩擦点变成对用户的连续追问；observation 是 agent 内部判断，不是 question batch。</anti-pattern>
</anti-patterns>
</workflow-self-audit>`;
