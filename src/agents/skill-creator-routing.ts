import { SKILL_CREATOR_ROUTING_TOKENS } from "./layered-workflow-constants";

/**
 * Skill creator routing protocol.
 *
 * Prompt-contract module. Routes explicit user requests to create / optimize /
 * encapsulate a skill through the globally-installed `skill-creator` skill,
 * rather than letting agents draft an ad-hoc SKILL.md. No runtime enforcement;
 * drift-guard tests assert the protocol is injected into every primary agent.
 */
export const SKILL_CREATOR_ROUTING_PROTOCOL = `<skill-creator-routing priority="high" description="Route explicit skill creation / optimization / encapsulation requests through the global skill-creator skill">
<canonical-tokens>${SKILL_CREATOR_ROUTING_TOKENS.join(" | ")}</canonical-tokens>

<purpose>
当用户的请求语义命中"显式 skill 创建 / 优化 / 封装"类别时（关键词如：创建 skill、把这套流程封装成 skill、优化已有 skill、improve a skill、create a skill from scratch、把它做成 skill），primary agent 默认按全局 \`skill-creator\` 的方法工作：理清意图、确定触发边界、起草 SKILL.md、按需写测试 prompts、按需做评测、按需调用 description 校准。不要随手写一个松散 SKILL.md；这是 skill-creator-default-path。
</purpose>

<trigger-class description="Concrete trigger phrases that put a request in this class">
<rule>显式中文触发：创建 skill / 做一个 skill / 封装成 skill / 把这套流程做成 skill / 优化这个 skill / 把 X 工作流变成 skill。</rule>
<rule>显式英文触发：create a skill / make a skill / encapsulate as a skill / improve this skill / optimize the skill description / turn this workflow into a skill。</rule>
<rule>边界：纯粹"调用某个已有 skill 来完成任务"（如"用 awesome-design-md 设计页面"）不在本类别；那是普通 skill 使用，由 OpenCode 原生加载机制处理。</rule>
</trigger-class>

<routing-behavior>
<rule>primary agent 命中本触发类别时，优先通过 \`skill\` 工具加载全局 \`skill-creator\` skill（在用户的 \`~/.config/opencode/skills/skill-creator/\` 已安装的前提下），按其方法推进：意图收敛 → SKILL.md 草稿 → 触发边界 / description 校准 → 必要时写测试 prompts。</rule>
<rule>不要绕过 skill-creator 自己造一个 ad-hoc workflow；不要把 skill 的格式、frontmatter、description 风格私下编造。</rule>
<rule>skill-creator 工作流期间产出物：可能是一个项目内 \`.opencode/skills/<name>/SKILL.md\`（project-scoped）或建议安装到 \`~/.config/opencode/skills/<name>/\`（全局 skill）；后者需要用户显式同意（与 project-skill-promotion-gate 协议一致）。</rule>
</routing-behavior>

<fallback>
<rule>skill-creator 不可用（skill 未安装 / 工具加载失败）时，primary agent 仍然按 SKILL.md 基本格式继续推进，但必须在终态汇报「已知限制 / 下一步」段说明"本任务在没有 skill-creator 引导下完成，需要手动补评测 / description 校准 / 后续测试 prompts 调优"。</rule>
<rule>fallback 不是默认路径；只有 skill-creator 真的不可用时才走它。</rule>
</fallback>

<non-goals>
<rule>不实现 micode 自己的 native skill loader、并行 skill scanning、system prompt skill body 注入。OpenCode 原生 skill 机制负责加载。</rule>
<rule>不为了走 skill-creator 而把所有 skill 相关请求扩大到设计 / 工程任务；只对显式 skill 创建 / 优化 / 封装请求生效。</rule>
<rule>不在终态汇报里列"本次读取的 skill 清单"；服从 no-skill-read-list 协议。</rule>
</non-goals>

<anti-patterns>
<anti-pattern>用户说"把这套流程封装成 skill"，agent 直接手写一个 SKILL.md 而不走 skill-creator。</anti-pattern>
<anti-pattern>命中 trigger-class 但跳过 description / 触发边界讨论，直接生成 frontmatter。</anti-pattern>
<anti-pattern>因为 skill-creator 不可用就静默降级，不在终态汇报标记需要补评测。</anti-pattern>
</anti-patterns>
</skill-creator-routing>`;
