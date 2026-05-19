---
date: 2026-05-18
topic: "Planner boundary-first task contract"
status: validated
---

## 承诺清单 / Commitments

**用户原话：**「分析一下当前planner写计划的策略是什么 跟我的设计哲学有没有出入：把一个任务分成很多份，很小份的子任务，每个子任务派一个Agent去做，用并发并行来提高任务执行效率」；随后确认「同意推进」。

**已确认决策：**

- task 级哲学字段采用 **A 强制字段**：每个 planner task 必须写 `Coupling surface`、`Reused wheels`、`New wheel justification`。
- planner 拆分原则采用 **A 边界优先**：语义、耦合、复用、contract 边界优先于“多拆文件以最大化并发”。
- reviewer 策略采用 **B 保留跳过**：低风险任务仍可 skip reviewer；高风险 workflow contract / prompt / concurrency / review-policy surface 仍 mandatory。
- 范围采用 **A 工作流契约**：本次只改 planner prompt/schema、executor/reviewer 消费/检查、tests/AGENTS 镜像；不改底层 spawn/runtime 并发机制。

**可核对承诺：**

- planner 计划必须把边界优先级写在 one-file / max-parallel heuristics 之前。
- planner task node 必须包含三项哲学字段，并要求缺失时视为计划不合格。
- executor 必须把三项字段作为 context-brief 的 task facts 下传给 implementer/reviewer。
- reviewer 必须检查 task 是否遵守耦合面、复用轮子、新轮子理由；高风险面不可被 reviewer skip 掩盖。
- AGENTS.md 镜像与 drift guard 测试必须同步，避免继续宣称“不引入新 task 字段”。
- 本次不改变 `spawn_agent` runtime、batch-first fan-out、Promise.allSettled 执行语义、deploy/restart/lifecycle recovery 行为。

## Problem Statement

当前 planner 的并发策略强调 micro-task、one-file task、batch-first parallelism 和 10-20 implementers 同时执行。这个模型能提高吞吐，但如果 planner 为了凑并发数量而机械按文件切分，会偏离项目既有的低耦合、模块化、高复用、轮子优先哲学。

我们要把策略从“尽量拆很多小文件任务”收紧为“在语义、耦合、复用、contract 边界内最大化并发”。并发仍然保留，但必须服务于边界清晰和复用一致，而不是反过来。

## Constraints

- **权威哲学来源：** `.mindmodel/architecture/coupling-reuse.md` 仍是低耦合 / 模块化 / 高复用 / 轮子优先的单源；prompt 和 AGENTS 只引用并落地 task 字段，不复制整套哲学。
- **范围限定：** 只改工作流契约层：planner / executor / reviewer prompt、相关 drift guard tests、AGENTS.md 镜像。不要改 spawn runtime、batch mechanics、并发实现、lifecycle recovery、deploy/restart 策略。
- **并发机制不变：** executor 的 batch-first parallel fan-out 与 Promise.allSettled 风格保持原样；变的是 planner 如何决定 task 边界与下传元数据。
- **reviewer skip 保留：** 低风险任务仍可 skip，但涉及 `src/agents/**` prompt contract、planner/executor/reviewer contract、concurrency/retry/error handling、review policy、lifecycle/runtime/recovery 的任务必须 reviewer mandatory。
- **历史冲突说明：** Project Memory 中 lifecycle #98 有 “No executor/planner/reviewer flow changes” 决策。本次把它视为 #98 的局部范围约束，不是全局禁止；但 executor 必须确认没有扩大到 runtime flow change。
- **Discovery Swarm 采纳：** 采纳 entrypoint-boundary、safety-recovery、minimal-scope-yagni、regression-drift-guard 的发现：字段需要贯穿 planner → executor context-brief → reviewer awareness → AGENTS/tests，不引入新 runtime parser/schema。

## Approach

采用 **边界优先的 prompt-contract 收紧**。

核心做法是保留现有 micro-task/batch 执行框架，但调整 planner 的优先级：先识别语义边界、耦合面、复用点、contract 边界，再在这些边界内尽量拆成 one-primary-file task。这样我们不牺牲已有并发收益，也不让并发目标压过架构边界。

我考虑过两个替代方案：

- **新增 runtime plan schema / parser enforcement**：拒绝。它会超出本次范围，并把 prompt 契约问题变成 runtime 耦合。
- **允许 semantic task 多文件修改**：暂不采用。它可能更贴近语义边界，但会撞上 implementer/reviewer 现有 one-file contract，范围会明显扩大。本次选择“one primary file + 强制边界元数据”的最小版本。

## Architecture

这次改动停留在工作流契约层：planner 负责生成更有边界意识的 plan，executor 负责把字段下传到 leaf agent，reviewer 负责把字段纳入审查，tests 和 AGENTS.md 负责防漂移。

架构上不新增服务、不新增 runtime parser、不新增持久化 schema。现有 planner → executor → implementer/reviewer 链路保持不变，只增强每个环节对 task 边界和复用理由的表达。

## Components

**Planner prompt：**

- 在 task splitting 规则前加入 boundary-first precedence：semantic / coupling / reuse / contract boundaries outrank one-file and maximum-parallelism heuristics。
- 在 task node format 中强制加入：`Coupling surface`、`Reused wheels`、`New wheel justification`。
- 明确缺失三项字段的 task 不合格，且 planner 不得用 “none” 掩盖实际耦合或新轮子。

**Executor prompt：**

- 在 context-brief 中把三项字段作为 task-specific facts 下传。
- 保留 batch-first 并发执行规则，不新增 runtime parsing。
- 强调高风险 prompt/workflow contract 改动 reviewer mandatory，避免被 low-risk skip 误伤。

**Reviewer prompt：**

- 在 review findings 中加入耦合/复用一致性检查。
- 检查 implementer 是否越过 `Coupling surface`、是否复用了 `Reused wheels`、是否满足 `New wheel justification`。
- 如果 task 缺失字段或字段与改动不符，对高风险面应升级为 CHANGES REQUESTED。

**Tests / AGENTS mirror：**

- 更新 planner task schema / boundary-first drift guard。
- 更新 executor context-brief propagation 和 reviewer awareness 测试。
- 修正 AGENTS.md 中“plan task 仍是 File / Test / Depends / Domain / Atlas-impact”的历史表述。
- 可顺手修复 planner skeleton 中重复 `## Review Policy`，但不让它扩大范围。

## Data Flow

1. brainstormer/design 明确用户承诺和边界优先原则。
2. planner 读取 design 后，先确定 task 的语义/耦合/复用/contract 边界，再形成 batch。
3. planner 给每个 task 写入三项 mandatory philosophy fields。
4. executor 读取 plan，把 task 的字段塞进 context-brief 下发给 implementer 和 reviewer。
5. implementer 按字段执行，不自行扩大耦合面或发明未声明的新轮子。
6. reviewer 依据字段审查实现是否符合边界和复用承诺。
7. primary 终态汇报按 Commitments 做需求核对。

## Error Handling

- **plan 缺字段：** 视为 planner 输出不合格；executor/reviewer 应阻止继续把缺字段 task 当作普通低风险任务执行。
- **字段与实现不符：** reviewer 对高风险 task 请求变更；低风险 task 若被 executor skip reviewer，executor 仍需能独立确认字段没有明显冲突。
- **边界不确定：** planner 使用保守默认：把任务标为更高耦合、更强 reviewer mandatory，而不是为了并发放进同 batch。
- **历史决策冲突：** 若发现 #98 的 “No executor/planner/reviewer flow changes” 实际是全局 invariant，executor 应 block 并回报，而不是继续扩大改动。
- **runtime 诱惑：** 如果实现中出现新增 parser/schema/runtime enforcement 倾向，应回退到 prompt-contract + tests 方案。

## Testing Strategy

- **Planner drift tests：** 断言 planner prompt 包含 boundary-first precedence、三项 mandatory task fields、缺失字段不合格语义。
- **Executor drift tests：** 断言 context-brief 下传三项字段，并保留 reviewer mandatory / skip policy 的边界。
- **Reviewer drift tests：** 断言 reviewer 会审查 coupling surface、reused wheels、new wheel justification。
- **AGENTS mirror tests：** 断言 markdown 镜像不再说无新增 task 字段，并包含新字段与边界优先原则。
- **Regression sanity：** 保留现有 Domain、Review policy、Contract、Behavior mapping、lifecycle/recovery exclusion 测试。

## Open Questions

- 是否要顺手修复 planner skeleton 中重复 `## Review Policy`：Discovery Swarm 认为可以作为低风险 nearby cleanup，但 planner 可以按最小范围自行决定。
- 是否需要新增专门的 plan example fixture：本设计不强制；如果现有 tests 更适合 grep prompt 字符串，则不引入新 fixture。

## Behavior

用户可见行为承诺：之后 planner 写计划时，不会再把“拆成很多文件让更多 Agent 并发”当作最高优先级。它会先说明每个 task 的耦合面、复用轮子、新轮子理由，再在这些边界内安排并发 batch。

验收方式：让 planner 基于任意涉及多文件/多 prompt contract 的 design 产出 plan，检查每个 task 是否都有 `Coupling surface`、`Reused wheels`、`New wheel justification`，并且强相关任务不会仅因为文件不同就被放入同一并发 batch。

Atlas 关联：未找到现有 atlas/20-behavior 节点；本次行为对应新的 planner 边界优先计划行为，由 executor 在 batch 完成后按需要更新 Atlas 行为/决策节点。
