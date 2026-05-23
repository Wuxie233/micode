---
date: 2026-05-24
topic: "Layered Workflow, Skill Creator, and Project Workflow Self-Audit"
status: validated
---

## 承诺清单 / Commitments

用户原话要点：

- “不需要太结构化了，应该让 agent 自由发挥……只需要引导 agent 去深度分析用户的意图。”
- “全局 AGENT 是不是会太长了，适当改为 skill 封装会不会更好？”
- “根据任务类型来读 skill，比如跟 opencode 无关的任务，就不需要读那个禁止重启的规则。”
- “这个 Skill creator 直接把它搞到全局 Skill 里面吧。”
- “需求 5……优化 skill 创建，要规范一点，通过 skill creator 创建更规范一点。”
- “自动升格正式 skill 我同意。”
- “终态报告里简短说明本轮读了哪些 skill……我不同意，不需要加。”
- “新增一个需求：项目工作流自审查机制。”

已确认决策：

- 保留 `意图:` 行作为用户可见摘要，但不把它升级成死板 intent schema。
- 全局 AGENTS 只瘦身流程型/领域型内容；安全内核仍全局常驻。
- 显式 skill 创建/优化/封装请求默认使用全局 `skill-creator`。
- 项目级重复流程允许自动升格 active skill，但必须通过 skill-creator 风格质量门槛。
- 全局 skill 自动升格默认需要更强门槛和用户确认。
- 不在终态报告中暴露“本轮读了哪些 skill”的清单。
- 新增项目工作流自审查：根据实际开发摩擦自动提出项目 workflow 优化建议。

承诺条目：

- 系统继续让模型自由分析用户深层意图，不用固定表格束缚每个请求。
- skill 变成 workflow 方法层；全局 AGENTS 只保留不能按需加载的硬边界。
- skill 创建与晋升使用 `skill-creator` 的结构、测试、description 校准思想，但按 micode 环境裁剪。
- 自动 skill 晋升不是裸写：需要复用证据、稳定触发、稳定步骤、安全扫描和基础验证。
- 项目工作流自审查只沉淀“摩擦点和改进建议”，不自动修改全局安全规则。

## Goal Contract

**Objective**：建立 micode 分层 workflow：全局保留安全内核，任务方法下沉为 skills，skill 创建/晋升由 skill-creator 标准约束，项目开发经验通过自审查持续优化项目 workflow。

**Non-goals**：

- 不实现 micode 自己的 native skill loader / injector / system prompt skill body 注入。
- 不把安全边界下沉到可选 skill。
- 不创建固定 intent schema 或强制每个请求填表。
- 不在用户终态报告里列出 agent 读取过的 skill。
- 不让自动流程写入全局 skill，除非满足更强门槛且用户确认。
- 不把项目工作流自审查做成后台 daemon 或无限自动改配置系统。

**Acceptance items**：

- AC1：文档/提示词明确“全局负责边界，skill 负责方法，agent 负责自由推理”。
- AC2：显式 skill 创建/优化/封装请求会默认触发并使用全局 `skill-creator` 工作流。
- AC3：项目级 skill 自动晋升 active 被允许，但必须经过复用证据、触发边界、验证样例、安全/泄密/破坏性检查。
- AC4：全局 skill 晋升默认需要用户确认或更强门槛，避免项目经验污染全局。
- AC5：终态用户汇报不暴露 skill 读取清单；只呈现效果、验收、限制和关键决策。
- AC6：新增项目工作流自审查机制，能把反复碰壁点归纳为项目 workflow 改进建议或 skill candidate。
- AC7：不破坏既有 drift-guard 镜像、lifecycle safety、Project Memory/Atlas 分层职责。

**Required evidence**：

- AC1：agent prompt / AGENTS mirror diff；相关 drift tests。
- AC2：skill dispatch / trigger guidance diff；单元测试或 prompt grep 测试。
- AC3：skill-autopilot / incubation policy diff；安全 gate / promotion tests。
- AC4：global promotion boundary tests；全局写入默认阻断或确认路径 evidence。
- AC5：terminal reporting negative test，确认不输出 skill-read list。
- AC6：workflow self-audit prompt/policy + tests，确认输出摩擦点/建议而非静默改全局。
- AC7：现有 test suite + 新增 drift-guard tests 通过。

**Blocker policy**：

- 如果需要改 OpenCode native skill loader 或 runtime skill scanning，立即 blocked。
- 如果某项变更会把 secret/remote mutation/restart/force-push 边界下沉到 skill，立即 blocked。
- 如果 drift-guard mirror 需要大规模重写，先回到设计讨论。
- 如果自动晋升 active skill 无法保证 public-safe，停在 candidate。

**Completion rule**：所有 AC 均有对应 diff/test/reviewer evidence；未完成项必须明确 deferred/out-of-scope，不能以“已实现大概方向”报 complete。

## Problem Statement

micode 的全局规则和项目规则正在变长，很多 workflow 方法被塞进常驻 prompt，导致维护成本高，也让跟当前任务无关的规则影响模型判断。同时，现有 intent 标签偏浅，无法表达用户真正想要的是“更自由但更深入的需求分析”。

另一方面，项目已经有 skill-autopilot / project-scoped skill incubation 的历史，但显式 skill 创建、自动晋升和全局/项目分层还没有统一到 `skill-creator` 这种更规范的创建与评测流程里。

## Constraints

- **Native skill alignment**：micode 不实现并行 skill loader，不把 skill body 注入 system prompt；OpenCode 原生 skill 机制负责加载。
- **安全内核常驻**：secret、remote write、restart、force-push、destructive action 边界必须留在全局/always-on 层。
- **不暴露内部 skill 读取清单**：用户终态汇报不列“读了哪些 skill”。内部可用 evidence/test 防偷懒。
- **项目优先**：自动发现和自动晋升默认只写 project-scoped skill；全局晋升需要更强门槛或用户确认。
- **public-safe by construction**：自动写入 native skill 的内容默认必须可公开；internal/secret/destructive 候选停在 candidate 或 reject。
- **不做后台 loop**：项目工作流自审查是 agent checkpoint / observation，不是独立 daemon。

## Approach

我采用一个四层模型：

1. **Global Kernel**：只保留跨任务必须知道的安全和运行边界。
2. **Skill Workflow Layer**：把创建 skill、专项工具、领域流程放进 skill，通过 description 触发。
3. **Project Skill Governance**：重复项目流程可自动生成/晋升 project active skill，但要走质量门槛。
4. **Workflow Self-Audit**：开发中持续观察摩擦点，沉淀项目 workflow 建议、skill candidate 或 Project Memory lesson。

我考虑过把所有内容压进更强的 intent classifier，但这会继续扩大 prompt 并限制模型能力；也考虑过把全局 AGENTS 极限瘦身到只剩 skill loader 规则，但这会让安全边界依赖 skill 触发，风险太大。

## Architecture

高层结构：

- **Primary agents** 负责深层意图判断、必要时调用 `skill` 工具、进入 lifecycle/design/planner/executor。
- **Global skills** 提供跨项目方法，如 `skill-creator`。
- **Project skills** 存放项目内重复 workflow，默认位于 `.opencode/skills/<name>/SKILL.md`。
- **Skill autopilot/governance** 负责 candidate mining、quality gates、promotion、stale/deprecate。
- **Workflow self-audit** 作为 coordinator checkpoint：观察摩擦、评估影响、建议优化。

这套架构只改变 micode 如何生成、治理、提示和测试 skill，不改变 OpenCode 原生 skill loader。

## Components

- **Skill creator routing guidance**：显式创建/优化 skill 请求优先加载全局 `skill-creator`。
- **Global AGENTS slimming map**：标记 hard kernel / movable workflow / immovable drift-guard mirrors。
- **Project skill promotion gate**：candidate → active 的标准：重复证据、稳定步骤、触发边界、安全检查、基础验证。
- **Global promotion gate**：项目 skill → global skill 默认需要用户确认。
- **Workflow self-audit observation**：记录重复碰壁点、效率影响、建议动作。
- **Reporting guard**：终态不列 skill read list；必要时只说明用户可见效果和关键决策。
- **Tests/drift guards**：保护 prompt、AGENTS mirror、skill promotion boundary、terminal report negative behavior。

## Data Flow

显式 skill 创建请求：

1. 用户请求创建/优化/封装 skill。
2. primary agent 加载 `skill-creator`。
3. 提取 intent、trigger、output、test prompts。
4. 生成或编辑 `SKILL.md`。
5. 对重要 skill 跑 baseline / with-skill 或轻量验证。
6. 决定安装为 project skill 或提议 global skill。

自动项目 skill 晋升：

1. lifecycle / reviewer / executor / ledger 观察到重复 workflow。
2. 生成 candidate。
3. 质量门槛检查。
4. 通过后自动晋升 project active skill。
5. 不通过则保持 candidate / stale-suspected / rejected。

项目工作流自审查：

1. agent 在计划、执行、审查、恢复时记录摩擦点。
2. 聚合同类摩擦和影响。
3. 形成 workflow improvement suggestion。
4. 可转为 Project Memory lesson、Atlas risk/decision、project skill candidate，或后续设计任务。

## Error Handling

- **skill-creator 不可用**：回退到现有 skill 创建规则，但终态标记需要手动补评测。
- **promotion gate 失败**：停留 candidate，不自动写 active skill。
- **secret/internal 命中**：reject 或要求人工处理，不写 native-loaded skill。
- **全局晋升不确定**：走用户确认，不静默写 global skills。
- **自审查建议不明确**：只记录 observation，不升级为改动。
- **测试或 drift guard 失败**：不 finish lifecycle，回到 planner/executor 修复。

## Testing Strategy

- Prompt grep/drift tests：确认 skill-creator 触发、global kernel、reporting guard、self-audit 规则存在。
- Promotion boundary tests：project active 自动晋升允许，全局晋升默认需要确认/阻断。
- Security gate tests：secret/destructive/restart/remote mutation 候选不进入 active skill。
- Terminal report negative tests：不输出“本轮读取 skills: ...”这类清单。
- Existing suite：确保 Goal Contract、Behavior、Capsule、Lifecycle Recovery 等 drift guards 不破。
- Integration smoke：显式“封装成 skill”请求进入 skill-creator；重复 workflow observation 生成 candidate/建议。

## Open Questions

- 全局 skill 自动晋升是否未来允许在更强门槛下无需用户确认？当前设计先不放开。
- workflow self-audit 的 observation 存储位置：优先复用 Project Memory lesson/risk/open_question 与 project skill candidate；是否需要单独 artifact 由 planner 决定。
- 对主 agent “必须读相关 skill”是否需要 runtime enforcement？当前倾向 prompt + tests + observable behavior，不加 loader 级强制。

## Behavior

用户可见行为承诺：

- 当用户要求创建、优化、封装 skill 时，agent 默认按全局 `skill-creator` 方法工作，而不是随手写一个松散 `SKILL.md`。
- 当项目中同类 workflow 摩擦反复出现时，系统能提出项目级 workflow 优化建议，必要时形成 project skill candidate，并在满足门槛后自动晋升 active project skill。
- 终态汇报不要求用户审查 agent 读了哪些 skill；用户只看到效果、验收、限制和需要拍板的决策。
- 全局安全规则仍然常驻，不会因为 AGENTS 瘦身而变成可选 skill。

验收方式：检查显式 skill 创建请求是否触发 skill-creator 路径；检查自动晋升是否只在 project scope 且通过 gate；检查终态报告是否不暴露 skill 读取清单；检查自审查是否产出摩擦点和优化建议而不是静默改全局配置。

Atlas 关联：未找到既有 atlas/20-behavior 节点；本次行为对应新的 workflow behavior，由 executor 在 batch 完成后评估是否新增或更新 atlas/20-behavior 节点。
