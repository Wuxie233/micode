# Micode Project AGENTS.md

This file holds project-local agent guidance. Global agent policy still lives in `~/.config/opencode/AGENTS.md` and applies on top of this file.

## Design Philosophy

设计哲学约束（低耦合 / 模块化 / 高复用 / 轮子优先）的唯一权威来源是 `.mindmodel/architecture/coupling-reuse.md`。任何 brainstormer / planner / reviewer 阶段的设计或实现决策都应通过 `mindmodel_lookup` 读取该文件，不要在 prompt 或本文件中复制粘贴完整内容，避免三处 drift。

## User-Triggered Specialist Agents

micode 在主工作流（brainstormer / planner / executor）和对抗审查（critic）之外，提供五个用户显式召唤的专家辅助 agent。它们都是 read-only 子 agent，不进入 executor 循环，不参与 output-class 路由，不默认运行。

| Agent id | 中文角色 | 用途 |
|---|---|---|
| `product-manager` | 产品经理 | 需求模糊时用产品经理判断把请求收敛成 PRD：问题框定（Problem/Opportunity）、利益相关者、成功度量、范围边界（In/Out of Scope）、风险与假设、决策建议（build / build with adjustments / do not build 或 defer），保留 user stories 与 Given-When-Then 验收。最多 3 个澄清问题，每个带 A/B/C/D/E 选项与推荐默认；证据不足处显式 Cannot Assess。 |
| `software-architect` | 软件架构师 | 架构 / 数据模型 / 跨模块决策时给出 2-3 个备选方案、显式权衡和推荐选项；强制走 mindmodel_lookup / atlas_lookup 锚定耦合面。 |
| `ux-designer` | UX 设计师 | UI/UX 不满或新 UI 设计时按 WCAG 2.2 / Material Design 3 / Apple HIG / Core Web Vitals / Nielsen 10 / AI 透明性原则评审，按 severity (0-4) × frequency × business impact 排序。 |
| `architecture-quality-inspector` | 架构质检 | 对架构方案做质检：SOLID、循环依赖、抗模式、耦合约束；输出 P0/P1/P2/P3 finding 与三种终态判定（APPROVED / APPROVED with required fixes / CHANGES REQUESTED）。 |
| `rubric-reviewer` | Rubric 评审 | 对方案做多维评分：每维度 Excellent / Good / Acceptable / Poor / Failed，强制证据引用，不输出 1-10 总分。 |

### Dispatch rules

- User-triggered only。用户必须显式说「派产品经理」「派 UX 设计师」「summon software-architect」之类，主 agent 才能调用对应 subagent。任何情况下不允许 auto-spawn（never auto-spawn）。
- 主 agent 在合适阶段最多一次提示一行可派哪个 specialist；用户不响应或说继续就不再提（at most once per phase）。
- Specialists are NOT part of output-class routing. 不要为它们添加 `<output-class agent="...">` 路由块；它们与 location / explanation / diagnosis / mutation 分离。
- Specialists 不进入 executor 的 reviewer 循环。它们的 APPROVED / CHANGES REQUESTED / verdict 文字仅是人类综合材料，不是循环控制信号。
- 多 specialist 并行：用户明确同时召唤时最多 2 个并行；超过会出现 prompt fatigue 与综合困难。
- 主 agent 整合 specialist 输出后停留在讨论阶段；只有用户明确说「go / 进入落地 / proceed」才进入 lifecycle / planner / executor。

### Why these are NOT in output-class routing

`<routing-by-requested-output>` 把请求按"输出类别 + 是否带副作用"分到 location / explanation / diagnosis / mutation / direct-execution。Specialists 是用户的决策辅助，不是某种"输出类别"，也没有 mutation 副作用——把它们塞进 output-class 会污染既有路由语义并诱使主 agent auto-spawn。这是已知的 anti-pattern，明确禁止。

### Drift guard

`brainstormer.ts` 与 `commander.ts` 中的 `<specialist-dispatch>` 块为同一来源，必须 byte-identical（由 `tests/agents/specialist-routing.test.ts` 强制）；本节是 markdown 镜像，命名和语义需保持一致。

## Effect-First User-Facing Reports

主 agent（commander / brainstormer / octto）在用户可见的终态汇报里，必须把表达中心从"我做了什么"切到"你会看到什么效果，以及怎么验证它"。详细 prompt 规则见 `src/agents/commander.ts`、`src/agents/brainstormer.ts`、`src/agents/octto.ts` 的 `<effect-first-reporting>` block；本节是 markdown 镜像，给后续 prompt 编辑一个单源说明。

### 默认五段结构

终态汇报按以下顺序输出，section 标题用以下中文原文：

1. **预期表现**：用户现在会看到什么行为。1 句话或 2-3 个 bullet，说"是什么"不说"改了哪个文件"。
2. **你可以怎么验收**：用户用 2-4 个步骤自己验证（打开某页 / 跑某命令 / 检查某输出），不是 agent 内部 verify 脚本。
3. **已知限制 / 下一步**：没完成的部分、需要用户手动处理的事、已知边界。没有就写"无"。
4. **本次知识上下文**：本任务读取/确认/维护了哪些 Atlas 节点、Project Memory 条目、Mindmodel 主题，传给子 agent 的 context-brief 摘要长度。段尾三行固定状态：`Atlas status: <value>`、`Project Memory status: <value>` 和 `Capsule status: <value>`；Capsule status 取值为 `none|fresh|partially-stale|discarded|skipped:<reason>|blocked:<reason>`。

Working Context Capsule v2：commander / brainstormer / octto 在终态汇报前遵循 `findReusableContextCapsule` before `buildContextCapsule`（先 find 现有 capsule，必要时 build 后再报告）顺序；single subagent / Task / executor-direct 只消费下传 capsule，不把复用状态扩散到边界外。v1 lifecycle boundary priority 高于 v2 复用：优先匹配 `(lifecycle_issue, branch, worktree)`，缺少 lifecycle anchor 时才允许 `(conversation_anchor, branch, worktree)` 作为 fallback；OpenCode restart 导致 conversation_anchor lost 时必须报告 `Capsule status: none` 或 `skipped: no-conversation-anchor`。executor-direct receives but does not build/spawn capsule；任何 out-of-bound reuse 必须 `discarded`。
5. **实现记录**：commit / 测试 / issue / batch / 子任务等过程产物压缩为 1-2 行。

### Blocked / failed-stop 例外

- **blocked**：先输出"为什么阻塞"和"用户需要做什么"，再讲已完成的部分。不要让用户翻到末尾才发现下一步要他做什么。
- **failed-stop**：先输出失败结论和恢复建议，再讲过程产物。

### 何时不强行套模板

- 纯查询 / 状态查询 / 单行回答类任务可以一句话完成。
- 中间 checkpoint（不是终态）不需要套五段；只在用户可见的终态汇报触发。
- 用户明确要求"展开 commit / 测试 / 子任务"时，"实现记录"段可以展开到正常长度，但"预期表现"和"你可以怎么验收"仍然在前。

### 与其它规则的关系

- **不替代 completion-notify (QQ)**：QQ 是带外 ≤200 字符短消息；本节作用对象是 OpenCode 对话里的回复内容。
- **不替代 intent-classification**：新请求第一回合"意图: ..."声明仍然写在响应顶端，是 UX 路由信号，不是终态汇报。
- **不改变 executor / reviewer / planner 等 subagent 的内部报告格式**：subagent 仍然返回完整结构化输出，primary agent 在综合给用户时按本节压缩。

### Decision-minimal recovery response contract

- 面向用户的恢复 / 阻塞回复必须保持 decision-minimal：只包含需要用户判断的 decision、可验收的 acceptance、以及下一步 next-step；不要把内部排障过程当成终态汇报。
- `raw recovery hint`、`subagent raw reports`、reviewer checklist、git logs 默认留在内部协调链路；只有用户明确要求展开时才贴出相关原文。
- 遇到 semantic ambiguity 时，默认用 built-in question tool（内置 `question` tool）给出 compact options；plain chat 只用于 ultra-light 单句确认或工具不可用时的 fallback。

### Drift guard

`commander.ts` 与 `brainstormer.ts` 的 `<effect-first-reporting>` block 互为单源，必须 byte-identical（由 `tests/agents/effect-first-reporting.test.ts` 强制）。`octto.ts` 因 workflow 不同使用语义对齐但措辞贴合 octto 角色的版本，drift-guard 不强制 byte-identity，但仍然检查五个 section 标题和 blocked / failed-stop 例外存在。本节是 markdown 镜像，命名和段落顺序需保持一致。"本次知识上下文" subsection 由 `src/agents/knowledge-context-section.ts` 提供，必须在 commander / brainstormer / octto 中保持 byte-identical。

## Working-set Context Capsule (v4)

Working-set Context Capsule 是短生命周期、不可变、agent-driven 的工作集快照，用来把已读 source snapshots、source hashes、prior targeted reads、prior searches、Atlas / Project Memory / Mindmodel 查询摘要、do-not-repeat hints、rejected hypotheses、stale hints 与 confirmed facts 放进后续 subagent 的 user prompt TOP。它是 not durable knowledge，不替代 `context-brief`、Atlas、Project Memory、review policy 或测试输出。

默认取向是 context-rich-first / 宁多不少：优先携带更多 hash-matched、fresh、project-relevant 且 secret-safe 的 source context 来减少 agent 重读；large copied file content 在预算内可接受，但仍由 agent 判断 reuse / targeted reread / new search。

### 复用边界

- Read-only / 只读分析任务在 capsule 内存在 hash-matched source snapshot 且内容 sufficient 时，MAY skip exact rereads；这只是跳过重复读取，不代表跳过推理或验收。
- Mutation implementers MUST targeted-read the exact target file before editing，即使 capsule 是 fresh；任何 hash-mismatched、partial、missing 或 stale source 都必须 targeted reread 后才能依赖。
- Reviewers MUST targeted-read changed files、tests、contracts、behavior / commitment source，再做批准；capsule 只能作为 warm start。
- stale hints 只说明哪里可能需要 targeted reread；worker must not trust stale content，也不能指示 worker 继续使用 stale full bodies。

### Capsule Reuse Metrics

终态报告若消费了 capsule，记录本地描述性指标，不替代 `Capsule status`、测试结果或 reviewer findings：

- `reused_files`：从 hash-matched capsule snapshot 复用的文件数。
- `skipped_rereads`：因 read-only 且 sufficient 而跳过的重复读取数。
- `targeted_rereads`：按 mutation / reviewer / stale-hint / hash mismatch 要求执行的定向重读数。
- `new_searches`：因 uncovered scope 或 stale hints 触发的新搜索数。

### 不引入

- no automatic cache controller：复用由 agent 判断，不引入自动 cache controller 或强制缓存命中流程。
- no stale full bodies / secrets / unbounded dumps：capsule 可以保存预算内的 fresh project source context，但不存 stale full bodies / 过期全文 / credentials / raw logs / private URLs / Authorization headers。
- no resume_subagent/lifecycle changes：不改 `resume_subagent` 语义，不 fork live session，不改 lifecycle recovery / commit / finish 行为。

### Drift guard

本节是 markdown mirror。Prompt 单源在 `src/agents/context-capsule-protocol.ts` 及注入它的 coordinator prompts；`tests/agents/context-capsule-protocol.test.ts`、`tests/agents/context-capsule-drift-guard.test.ts` 与 `tests/agents/agents-md-context-capsule-working-set.test.ts` 共同守护 working-set capsule 边界、metrics 字段、stale-hint 处理和 non-goals。

## Context Capsule Warmup Before Fan-out

micode 支持在并行 `spawn_agent` fan-out 前做一次可选 Context Capsule warmup：coordinator 先把即将注入 worker user prompt TOP 的 capsule prefix 发送给同一目标模型，让 provider 预热上下文缓存；真正的 worker prompt 仍按原注入契约执行，不改变 worker session、任务语义或 reviewer 流程。

### 默认与触发边界

- 默认开启：`config.subagent.capsuleWarmup.enabled = true`；只有 primary / coordinator dispatch path 已经决定 fan-out 且配置满足阈值时才可请求 warmup。
- coordinator-owned：warmup 只能由 `spawn_agent` runtime / coordinator-owned fan-out preflight 触发；Leaf agents、implementers、reviewers and other workers do NOT trigger capsule warmup。
- 不改变最终注入：worker 的最终 prompt 仍携带 exact `<context-capsule>...</context-capsule>` block at user prompt TOP before spawn-meta/context-brief/task instructions。

### Prompt 与 READY-only 契约

- Warmup request MUST reuse the same byte-identical prefix that will later be injected at user prompt TOP for workers, then append exactly: `Reply READY only.`
- READY-only 返回只表示 provider 已接收该上下文；它不是任务执行结果，不可写入 Project Memory / Atlas，也不可替代 worker 的 targeted-read、验证或 reviewer 结论。
- non-READY、timeout、error、missing cached-token metadata 都按 fail-open 处理：继续正常 fan-out，并在诊断里记录原因。

### Safety / non-goals

- Warmup is no session fork / no live worker / not `resume_subagent`：不 fork live session，不改变 lifecycle recovery semantics，不改变 Octto auto-resume，不创建隐式 continuation。
- no hidden KV cache / no automatic cache controller：不新增项目级 KV cache、跨任务持久缓存或 secret-bearing cache；只依赖 provider 自身的 prompt cache 机会。
- 复用 Working-set Capsule safety boundary：不得预热 stale full bodies、unbounded dumps、credentials、tokens、private URLs、raw logs、Authorization headers 或 `.env` style values。

### Metrics / reporting

- Warmup metrics 与 Capsule Reuse Metrics 分离；runtime 可输出 `Capsule warmup: ...` diagnostic，终态报告原样转述，不把它算作 worker consumption。
- 指标必须 unavailable-aware：`latency_ms=<number|unavailable>`、`cached_tokens=<number|unavailable>`、`fanout=<number>`、`model=<value|unavailable>`、`provider=<value|unavailable>`；不可用时写 `unavailable`，不得伪造。
- `cached_tokens` 只记录 provider 暴露的缓存命中信号；缺失时仍是正常结果，不影响 fanout。

### Source / drift guard

设计与协议来源：`src/agents/context-capsule-protocol.ts`、`src/agents/context-capsule/warmup/*`、`src/tools/spawn-agent/tool.ts`、`src/utils/config.ts`、`src/agents/knowledge-context-section.ts`。测试引用：`tests/agents/context-capsule-warmup-protocol.test.ts`、`tests/tools/spawn-agent/capsule-warmup*.test.ts`、`tests/agents/agents-md-context-capsule-warmup.test.ts`。本节是 AGENTS.md markdown mirror，命名和关键 token 需与 prompt / config / tests 保持一致。

## Behavior 段约定

micode 在 brainstorm / planner / executor / reviewer / 终态汇报 5 个阶段加入轻量 BDD 防漂移层，把"用户可见行为承诺"显式落到 design.md 末尾的 `## Behavior` 段。完整 prompt 协议片段单源在 `src/agents/brainstormer.ts`（`<behavior-section-maintenance>` 与 finalizing 产出规则）、`src/agents/planner.ts`（`<behavior-mapping-rules>` 与 skeleton-template `## 行为承诺映射` 段）、`src/agents/executor.ts`（`<context-brief>` 行为指向 + `<behavior-checkpoint-maintenance>` 块）、`src/agents/reviewer.ts`（`<behavior-drift-detection>` 块 + Findings 行为一致性子项）、`src/agents/brainstormer.ts` 与 `src/agents/commander.ts` 的 `<effect-first-reporting>` 内 `<behavior-alignment>` 子块（byte-identical 镜像）。本节是 markdown 镜像，不复制完整 prompt 文本，避免与 prompt 单源 drift。

### design.md 第 10 个可选段

design.md 既有 9 段（Problem Statement / Constraints / Approach / Architecture / Components / Data Flow / Error Handling / Testing Strategy / Open Questions）顺序不变；`## Behavior` 作为可选第 10 段追加在末尾。

格式：自由（bullet / 段落 / 三段式都可），无强制结构、无强制 ID、无强制字数。建议每条 bullet 描述一条用户可见行为或验收方式。

省略条件：quick-mode / 运维 / executor-direct / 用户显式跳过 时整段可省略。

Atlas 关联用一行自然语言注明，不引入 `atlas_target` frontmatter 字段。

### 5 阶段闭环

| 阶段 | 机制 |
|---|---|
| brainstorm | brainstormer 在 finalizing 主动产出 `## Behavior` 段 + 立即 `atlas_lookup` 评估 atlas/20-behavior 关联；架构层级行为决策时 `project_memory_promote` decision |
| planner | plan.md 文件开头自动产出 `## 行为承诺映射` 段（自然语言列出每条 Behavior 对应的 task；漏覆盖时显式说明理由）；不引入新 task 字段 |
| executor | context-brief `<confirmed>` 段加一行「本次 Task 对应的行为承诺」；每个 batch reviewer 通过后判断是否 Maintain atlas/20-behavior |
| reviewer | `**Findings**` 段加「行为一致性」子项（默认 ✓ 一句话过；明显漂移升级 ⚠️ + CHANGES REQUESTED）；可复用漂移教训以 "Behavior observation: drift-lesson — ..." 一行 escalate 给 executor / primary agent |
| 终态汇报 | brainstormer / commander 的 `<effect-first-reporting>` 五段内「预期表现」与「你可以怎么验收」与 design.md `## Behavior` 段语义一致；不新增 section 标题 |

### 全 agent 驱动 + 用户角色

- 用户从不直接编辑 `atlas/` / Project Memory SQLite / `thoughts/` 文件。
- 用户想改 atlas 节点 → 跟 agent 说「`atlas/20-behavior/X` 改成 Y」→ agent 完成实际修改。
- 用户想查行为历史 → 跟 agent 说「查 X 行为的历史决策」→ agent 调 `project_memory_lookup`。
- 用户想清理 PM 条目 → 跟 agent 说「忘掉 X」→ agent 调 `project_memory_forget`。
- Atlas / Project Memory 维护全部由 agent 在 prompt 协议里自动完成；用户在终态汇报「本次知识上下文」段就能看到所有变化。

### 不引入

- 不引入 Gherkin / `.feature` 文件 / BDD 测试框架。
- 不引入 `scenarios[]` frontmatter 数组。
- 不引入 `atlas_target` 字段。
- 不引入 `atlas-behavior:<slug>` Project Memory entity 前缀约定。
- 不引入 sink-to-Atlas 自动化流程（不触碰 `tests/lifecycle/atlas-boundary.test.ts` 边界）。
- 不引入新 byte-identical 镜像（仅复用 `<effect-first-reporting>` 既有 brainstormer ↔ commander 镜像）。
- Behavior 层本身不引入新 task 字段；planner task 节点字段在 ## Planner Boundary-First Task Contract 段单独管理。
- 不引入覆盖率仪表盘 / `Scenario coverage: N/M` 状态行。
- 不引入 `## Behavior` 段格式校验器（自由格式）。

### Drift guard

`src/agents/brainstormer.ts` 与 `src/agents/commander.ts` 的 `<effect-first-reporting>` 块内 `<behavior-alignment>` 子块仍受既有 `tests/agents/effect-first-reporting.test.ts` byte-identical drift-guard 保护。其它 `<behavior-section-maintenance>` / `<behavior-mapping-rules>` / `<behavior-checkpoint-maintenance>` / `<behavior-drift-detection>` 块各自只存在于一个 agent prompt 中，不引入新 byte-identical 镜像；新增小型 grep-based 单元测试 `tests/agents/behavior-layer.test.ts` 守护关键字符串落地。本节是 markdown 镜像，命名和段落顺序需保持一致。

## Goal Contract v1 约定

micode 在 brainstorm / planner / executor / reviewer / 终态汇报 5 个阶段加入 Goal Contract v1 一等 workflow contract 层。它在 design 阶段被定义为可核对的完成判据，在 planner 阶段被映射到 task 和 evidence，在 executor 阶段以 slice 形式下传到 context-brief，在 reviewer 阶段被 goal-consistency gate 审计，在终态汇报中以 evidence-aware 核对表呈现给用户。完整 prompt 协议片段单源在 `src/agents/brainstormer.ts`（`<goal-contract-section-maintenance>` 块 + `<section name="Goal Contract" optional="true">` design-template 段 + finalizing phase action）、`src/agents/planner.ts`（`<goal-contract-mapping-rules>` 块 + skeleton-template `## Goal Contract 映射` 段）、`src/agents/executor.ts`（`<context-brief>` 内 `本次 Task 对应的 Goal Contract slice` 字段 + parse-plan plan-unfit check）、`src/agents/reviewer.ts`（`<goal-consistency-gate>` 块 + Findings `Goal Contract 一致性` 子项）、`src/agents/brainstormer.ts` 与 `src/agents/commander.ts` 的 `<effect-first-reporting>` 内 `<goal-contract-checkoff>` 子块（byte-identical 镜像）、`src/agents/octto.ts` 的 effect-first 语义对齐。本节是 markdown 镜像，不复制完整 prompt 文本，避免与 prompt 单源 drift。

### design.md 第 11 个可选段

design.md 既有 10 段（Problem Statement / Constraints / Approach / Architecture / Components / Data Flow / Error Handling / Testing Strategy / Open Questions / Behavior）顺序不变；`## Goal Contract` 作为独立顶级段追加：位于 frontmatter 之下、`## 承诺清单 / Commitments` 段之后、`## Problem Statement` 段之前。

格式：6 项子结构（**Objective** / **Non-goals** / **Acceptance items (AC1, AC2, ...)** / **Required evidence** / **Blocker policy** / **Completion rule**）。自由 markdown 但建议保留这 6 个子标题以便 planner / reviewer 机器解析。

省略条件：quick-mode / 运维 / executor-direct / 用户显式跳过 时整段可省略。

Goal Contract 是 **一等 workflow contract**，不是 Commitments / Behavior 的普通别名：

- Commitments 段：用户原话引用 + sub-decision 决策点（叙事性、按用户视角）。
- Behavior 段：用户可见行为承诺（行为侧、按交互场景）。
- **Goal Contract 段：结构化完成判据（验收侧、按 AC + evidence + Blocker / Completion 规则）**。

三者可同时存在，互不替代。终态核对以 Goal Contract 为主（结构化可验），需求核对表（基于 Commitments）为辅。

### 5 阶段闭环

| 阶段 | 机制 |
|---|---|
| brainstorm | brainstormer 在 finalizing 主动产出 `## Goal Contract` 段 + 立即 `project_memory_lookup` 评估历史 decision / lesson / risk |
| planner | plan.md 文件开头自动产出 `## Goal Contract 映射` 段（每条 AC → task(s) + evidence pointer + 复述 Completion / Blocker rule）；缺映射 ⇒ plan-unfit |
| executor | context-brief `<confirmed>` 段加一行「本次 Task 对应的 Goal Contract slice」(AC + evidence + completion 摘要 + blocker 摘要)；parse-plan 阶段同步检测 AC 漏映射作为 plan-unfit；每个 batch reviewer 通过后聚合状态 |
| reviewer | `<goal-consistency-gate>` 块审计五类违规：evidence-missing / acceptance-missing / false-complete / blocker-crossed / completion-rule-conflict；`**Findings**` 段加「Goal Contract 一致性」子项 |
| 终态汇报 | brainstormer / commander 的 `<effect-first-reporting>` 内 `<goal-contract-checkoff>` 子块（byte-identical 镜像）输出 `| AC | 状态 | Evidence | 备注 |` 表格，状态五态 `✓ complete / ⚠️ partially-complete / ✗ evidence-missing / ⏸ deferred / ⛔ blocked`；octto 语义对齐 |

### 全 agent 驱动 + 用户角色

- 用户从不直接编辑 `thoughts/shared/designs/*.md` 的 `## Goal Contract` 段（除非用户选择手动编辑）；agent 在 brainstorm 阶段产出，用户在对话中确认 / 修改。
- 用户想在 design.md 中添加 / 修改 AC → 跟 agent 说「加一条 AC：...」→ agent 完成实际修改。
- 用户想看当前任务的 Goal Contract 状态 → 跟 agent 说「核对一下 Goal Contract」→ agent 在下次汇报中输出 `Goal Contract 核对表`。
- Goal Contract 维护全部由 agent 在 prompt 协议里自动完成；用户在终态汇报「你可以怎么验收」段的核对表就能看到所有 AC 状态与 evidence。

### 不引入

- **不引入独立 DB / 平行 truth source**：Goal Contract 复用 design.md / plan.md / executor context-brief / reviewer findings / effect-first 报告，不建立新存储。
- **不优先做 `/goal` slash command**：v1 是 workflow contract，命令入口（如有需要）以后再做。
- **不做后台 long-running runtime continuation loop**：v1 不实现 Codex 式 long-running continuation；用户的 "continue" 仍然走现有 Bounded Upstream Continuation Retry 路径或人工触发。
- **不替换 lifecycle**：lifecycle 继续负责 issue / worktree / artifact / commit / finish；Goal Contract 作为完成契约被 lifecycle 索引（通过现有 `lifecycle_record_artifact(kind="design", ...)` 机制），不改 issue body schema。
- **不绕过授权边界**：destructive / restart / commit / push / deploy 仍受现有授权与 lifecycle 规则约束；Goal Contract 不引入新授权能力。
- **不靠单一自然语言 evaluator**：完成必须由结构化 evidence 支撑（test path / file diff / behavior demo / reviewer signoff）；辅助 evaluator 在 v1 不引入。
- **不引入新工具**：不注册 `goal_create` / `goal_complete` / `goal_evaluate` / `goal_lookup` / `goal_promote` 等 plugin tool；由 `tests/agents/goal-contract-non-expansion.test.ts` 强制守护。
- **不引入新 task 字段**：plan task 节点字段 (File / Test / Depends / Domain / Atlas-impact / Review policy / Coupling surface / Reused wheels / New wheel justification) 保持不变；Goal Contract slice 是 context-brief 内的字段，不是 task 节点字段。
- **不引入新 byte-identical 镜像**：仅复用 brainstormer ↔ commander 既有 `<effect-first-reporting>` 镜像（已被 `tests/agents/effect-first-reporting.test.ts` 守护）；其它 prompt 块各自只存在于一个 agent prompt 中。
- **不引入覆盖率仪表盘 / completion percentage**：状态是离散五态，不是百分比；不引入 `5/6 AC complete` 数字仪表盘。
- **不引入 `## Goal Contract` 段格式校验器**：6 项子结构是建议格式，不是机器校验 schema。

### Drift guard

`src/agents/brainstormer.ts` 与 `src/agents/commander.ts` 的 `<effect-first-reporting>` 块内 `<goal-contract-checkoff>` 子块受既有 `tests/agents/effect-first-reporting.test.ts` byte-identical drift-guard 保护。其它 `<goal-contract-section-maintenance>` / `<goal-contract-mapping-rules>` / `<goal-consistency-gate>` 块各自只存在于一个 agent prompt 中，不引入新 byte-identical 镜像；新增 grep-based 单元测试 `tests/agents/goal-contract.test.ts` 守护关键字符串落地，`tests/agents/goal-contract-non-expansion.test.ts` 守护"不引入新工具 / 命令 / DB / loop"四条硬约束。本节是 markdown 镜像，命名和段落顺序需保持一致。

## Prompt-Tool Contract Drift Guard

micode 在 v3 引入一条结构性约束：任何 `src/agents/**/*.ts` prompt 模板字符串里以反引号 + 命令式上下文（"call X" / "调用 X" / "invoke X" / "use X tool" / "via X"）出现的 callable 名字，必须 ⊆ `src/index.ts` `tool: { ... }` 实际注册的工具名 ∪ 显式 allowlist。Drift guard 单源是 `tests/agents/prompt-tool-contract.test.ts`；allowlist 是该测试文件内一个清楚命名的常量（`PROMPT_CALLABLE_ALLOWLIST`），收录 subagent_type 名、slash command 名、以及文档示例性引用。

历史背景：v2 设计阶段把内部 TS 函数 `findReusableContextCapsule` / `buildContextCapsule` / `resolveConversationAnchor` / `evaluateContextCapsuleFreshness` 直接写进 prompt 当 callable，但它们从未注册成 OpenCode plugin tool。结果 agent 看到 prompt 要求"call findReusableContextCapsule"时回答"工具没暴露，我不能直接调用"，v2 复用机制实际从未被主动触发。v3 把前两个函数升级为真实的 plugin tool `find_reusable_context_capsule` / `build_context_capsule`（snake_case，照搬 spawn_agent 模式），后两个改写为 narrative。同时引入本 drift guard 防止同型 contract gap 再发。

本节是 markdown 镜像。Prompt 单源以各 agent prompt 与 `src/index.ts` 注册表为准；drift 由 `tests/agents/prompt-tool-contract.test.ts` 强制。不引入新 byte-identical 镜像。

## Sub-decision Identification 约定

micode 在需求理解阶段显式识别架构子决策，避免把隐藏选择静默推进到 design / plan / executor。`brainstormer 在 understanding 阶段必须主动 enumerate 所有 architectural sub-decision 并 batched ask user`，但不得把执行阶段变成频繁打断用户的问答流程。

### 识别范围与提问通道

- `启发式扩展清单`：遇到数字参数 / max 上限 / 默认值 / 阈值 / 策略选择 / 命名 contract / 数据模型字段 / 外部依赖 / breaking 与否，以及全局 AGENTS.md `Decision Autonomy` 表右列列出的高影响决策时，都应作为候选 sub-decision 识别。
- channel selection reuses existing `Interactive Question Tools` table（三档表，question-tool-first）：极轻量（单一 yes/no 口头 / 单句澄清 / 告知式）走 plain chat；**默认结构化提问**（≤8 题 batched / pick_one / pick_many ≤4 / 短输入 / 单次破坏性 confirm / 需即时回填）走**内置 `question` 工具**；重型场景（长 diff / 长 plan / 长 markdown review / 多分支 brainstorm / pick-many >8 / ranking / slider / 异步等待 / 9+ 题）走 octto。批量提问首选内置 `question` 工具，不要把结构化决策塞进 plain chat。
- quick-mode / 运维 / executor-direct can skip phase；这些路径只保留必要安全确认，不强制展开 sub-decision 枚举。

### 遗漏后的 fallback

- omission fallback: planner / executor / reviewer / implementer use 最保守 / 最不破坏现有结构 / 最易回滚 default, executor aggregates terminal report。
- hard constraint execution does not interrupt user; leaf agents escalate via `Sub-decision observation: missing`。leaf agent 只报告遗漏与使用的保守默认，不直接追问用户。

### Drift guard

单源在 `src/agents/brainstormer.ts` `<sub-decision-identification>`；本节是 markdown mirror guarded by grep-based `tests/agents/sub-decision-and-checkoff.test.ts`。不新增 byte-identical mirror。

## Requirement Check-off 约定

micode 的终态汇报必须把需求承诺与实际结果对齐，让用户能直接看到哪些需求已满足、哪些存在偏差。brainstormer / commander / octto terminal report `你可以怎么验收` contains `需求核对表`, against design.md `## 承诺清单 / Commitments`, states ✓ / ⚠️ / ✗。

### 承诺来源与核对格式

- design.md 的 `## 承诺清单 / Commitments` is reference source, frontmatter below and before Problem Statement, free format, quick-mode optional。它记录本轮明确承诺的用户可见需求或验收点，不是新的严格 schema。
- `你可以怎么验收` 段中的 `需求核对表` 至少使用以下表头示例：`| 需求 | 状态 | 备注 |`。
- known deviations must be surfaced as ⚠️/✗；不能把未完成、部分完成或设计中放弃的需求藏在实现细节里。
- 当 brainstormer 漏问 sub-decision、后续阶段使用保守默认时，终态 `实现记录` 增加 `本次按默认决定的事项` substructure，列出默认项与理由。

### 不引入

- brainstormer ↔ commander effect-first uses existing byte-identical drift-guard; octto semantic alignment only。
- no new byte-identical mirror, no check-off format validator, no coverage dashboard。

### Drift guard

Drift guard source in effect-first blocks；本节是 markdown mirror，grep-based test guards mirror（`tests/agents/sub-decision-and-checkoff.test.ts`）。

## Lens Swarm Discovery / Adversarial Review

Lens Swarm protocol 是 workflow-sensitive 设计和泛化对抗审查的轻量多视角发现机制：coordinator 可并行派多个窄视角 `brainstorm-scout`，先收集风险、边界、drift guard 与改进建议，再做 synthesis。它是 read-only discovery/review mechanism，不是 execution mechanism。

### `brainstorm-scout`

- `brainstorm-scout` 是 read-only subagent：只读、搜索、lookup；不写文件、不提交、不部署、不重启、不推进 lifecycle。
- 每个 scout 只接收一个 lens（如 `history-archaeology` / `entrypoint-boundary` / `regression-drift-guard` / `safety-recovery` / `minimal-scope-yagni` / `contract-integration`），输出短 findings、Cannot Assess 与 synthesis notes。
- `brainstorm-scout` 不进入 executor output-class routing，不参与 implementer/reviewer cycle，也不输出 `APPROVED` / `CHANGES_REQUESTED` reviewer-loop verdict。

### Discovery Swarm

- brainstormer 对复杂设计、跨模块变更、agent prompt / lifecycle / planner / executor / reviewer contract / runtime / safety 变更，进入 planner 前应先用 Discovery Swarm 发现风险。
- synthesis 后，采纳内容进入 design.md 的 Constraints / Approach / Components / Testing Strategy / Open Questions；未采纳和 Cannot Assess 需要说明原因。

### Adversarial Swarm 与 critic 兼容

- 用户泛化说「对抗性审一下 / 找几个 sub 看看 / 红队过一下」且未显式指定 role 时，默认走 Adversarial Swarm。
- 用户显式指定 `critic` 或 role 名（`archaeologist` / `conservative` / `redteam` / `yagni` / `cross-family`）时，仍走既有 `critic` role 路径，不被 swarm 改写。
- 用户同时要求 swarm + critic role 时可以组合，但 synthesis 必须区分 scout findings 与 critic findings，并停在讨论阶段等待用户明确 go/proceed。

### Planner / Executor / Reviewer review policy

- planner 必须把 swarm / critic / design 中的 risk observation 映射到 task review policy：reviewer mandatory / reviewer-skip eligible / mandatory reason。
- executor 只能按 whitelist 独立验证低风险 reviewer skip；implementer 不能自行决定 skip reviewer。
- 高风险 surface 永远 reviewer mandatory：`src/agents/**` prompt、lifecycle/runtime/deploy/recovery、planner/executor/reviewer contract、Behavior/Commitments、secrets/safety/security/auth、concurrency/retry/cache/error handling、任何 risk observation。
- executor 无法判断时默认 full reviewer，并在 batch summary / 终态实现记录中说明 reviewer coverage 与 skipped low-risk tasks。

### Drift guard

本节是 markdown mirror。Prompt 单源以 `src/agents/lens-swarm-protocol.ts` 和各 agent prompt 为准；`tests/agents/agents-md-lens-swarm.test.ts` 与 `tests/agents/lens-swarm-drift-guard.test.ts` 用 grep-based 关键字符串防漂移，不新增 byte-identical prompt mirror。

## Planner Boundary-First Task Contract

micode 把 planner 写计划的优先级从「为了凑并发数量而机械按文件切分」改为「先识别语义 / 耦合 / 复用 / contract 边界，再在这些边界内最大化并发」。完整 prompt 协议块单源在 `src/agents/planner.ts`（`<boundary-first-precedence>` + 扩展后的 `<task-node-format>` + 新增的 `<principles>` / `<never-do>` 条目）、`src/agents/executor.ts`（`<context-brief>` 加 3 行哲学字段 + `<construction-flow>` 加 Plan-unfit check）、`src/agents/reviewer.ts`（新增 `<coupling-reuse-review>` 块 + `<checklist>` 新增 `coupling-reuse-consistency` 子项）。本节是 markdown 镜像，不复制完整 prompt 文本。

### Planner task 节点字段

每个 plan task 节点在既有 `File / Test / Depends / Domain / Atlas-impact / Review policy` 之外，强制再加三项哲学字段：

- `Coupling surface`: 一句话指明本 task 触碰的模块 / 文件 / 接口 / schema / cache 层。boundary-first 强制字段，缺失即 plan 不合格。
- `Reused wheels`: 一句话指明本 task 复用的已有 helper / module / pattern，列出名字或路径。boundary-first 强制字段，缺失即 plan 不合格。
- `New wheel justification`: 若 task 引入新抽象，给出"为什么没有现成 wheel"的理由；若 task 不引入新抽象，写 "no new wheel"。boundary-first 强制字段，"none" 不是合法值（要么是理由，要么是 "no new wheel"）。

权威哲学单源仍是 `.mindmodel/architecture/coupling-reuse.md`。planner / reviewer 通过 `mindmodel_lookup` 读取，不在 prompt 或 AGENTS.md 中复制完整哲学文本。

### 边界优先优先级

边界优先级在 planner prompt `<boundary-first-precedence>` 块中明确：semantic / coupling / reuse / contract boundaries outrank one-file and maximum-parallelism heuristics。换言之，若两个 task 共享一个耦合面（同一个 prompt contract / 同一个 schema / 同一个 workflow contract / 同一个 shared type），它们 MUST 走相同 batch 顺序或合并为同一 task；不允许仅为了让更多 implementer 并行而把强耦合 task 放进同一并发 batch。

### Executor / reviewer 消费链路

- Executor 在 `parse-plan` 阶段从每个 task 抽取三项字段，连同 Review policy / Atlas-impact / 行为承诺 一起放进 `<context-brief><confirmed>` 块下传给 implementer 与 reviewer。
- 任一 task 缺失三项字段中任意一项，executor 立即 BLOCK 该 task 并在终态报告中聚合 "Plan unfit: missing <field>"；不允许 implementer / reviewer 凭猜测补全。
- Reviewer 在 `<coupling-reuse-review>` 块中按 surface-crossed / wheel-bypassed / undeclared-wheel / wheel-scope-exceeded / plan-unfit 五类违规判定，发现违规升级为 CHANGES REQUESTED。
- Reviewer-skip 政策不变：低风险 task 仍可 skip，但 `src/agents/**` prompt / planner/executor/reviewer contract / concurrency-retry-cache / error handling / lifecycle-runtime-recovery / security-auth-secrets 等 `<mandatory-reviewer-surfaces>` surface 上的 task 永远 mandatory，三项字段检查不可被 skip 掩盖。

### 范围限定

本契约**只**改 prompt / AGENTS.md 镜像 / 对应 drift-guard test。不动 `spawn_agent` runtime、不动 batch-first parallel fan-out、不动 Promise.allSettled 执行语义、不动 lifecycle recovery、不动 deploy / restart。历史 Project Memory `lifecycle-identity-resolution` 决策 "No executor/planner/reviewer flow changes"（来自 #98）在本上下文中视为局部范围约束，本次明确不扩大到 runtime flow change。

### Drift guard

`src/agents/planner.ts`、`src/agents/executor.ts`、`src/agents/reviewer.ts` 三处各自为单源，互相不引入 byte-identical 镜像；对应 drift guard 路径包括 `tests/agents/planner-boundary-first.test.ts`、`tests/agents/executor-boundary-context-brief.test.ts`、`tests/agents/reviewer-coupling-reuse.test.ts`、`tests/agents/agents-md-planner-boundary-first.test.ts`，由现有/计划中的 grep-based 测试守护本契约关键字符串落地。本节是 markdown 镜像，命名和段落顺序需保持一致。

## Atlas Shared Mental Model

Project Atlas (`atlas/`) 是人和 AI 共享的项目心智模型。任何想要全局理解 micode 的人或 agent，最该先读 Atlas。Atlas 不是 AI 私有缓存、代码索引或 lifecycle 副作用。

完整 prompt 协议块在 `src/agents/atlas-mental-model.ts` 导出的 `ATLAS_MENTAL_MODEL_PROTOCOL` 字符串中，brainstormer / planner / executor / reviewer / commander / octto 通过模板字面量统一注入。本节是 markdown 镜像，不复制完整协议文本，避免与 prompt 单源 drift（drift-guard 由 `tests/agents/atlas-mental-model.test.ts` 与 `tests/agents/atlas-protocol-injection.test.ts` 强制）。

### 协议四步

1. **Read**：非平凡任务开始时读取 atlas-context（自动注入）和按需 `atlas_lookup`，优先关注 `00-index`、`10-impl`、`20-behavior`、`40-decisions`、`50-risks`。把读到的节点写进终态"本次知识上下文 - 读取"段。
2. **Maintain**：在 batch 完成 / 决策拍板 / lifecycle 阶段切换等 checkpoint 主动写或更新节点。冲突 / 人工编辑走 challenge / delta fallback (`thoughts/shared/atlas-deltas/`)。
3. **Verify**：reviewer 与 executor 在批次完成时检查代码 diff 与对应节点 claim 是否一致；leaf agent 发现冲突通过 "Atlas observation: stale-detected" 单行 escalate，executor 决定本批次内修补还是登记为 stale。
4. **Report**：终态汇报包含一行 `Atlas status: <value>`，并把 Read / Maintain / Verify 关键事实压缩进"本次知识上下文"段。

`atlas-compiler` 与 `/atlas-refresh` 降级为辅助批量整理 / 历史 reconcile 路径，不在日常开发主路径触发。Atlas update 主路径是 agent 在任务中 Maintain。

### 状态取值

终态 "本次知识上下文" 段必须包含一行 `Atlas status: <value>`，取值之一：`consulted` / `read-only` / `maintained` / `verified` / `no-change` / `delta-created` / `stale-detected` / `conflict` / `blocked` / `cannot-assess`。新增 `read-only` / `maintained` / `verified` / `conflict` 与 Read/Maintain/Verify/Report 协议对齐。

### Lifecycle 边界

Lifecycle 是 source provider only。`lifecycle_finish`、`lifecycle_commit` 与任何 hook 都不允许自动 spawn `atlas-compiler` 或写 Atlas vault。`src/atlas/finish-spawn.ts`、`src/atlas/spawn-receipt-marker.ts`、`src/atlas/handoff-marker.ts` 与 `atlas-compiler` / `atlas-worker-*` agent 均为 user-triggered-only，由 `/atlas-refresh` 或人工指令触发；grep-based boundary 测试见 `tests/lifecycle/atlas-boundary.test.ts`。

### 中文优先

节点名 / H1 / H2 / 正文 / summary / behavior / rationale / risk 中文优先。机器语法保留英文：frontmatter keys、IDs、wikilink syntax、file paths、tool names、command names、source pointers、test names、code symbols、fenced code 内容。Chinese-content guard 由 `src/atlas/chinese-content-guard.ts` 提供，是 hint，不阻塞写入。

### Drift guard

`src/agents/atlas-mental-model.ts` 是协议唯一权威来源；本节是 markdown 镜像，命名和段落顺序需保持一致。

## Project Memory Active Maintenance

Project Memory 是项目级的"为什么 / 选了什么"记忆（SQLite 中的 decisions / lessons / risks / open questions）。它与 Atlas（共享心智模型，markdown vault）和 Mindmodel（代码风格约束，.mindmodel/）分工不同：

- **Atlas** 回答"现在的项目是怎样组织的"。
- **Project Memory** 回答"我们之前为什么这么选 / 踩过什么坑 / 留下了什么 open question"。
- **Mindmodel** 回答"代码具体应该怎么写"。

完整 prompt 协议块在 `src/agents/project-memory-protocol.ts` 导出的 `PROJECT_MEMORY_PROTOCOL` 字符串中，brainstormer / planner / executor / reviewer / commander / octto 通过模板字面量统一注入。本节是 markdown 镜像。

### 协议四步（与 Atlas 对称）

1. **Read**：非平凡任务开始时调用 `project_memory_lookup` 查相关主题，把读到的条目写进"本次知识上下文 - 读取"。
2. **Maintain**：在任务过程中主动 `project_memory_promote`：拍板的 decision、可复用 lesson、新增 risk、留下的 open question；带 source pointer (design/plan/ledger/lifecycle/manual)。
3. **Verify**：reviewer 检查代码是否覆盖、违反或 supersede 某条 active decision；触发 active risk 边界时升级为新的 decision/lesson。
4. **Report**：终态"本次知识上下文"段固定一行 `Project Memory status: <value>`，取值 `read-only` / `wrote-decision` / `wrote-lesson` / `wrote-risk` / `wrote-open-question` / `no-change` / `cannot-assess`。

### Lifecycle 边界

Lifecycle 不再自动 promote ledger 或 issue body 进 Project Memory。`config.projectMemory.promoteOnLifecycleFinish` 默认值为 `false`；保留 opt-in 字段是为了支持极少数实验场景，不作为日常路径。grep-based 边界测试见 `tests/lifecycle/project-memory-boundary.test.ts`。

### 父子协同 (Context Brief)

executor 给 implementer / reviewer 派任务时 prompt 中固定含 `<context-brief>` 块，下传已读 Atlas 节点 / Project Memory 条目 / Mindmodel 主题 / 已确认环境 / contract 路径。子 agent 默认信任 brief，不重复 lookup；冲突时 escalate "Brief mismatch" 由 executor 处理。完整规范见 `src/agents/executor.ts` `<context-brief>` 块。

### Drift guard

`src/agents/project-memory-protocol.ts` 是协议唯一权威来源；`tests/agents/project-memory-protocol.test.ts` 强制 6 个主 / 协调 agent 都注入该协议。本节是 markdown 镜像，命名和段落顺序需保持一致。

## Autonomous Lifecycle Recovery

Lifecycle 工具（`lifecycle_finish` / `lifecycle_commit` / `lifecycle_current` / `lifecycle_resume` / `lifecycle_recovery_decision`）在失败时输出结构化 `### Recovery hint` 段。primary agent（brainstormer / commander）按 hint 在最多 3 轮内自主恢复；planner / executor 在自身职责范围内最多 2 轮。

### Failure kinds and recommended actions

| failure_kind | recommended_next_action | 含义 |
|---|---|---|
| `ambiguous_lifecycle` | `clean_stale_records` / `ask_user` | 多个 active lifecycle，按 stale 标记分流 |
| `stale_record` | `clean_stale_records` | record 与 GitHub / 仓库现状脱节 |
| `record_missing` | `resume_issue` | 本地缺记录，从 issue body 重建 |
| `invalid_issue_number` | `ask_user` | 编号非法或无法归一 |
| `dirty_base_worktree` | `use_temp_merge_worktree` | 主 worktree dirty，工具已切临时 worktree |
| `merge_conflict` | `resolve_conflicts` | 临时 worktree 内冲突待人工或 AI 解决 |
| `untracked_cleanup_blocker` | `quarantine_artifacts` / `ask_user` | 未跟踪文件分类归属 |
| `tracked_cleanup_blocker` | `ask_user` | tracked 改动疑似用户作品 |
| `pr_checks_failed` | `ask_user` | CI 失败，需要改代码 |
| `push_failed` | `retry_finish` | 网络/竞争，允许有界重试 |
| `unknown` | `ask_user` | 工具未能归类 |

### Conflict resolver bounded flow

- `merge_conflict` + `resolve_conflicts` 表示 primary / coordinator 在 temp worktree 启动 bounded conflict resolver flow，而不是看到冲突后立即 halt。
- conflict resolver scope 限定为 conflict files，加上少量直接相关 tests / types / call sites；任何 broad expansion 或 unrelated expansion 都必须 block 并返回给 coordinator 判断。
- 若冲突语义存在 semantic ambiguity，决策拥有者用 built-in question tool（内置 `question` tool）给出 compact options；plain chat 只用于 ultra-light 确认或 question tool fallback。

### Lost-update audit

- `lost-update audit` 永远是 read-only 诊断：只读取 git / GitHub 证据，不 rewrite history，不 push，不 merge，不编辑 issue / PR。
- 它必须区分 force-push evidence、squash history confusion、semantic overwrite、push rejection race、manual remote mutation；发现 manual remote mutation 时也只能报告证据与下一步选择，不能改写历史。

### Hard safety rules (no exceptions during recovery)

- 不 force push，禁止 `git push --force` / `--force-with-lease`（no force push）。
- 不跳过 git hooks，禁止 `--no-verify`。
- 不对主 worktree 执行 `git reset --hard`。
- 不自动删除用户文件；只能 quarantine 明确归属 lifecycle 的 untracked artifacts 到 `thoughts/lifecycle/backups/issue-<N>/...`。
- 不自动重启 OpenCode（no auto-restart）。
- 不删除用户文件（no deleting user files），不使用 `--force-with-lease`，不使用 reset hard，不使用 no-verify。
- bounded recovery 最多 3 轮（primary）/ 2 轮（planner、executor）；超过即 halt。

### Drift guard

Drift guard: `src/agents/brainstormer.ts` 与 `src/agents/commander.ts` 的 `<bounded-recovery-loop>` 块是单源；`src/agents/planner.ts` 与 `src/agents/executor.ts` 的相应规则与之语义对齐但裁剪到本职范围。本节是 markdown 镜像，drift 由 `tests/agents/agents-md-lifecycle-recovery.test.ts` 强制。

## Bounded Upstream Continuation Retry

micode 在 built-in Task / executor-direct continuation 与 Octto auto-resume answer→owner prompt 路径上加入有界 upstream/provider transient 自动重试，避免 `upstream_error: Upstream request failed` 这类临时故障让用户被迫手动点 "continue"。完整 prompt / 代码协议块单源在 `src/workflow-retry/upstream-predicate.ts`、`src/workflow-retry/policy.ts`、`src/workflow-retry/attempt-registry.ts`、`src/hooks/session-recovery.ts`（upstream 分支）、`src/octto/auto-resume/dispatcher.ts`（upstream 分支）。本节是 markdown 镜像。

### 两层 retry 边界

| 层 | 模块 | 默认参数 | 用途 |
|---|---|---|---|
| spawn_agent inner retry | `src/tools/spawn-agent/retry.ts` + `config.subagent.transientRetryBudgetMs` | 2 次，≤ 45 秒 wall-clock | coordinator → subagent 派发链路的 fast inner retry |
| workflow continuation outer retry | `src/workflow-retry/policy.ts` + session-recovery / Octto auto-resume adapters | 20 次 × 30 秒 | 面向用户的 continuation card / answer dispatch slow outer retry |

两层独立、参数刻意不同；`tests/tools/spawn-agent/classify-no-regression.test.ts` 和 `tests/workflow-retry/policy.test.ts` 共同守护两层数值不互相污染。

### 行为承诺

- 遇到可恢复 `upstream_error` 时 executor-direct / built-in Task 不再立即停下；自动等待 ~30 秒后用同一 session 继续，附带 "先检查当前状态、不要重复已完成副作用" 的恢复 prompt。
- 最多自动恢复 20 次；耗尽后 toast `Upstream retry exhausted` 并停止，把决策交还用户。
- 同一 sessionID + errorClass 的并发事件用 attempt-registry dedup，避免在 30 秒窗口内同时发出多条 continue。
- pending user question / destructive confirmation / semantic blocker 不被自动跳过；这些场景的判定见 session-recovery upstream 分支注释。

### 排除范围

- lifecycle git/GitHub commit / push / merge / PR-check 路径**禁止**导入 `@/workflow-retry/*`；`tests/lifecycle/workflow-retry-exclusion.test.ts` drift-guard 守护。
- ordinary chat / `src/index.ts` prompt 路径不在本次范围。
- `resume_subagent`（`src/tools/resume-subagent.ts`）语义不被扩展；它仍只处理 preserved `spawn_agent` task_error / blocked sessions；`tests/tools/resume-subagent-non-expansion.test.ts` drift-guard 守护。

### Drift guard

`src/workflow-retry/policy.ts` 是 maxAttempts / intervalMs 的唯一权威来源；`src/workflow-retry/upstream-predicate.ts` 是 recoverable upstream token set 的唯一权威来源；`src/tools/spawn-agent/classify-tokens.ts` 的 upstream 子集与之对齐由 `tests/tools/spawn-agent/classify-tokens-upstream-alignment.test.ts` 强制。本节是 markdown 镜像，命名和段落顺序需保持一致；`tests/agents/agents-md-bounded-upstream-retry.test.ts` 用 grep-based 关键字符串守护本节存在与关键事实未被删改。

## executor-direct Script Granularity Guard

micode 给 `executor-direct` / direct-execution 加一条窄的 prompt 契约：`single session` 指 one subagent session，不是 one bash command 也不是 one generated script。executor-direct 保持正常的 per-operation tool cadence（每个语义步骤一个 tool call），文件改动优先用 native read/edit/write，generated 的 Python/shell 脚本只在做 one narrow mechanical operation（批量重命名、批量正则替换、批量行删除、单次 build artifact 之类）时允许使用，且不得在同一段脚本里同时承担 discovery + mutation + verification + reporting 四种职责。

### 不引入

- 不禁用 Python/shell；bash 工具仍然启用，单一职责脚本仍然合法。
- 不改 spawn_agent / runtime / executor reviewer flow / lifecycle 行为。
- 不弱化既有承诺：subagent 信息采集、Lens Swarm、executor batch parallelism、question batching、context capsule 行为均不变。
- 不引入全局 tool scheduling 协议；本规则只覆盖 executor-direct / direct-execution 这一条窄路径。

### Drift guard

Prompt 单源在 `src/agents/executor-direct.ts` 的 `<script-granularity-guard>` 块。`src/agents/commander.ts` 与 `src/agents/brainstormer.ts` 的 `<output-class name="direct-execution">` 块各自追加一段同义说明用于路由层 cross-reference，但不引入 byte-identical 镜像；`tests/agents/executor-direct-script-granularity.test.ts` 用 grep-based 关键字符串守护：single session / one subagent session / not one bash command / not one generated script / native read/edit/write / per-operation tool cadence / discovery + mutation + verification + reporting 等 token 必须同时出现在 prompt 源、两个 coordinator 的 `direct-execution` 块、以及本节中。本节是 markdown 镜像，命名与段落顺序需保持一致。

## Reuse-First Ops Preflight (executor-direct / investigator)

micode 在 `executor-direct` 与 `investigator` 两个 ops / 诊断入口加入 reuse-first preflight：在 Execution Envelope 或 hypothesis 形成之后、broad file/log/grep 之前，先调 `project_memory_lookup`（必要时 `atlas_lookup`）查本地已沉淀的相关结论；命中作为 discovery hint 或 hypothesis，再用最小 on-site 复核命令验证，避免每次同类 ops 任务都重新探索一遍。完整 prompt 协议块单源在 `src/agents/executor-direct.ts` 的 `<reuse-first-ops-preflight>` 与 `src/agents/investigator.ts` 的 `<lookup-first-diagnosis>`；shared 协议补充在 `src/agents/project-memory-protocol.ts` Read 段（ops/runbook prose guidance）和 `src/agents/atlas-mental-model.ts` Read 段（ops touchpoint guidance）。本节是 AGENTS.md markdown 镜像。

### 行为承诺

- 同一对话或不同对话里出现相似 ops 任务时，`executor-direct` / `investigator` 在动手前先查本地 Project Memory（必要时 Atlas）。
- 命中作为 discovery hint 或 hypothesis：再执行最小现场复核（safe_recheck），不机械套旧 runbook。
- 不命中或现场证据与历史结论冲突时，输出 `Project Memory observation: stale-suspected`，回到广探索路径，不静默套旧 fact。
- destructive / restart / commit / push / deploy 仍需用户显式授权；命中历史 runbook 不等于自动执行。
- mutation / reviewer 路径仍然 targeted-read 目标文件，命中本地记忆不替代验证。
- 终态汇报里能直接看出：复用了哪些事实、跳过了哪些重复探索、做了哪些 targeted 复核。

### Project Memory ops prose guidance

ops / runbook 类条目正文建议（prose，不强制 schema）写明：`applies_when`、`evidence_pointer`、`safe_recheck_command`、`invalidation_triggers`、`last_verified_at`。工具不校验这五个字段；它们只是给 agent 自然语言阅读的指引。本约定单源在 `src/agents/project-memory-protocol.ts` 的 `<step name="Read">` 段。

### Atlas ops touchpoint guidance

ops / 诊断类任务若触及 `atlas/20-behavior` / `atlas/40-decisions` / `atlas/50-risks` 节点，coordinator / 直达 ops 入口 SHOULD 先 `atlas_lookup` 再决定是否广读源码。leaf agent 仍 brief-first，不主动调用 `atlas_lookup`（既有 `role-of-leaf-agents` 约束不变）。本约定单源在 `src/agents/atlas-mental-model.ts` 的 `<step name="Read">` 段。

### 不引入

- 不引入新知识层；继续用 Project Memory + Atlas + Context Capsule + Mindmodel。
- 不下沉到 leaf：implementer-* / reviewer 默认仍 brief-first，不主动 lookup。
- 不强制 ops 条目 schema 校验；五个字段是 prose guidance。
- 不引入新 byte-identical mirror；本节是 markdown-only 镜像，drift 由 grep-based 测试守护。
- 不放松 destructive / restart / commit / push / deploy 用户授权要求。
- 不放松 mutation / reviewer 的 targeted-read 安全线。
- 不自动 persist raw 日志 / secrets / credentials / private URLs / UUIDs / IPs。

### Drift guard

Prompt 单源在 `src/agents/executor-direct.ts`、`src/agents/investigator.ts`、`src/agents/project-memory-protocol.ts`、`src/agents/atlas-mental-model.ts`。drift 由 `tests/agents/executor-direct-reuse-first-ops.test.ts`、`tests/agents/investigator-reuse-first-ops.test.ts`、`tests/agents/project-memory-protocol.test.ts`（扩展）、`tests/agents/atlas-mental-model.test.ts`（扩展）、`tests/agents/agents-md-reuse-first-ops.test.ts`（本节镜像 grep guard）共同守护。本节是 markdown 镜像，命名和段落顺序需保持一致。

## Design Philosophy Driven Workflow v1

micode 把 Design Philosophy 作为 workflow 顶层原则层：它不替代 Goal Contract、lifecycle、Project Memory、Atlas 或 Mindmodel，而是把任务边界、agent 判断、知识回流连接成一条可复用的工程判断链。本节是 AGENTS.md mirror，避免 prompt / docs / tests drift。

### 三层主线

- **Task Contract**：所有计划与执行边界必须锚定 Goal Contract acceptance evidence、boundary-first task fields 与 Complexity-Gated Plan Review，确保任务不是按文件数量机械切分，而是按语义 / coupling / reuse / contract boundary 切分。
- **Judgment**：agent 在设计、综合、计划、执行、汇报时必须显式使用工程判断：保留原始用户价值、识别真正风险、用保守默认处理执行期遗漏的 sub-decision，并把不明显 trade-off 写进决策中心汇报。
- **Knowledge Loop**：把可复用 decision / lesson / risk / open question 通过授权 coordinator 路径沉淀为 Judgment Memory，并在重复出现、证据充分、项目局部稳定时进入 project-scoped skill incubation；不是后台自动归档。

### Value-Preserving Synthesis

Lens Swarm / critic / reviewer 的综合结论必须保护原方案核心价值，而不是自动收缩到最保守版本。Coordinator synthesis 使用四列：`preserve` / `upgrade` / `guardrail` / `reject-overconservative`。

- `preserve`：保留原方案值得保护的用户价值或技术价值。
- `upgrade`：采纳能增强方案的改进建议。
- `guardrail`：把真实风险转成约束、review policy、测试或 recoverability 保护。
- `reject-overconservative`：显式驳回会抹掉核心价值、仅因过度谨慎而削弱方案的建议，并说明为什么可接受。

### Complexity-Gated Plan Review

计划评审强度按风险和 coupling 分级，不默认给所有计划新增沉重流程，也不允许高风险计划跳过 review。四个 complexity tiers：

- `low-complexity skip`：窄范围、低风险、无 workflow surface / deploy / risky side effects 时，可跳过额外 plan review，继续普通 executor / reviewer flow。
- `medium-complexity sanity check`：多文件或中等 task count、少量 Goal Contract AC、低风险 side effects 时，coordinator 做 boundary-first / evidence / reviewer-policy sanity check。
- `high-complexity mandatory review`：触及 workflow surface、显著风险、subagent divergence、coupled boundaries 或非平凡 AC 时，执行前必须有明确 review evidence。
- `extreme-complexity user summary`：大范围 workflow contract、高风险 deploy / destructive side effects、大量 AC 或 unresolved divergence 时，先给用户 concise summary 并在主流程要求时等待 explicit go。

### Decision-Centric Reporting

终态汇报应说明用户可见效果、已接受的 trade-off、Goal Contract 完成证据，以及 agent 代表用户采用的默认决策。它强调「为什么这样判断」而不是罗列工具动作；当 Judgment 与风险约束改变方案时，报告必须指出 preserve / upgrade / guardrail / reject-overconservative 的结果。

### Judgment Memory

Project Memory 是 Judgment Memory：保存会影响后续工程判断的 decision / lesson / risk / open question，而不是聊天记录、ledger、issue body 或每个 batch 结果的自动归档。agent-maintained 表示 primary / coordinator 在语义 checkpoint 判断什么值得记住、为什么值得记住，并显式调用授权工具写入；工具侧不从 lifecycle 事件自动推断重要性。

### Project-Scoped Skill Incubation

Project-Scoped Skill Incubation 只覆盖本项目内重复出现、证据充分、可安全复用的局部工作流。parent agent 在使用前做 preflight：确认触发条件仍匹配、证据仍新鲜、workflow 仍是 repo-local；若发现漂移，输出 `Skill observation: stale-suspected`，选择 repair / demote / deprecate / skip，不盲用旧 skill。它不写全局 skill、不注册 hook、不增加 runtime/tool 变更。

### 不引入

- no /goal slash command
- no global skill auto-generation
- no Project Memory auto-promote
- no background long-running loop
- no score dashboard
- no default full plan-reviewer new agent
- no lifecycle replacement

### Drift guard

Prompt 单源与相关协议文件包括 `design-philosophy-protocol.ts`、`lens-swarm-protocol.ts`、`complexity-gated-plan-review.ts`、`project-scoped-skill-incubation.ts`、`project-memory-protocol.ts`。本节是 AGENTS.md markdown mirror，drift 由 `tests/agents/agents-md-design-philosophy.test.ts` 守护；命名、三层主线、四个 complexity tiers、七条 hard non-goals 与 value-preserving synthesis tokens 必须保持一致。

## Knowledge Bootstrap Commands

micode 提供三条零参数 orchestrator 命令，用单一入口建立 / 大更新 / 体检三层项目知识库 (`/init` → `ARCHITECTURE.md` + `CODE_STYLE.md`；`/mindmodel` → `.mindmodel/`；`/atlas-init` → `atlas/`)。三条命令均路由到 `knowledge-bootstrap-orchestrator` agent，由该 agent 按 mode 串行调度现有 `project-initializer` / `mm-orchestrator` / `atlas-initializer` 子流程。

| 命令 | Mode | 行为 |
|---|---|---|
| `/all-init` | missing-only | 检测三层状态；仅建立缺失部分，已有的层不动 |
| `/all-rebuild` | refresh-all | 列出会被覆盖的文件并 octto confirm；确认后串行重建三层（force-rebuild 语义） |
| `/all-status` | status-only | 只读体检：三层是否存在 + atlas 健康度 + Project Memory 摘要，不写任何文件 |

### Dispatch rules

- 三条命令零参数。不引入 `--flag`，每个 mode 一个独立命令。
- 不替换 `/init`、`/mindmodel`、`/atlas-init`、`/atlas-status`、`/atlas-refresh`。这些原有命令继续可独立使用。
- 串行执行：`project-initializer` → `mm-orchestrator` → `atlas-initializer`，依赖顺序由后两阶段读取前阶段文件决定。禁止并发。
- 中间失败不回滚：任一子 agent 失败时已完成阶段保留，用户复跑 `/all-init` 智能补齐。
- `/all-rebuild` 必须显式 confirm，否则不动文件。
- orchestrator 入口不再收集 intent.* 问卷答案。`/all-rebuild` 的 octto.confirm 覆盖确认保留（破坏性操作的安全闸）。
- atlas-initializer 在 phase 2 自行从 README / package.json description / ARCHITECTURE.md 推断 pitch / 主要用户 / 部署形态；当三者全空白时由 atlas-initializer 自决用 octto 问最多 1 个最关键问题。orchestrator 不再下传 `Pre-seeded answers`。

### Output discipline

每次执行后必须输出"本次知识上下文"板块（参见 `src/agents/knowledge-context-section.ts` 的 `KNOWLEDGE_CONTEXT_SECTION` 单源），列出本次任务读取与维护的知识来源。`/all-status` 之外的模式还需输出 commander effect-first 的四段终态汇报（预期表现 / 你可以怎么验收 / 已知限制 / 实现记录）。

### Drift guard

`src/agents/knowledge-bootstrap-orchestrator.ts`、`src/tools/knowledge-bootstrap/`、`src/index.ts` 中 `PLUGIN_COMMANDS` 的 `all-init` / `all-rebuild` / `all-status` 条目是单源；本节是 markdown 镜像，drift 由 `tests/agents/agents-md-knowledge-bootstrap.test.ts` 强制。
