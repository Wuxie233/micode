---
date: 2026-05-16
topic: "Lens Swarm discovery + adversarial workflow review policy"
status: validated
issue: 84
---

## 承诺清单 / Commitments

> 这是本轮已批准 proposal 的稳定快照，供 planner / executor / reviewer / 终态汇报核对参照。
> 本设计只定义工作流与提示词/文档/测试约束，不实现代码。

用户已批准方向：

1. 引入 **Lens Swarm protocol**：对复杂设计和泛化对抗审查请求，允许 coordinator fan out 多个窄视角 read-only scout agent，先收集风险、边界与改进建议，再进入 synthesis。
2. 新增 **`brainstorm-scout` agent**：轻量 read-only scout，只负责一个 lens，一次输出短格式 findings，不写文件、不执行命令、不参与 reviewer 循环。
3. 在复杂设计进入 planner 前加入 **Discovery Swarm**：brainstormer 对复杂/跨模块/工作流敏感设计先派 scouts 做发现，再把 synthesis 写入 design.md。
4. 泛化对抗审查请求默认走 **Adversarial Swarm**：用户说“对抗性审一下 / 红队看看 / 找几个 sub 看看”等未指定具体 critic role 时，由 swarm 覆盖多视角审查。
5. 保留 **显式 critic-role 兼容性**：用户明确点名 `critic` role（如 `redteam` / `yagni` / `conservative` / `archaeologist` / `cross-family`）时仍走既有 `critic` role 路径，不被 swarm 改写语义。
6. planner 增加 **review policy**：把 swarm 发现的风险观察映射到 plan task 的审查要求，明确哪些任务不得跳过 reviewer。
7. executor 只能按 **白名单** 跳过低风险 reviewer：低风险必须由 executor 验证满足 whitelist 条件，implementer 不能自行决定 skip review。
8. 高风险表面强制完整 reviewer：agent prompts、lifecycle/runtime/deploy、contracts、行为影响、secrets/safety、任何带 risk observation 的 task，必须跑完整 reviewer。
9. 更新 tests / docs / drift guards：覆盖新 agent 注册、prompt contract、swarm 触发规则、critic role 兼容、planner review policy、executor skip-review whitelist、AGENTS.md 镜像与 drift guard。

## Problem Statement

micode 当前在复杂设计与对抗审查阶段有两个相反但相关的问题：

1. **复杂设计前置发现不足**：brainstormer 通常依赖一个主 agent 的连续推理来识别风险与边界。对于 agent prompt、lifecycle、planner/executor/reviewer 合约这类高耦合工作流变更，单一路径容易漏掉隐藏入口、兼容性约束、drift guard、测试镜像和“执行阶段不能打断用户”等跨阶段约束。
2. **对抗审查调度粒度不稳定**：已有 `critic` agent 适合用户明确点名 role 的审查，但用户泛化表达“找几个 sub 审一下 / 对抗性看一眼”时，主 agent 仍需要临时选择 role 与 prompt，容易视角不足或重复派发。

同时，executor reviewer 成本较高。我们希望允许严格低风险任务跳过 reviewer，但不能让高风险工作流变更绕过人工级审查。因此需要把“前置 swarm 发现 → planner 风险标注 → executor 白名单判断 → reviewer 强制覆盖”的链路设计成稳定合约。

## Constraints

- 本次是 workflow-sensitive 变更，涉及 agent prompts、agent registry、planner/executor/reviewer contract、AGENTS.md 文档镜像与 drift guards，必须走 lifecycle + planner + executor。
- Lens Swarm 与 user-triggered specialists 分离：不得因此自动派 `product-manager` / `software-architect` / `ux-designer` / `architecture-quality-inspector` / `rubric-reviewer`。
- `brainstorm-scout` 必须 read-only：不写文件、不修改状态、不提交、不部署、不重启；只输出证据/风险/边界/建议。
- Discovery Swarm 只在复杂设计或工作流敏感任务前触发；quick-mode、单文件小修、运维查询、明确无需设计的 executor-direct 不触发。
- Adversarial Swarm 是“泛化对抗审查请求”的默认；用户显式指定 `critic` role 时保留既有 critic-role 路径和 max role pairing 语义。
- reviewer skip 必须 whitelist-based 且 executor-verified；implementer 报告不能作为跳过 reviewer 的唯一依据。
- 高风险表面永远不可跳过 reviewer：agent prompts、lifecycle/runtime/deploy、contracts、behavior-impacting、secrets/safety、security/auth、data migration、concurrency/retry/cache、error handling branches、任何 risk observation。
- 不引入 lifecycle_finish / lifecycle_commit hook 自动更新 Atlas 或 Project Memory；知识维护仍由 agent 主动判断。
- 文档与 prompt 镜像必须有 drift guard；避免新增多个 byte-identical 镜像造成维护负担，优先 grep-based key contract tests。

## Approach

采用 **Lens Swarm protocol + lightweight scout agent + coordinator synthesis**。

核心策略：

- `brainstorm-scout` 是可大量并行派发的窄视角 scout，不替代 `critic`、不替代 planner/reviewer，也不直接拍板。
- brainstormer 在复杂设计前使用 Discovery Swarm，将多个 lens findings 综合进 design 的 Constraints / Approach / Components / Testing Strategy / Open Questions。
- 泛化对抗审查请求使用 Adversarial Swarm，默认覆盖互补视角；显式 critic role 请求仍走 `critic`，保护用户已有肌肉记忆与 role 语义。
- planner 将 design 中的 swarm findings 转成 review policy：每个 task 的风险来源、是否允许 skip reviewer、skip 条件、强制 reviewer 原因。
- executor 在 batch 执行时只对白名单低风险 task 跳过 reviewer；一旦触发高风险条件或存在 swarm/planner/reviewer risk observation，就走完整 reviewer。

我选择这个方案，因为它把“多视角发现”放在设计前端，把“审查强度”放在 executor 端由白名单控制，中间通过 planner contract 串起来；既提升复杂设计质量，又不会让 swarm 输出直接变成不可控的执行副作用。

## Architecture

```text
用户提出复杂设计 / 工作流敏感变更
  ↓
brainstormer 判断需要 Discovery Swarm
  ↓
Lens Swarm protocol
  ├─ brainstorm-scout(lens: archaeology/history)
  ├─ brainstorm-scout(lens: boundary/entrypoints)
  ├─ brainstorm-scout(lens: regression/drift-guards)
  ├─ brainstorm-scout(lens: safety/recovery)
  └─ brainstorm-scout(lens: YAGNI/minimal-scope)
  ↓
brainstormer synthesis
  ├─ 写入 design.md 的约束、方案、组件、测试策略、open questions
  └─ 保留 Behavior + Commitments 作为后续核对源
  ↓
planner
  ├─ 读取 design 的 swarm findings
  ├─ 生成 review policy
  └─ 标注 task 是否 eligible for low-risk reviewer skip
  ↓
executor
  ├─ whitelist 验证 low-risk skip
  ├─ 高风险 surfaces 强制 reviewer
  └─ 汇总 review/skip 结果与 risk observations
  ↓
terminal report
  ├─ 需求核对表
  ├─ 行为验收
  └─ reviewer coverage / skip 说明
```

泛化 adversarial review 入口：

```text
用户说“找几个 sub 对抗性看一下”
  ↓
brainstormer / commander 识别为 general adversarial request
  ↓
Adversarial Swarm via brainstorm-scout lenses
  ↓
主 agent synthesis 后停下等用户决定
```

显式 critic-role 入口保持不变：

```text
用户说“派 critic redteam / 派 yagni / 派 conservative”
  ↓
调用 critic(role=redteam|yagni|conservative|archaeologist|cross-family)
  ↓
主 agent synthesis 后停下等用户决定
```

## Components

### Component 1: Lens Swarm protocol

新增一段统一 prompt 协议，定义 swarm 的目标、触发、lens 选择、并发上限、输出格式与 synthesis 规则。

协议要点：

- swarm 是 **read-only discovery/review mechanism**，不是 execution mechanism。
- 每个 scout 只拿一个 lens，不做全局方案设计，不修改文件。
- 每个 finding 必须短、可行动、带证据或明确 Cannot Assess。
- 主 agent 必须 synthesis：去重、分级、说明采纳/不采纳，并把采纳内容写入 design / review policy / 用户汇报。
- swarm 不自动进入 lifecycle、planner、executor；仍需用户在 brainstorm 阶段批准进入落地。

建议 lens 池：

- `history-archaeology`：查相关 prompt / workflow 历史和既有设计约束。
- `entrypoint-boundary`：找所有入口路径与兼容性边界。
- `regression-drift-guard`：找 tests/docs/AGENTS.md mirror/drift guard 风险。
- `safety-recovery`：找 lifecycle、secrets、runtime、rollback/recovery 风险。
- `minimal-scope-yagni`：挑战过度设计，提出最小可落地版本。
- `contract-integration`：检查 planner/executor/reviewer contract 是否闭环。

### Component 2: `brainstorm-scout` agent

新增轻量 subagent：

- `mode: "subagent"`
- read-only 工具策略：允许读取/搜索/lookup，禁止写入、编辑、提交、部署、重启。
- 输入必须包含：proposal/design excerpt、lens id、scope、expected output limit。
- 输出必须包含：`Lens`、`Findings`、`Cannot Assess`、`Suggested synthesis notes`。
- 不输出 `APPROVED / CHANGES REQUESTED`，避免与 reviewer/critic loop 混淆。
- 不进入 executor routing，不参与 implementer/reviewer cycle。

### Component 3: Discovery Swarm before planner

brainstormer 在 design finalizing 前增加条件触发：

触发条件任一满足即可：

- 涉及 agent prompts、lifecycle、planner、executor、reviewer、commander、octto、spawn_agent、Task dispatch 等 workflow contract。
- 跨 3 个以上模块或入口路径。
- 引入新的 agent、协议、review policy、skip policy、drift guard。
- 有明显安全/secret/runtime/deploy/recovery 风险。
- 用户明确要求“多找几个角度先看看”。

不触发：quick-mode、单文件 typo、纯 docs 小修、纯状态查询、用户明确要求不要设计探索。

Discovery Swarm 的输出进入 design.md：

- Constraints：新增不可破坏约束。
- Approach：说明采纳的方案与舍弃替代。
- Components：列出需要改的 agent/prompt/test/doc surface。
- Testing Strategy：列出 drift guard 和 contract tests。
- Open Questions：只保留用户尚未批准或证据不足的项。

### Component 4: Adversarial Swarm with critic-role compatibility

更新 adversarial review 规则：

- 泛化请求（例如“对抗性审一下”“找几个 sub 看看”“红队过一下但没指定 role”）默认派 Adversarial Swarm。
- 主 agent 选择 3-6 个互补 scout lenses，复杂高风险可更多但必须避免 prompt fatigue；每个 lens 输出短 findings。
- 用户显式指定 `critic` role 或现有 role 名称时，仍调用 `critic` agent 并传 role；不改写为 scout。
- 用户同时要求 “swarm + critic redteam” 时，可以组合，但主 agent 必须在 synthesis 中区分 scout findings 与 critic findings。
- 所有 adversarial review 完成后都停在讨论阶段，等待用户明确 `go / proceed / 进入落地`。

### Component 5: Planner review policy

planner 在 plan header 或每个 task 中体现 review policy。实现细节由 planner 后续决定，但必须表达以下语义：

- design-swarm findings 中的 risk observation 必须映射到受影响 task。
- task 若触碰高风险表面，标记 reviewer mandatory。
- task 若完全符合低风险 whitelist，才标记 reviewer-skip eligible。
- planner 不能让 skip-review eligibility 覆盖 high-risk mandatory rule。
- review policy 必须作为 executor context-brief 的一部分传给 implementer/reviewer。

建议低风险 whitelist：

- prompt-only 文案微调且不改变 workflow contract。
- docs mirror 更新且无规范语义变化。
- test-only drift guard 增补，不改变生产逻辑。
- agent label/title/metadata 更新且不影响 dispatch/routing。
- 纯类型收窄或格式整理，无行为变化。

任一条件存在则移出 whitelist：

- 新 agent / agent prompt contract / dispatch routing。
- lifecycle/runtime/deploy/recovery。
- contracts/API/schema/data migration。
- behavior commitments 或用户可见行为。
- secrets/safety/security/auth。
- concurrency/retry/cache/error handling。
- swarm/critic/reviewer 中出现 risk observation。

### Component 6: Executor whitelist-based low-risk review skipping

executor 增加最终判定权：

- implementer 可以报告“看起来低风险”，但不能决定 skip reviewer。
- executor 必须检查 planner review policy + file surface + task summary + test result + risk observations。
- 只有全部满足 whitelist 且无 high-risk trigger 时，executor 才可记录 `review skipped: low-risk whitelist`。
- skip 记录必须进入 batch summary 和终态实现记录，便于用户知道哪些任务未跑 reviewer。
- 一旦 executor 无法判断，默认跑 reviewer。

### Component 7: Full reviewer mandatory for high-risk surfaces

以下任务必须跑完整 reviewer：

- `src/agents/**` prompt 或 agent contract 变化。
- lifecycle tools / lifecycle state machine / finish / commit / recovery / worktree cleanup。
- runtime/deploy/restart/network/proxy/infra 相关。
- planner/executor/reviewer contract 或 context-brief schema。
- cross-domain contract、API schema、shared types、data migration。
- Behavior / Commitments / user-visible acceptance 相关实现。
- secret handling、permission、auth、安全边界。
- concurrency、retry、cache、error handling branches。
- 任意 swarm / critic / reviewer / implementer 上报 risk observation 的 task。

### Component 8: Tests, docs, and drift guards

需要新增或更新的测试/文档面：

- agent registry tests：`brainstorm-scout` 被导出、注册、标记 read-only。
- prompt contract tests：`brainstorm-scout` 包含 lens-only、short findings、no writes、no approval loop。
- brainstormer tests：Discovery Swarm trigger、Adversarial Swarm trigger、explicit critic-role compatibility。
- planner tests：review policy 文案存在；risk observation → reviewer mandatory；low-risk whitelist 不能覆盖 high-risk。
- executor tests：skip reviewer 只能 executor 判定；high-risk surfaces 强制 reviewer；无法判断默认 reviewer。
- AGENTS.md mirror tests：Lens Swarm、Discovery Swarm、Adversarial Swarm、review skip whitelist、critic compatibility 关键字符串存在。
- drift guard tests：brainstormer/commander/octto 若共享 adversarial review 文案，选择 byte-identical 或 grep-based 一种，并在测试中固定。

## Data Flow

```text
复杂需求进入 brainstormer
  ↓
读取 Atlas / Project Memory / Mindmodel / 相关代码上下文
  ↓
判断是否触发 Discovery Swarm
  ↓
spawn brainstorm-scout per lens（并行、read-only）
  ↓
收集 lens findings
  ↓
brainstormer synthesis
  ├─ 采纳：写入 design constraints / approach / components / testing strategy
  ├─ 不采纳：说明原因，避免静默丢弃
  └─ 证据不足：写入 Open Questions 或 Cannot Assess
  ↓
用户批准进入落地
  ↓
planner 读取 design + swarm synthesis
  ↓
planner 生成 micro-task plan + review policy
  ↓
executor dispatch
  ├─ high-risk / risk observation → implementer → reviewer
  ├─ whitelist low-risk → implementer → executor verifies skip
  └─ uncertain → implementer → reviewer
  ↓
terminal report 汇总 reviewer coverage / skipped low-risk tasks
```

## Error Handling

**Scout 失败或超时**：主 agent 保留其他 scout findings；若失败 lens 是安全/contract 关键 lens，则 synthesis 标记 `Cannot Assess`，不能把高风险设计当低风险推进。

**Scout 输出过长或跑题**：主 agent 只采纳可证据化、可行动 findings；跑题内容不进入 design。必要时在 synthesis 中说明“discarded as out of scope”。

**Swarm findings 互相冲突**：主 agent 不强行平均；按证据强度和项目约束取舍，把未解决冲突放入 Open Questions 或要求用户决策。

**显式 critic role 与 swarm 触发冲突**：显式 role 优先。用户点名 `critic redteam` 就调用 `critic`，除非用户同时要求 swarm。

**planner 漏标 review policy**：executor 不能因为 planner 缺字段就跳过 reviewer；缺 policy 时默认 full reviewer。

**executor whitelist 判断不确定**：默认 full reviewer。

**implementer 请求跳过 reviewer**：仅作为信号，executor 必须独立验证；不满足 whitelist 即 reviewer mandatory。

**高风险任务无测试**：reviewer 仍 mandatory；测试缺失本身作为 review finding 或 plan risk surface。

## Testing Strategy

- `bun test` 覆盖新增 `brainstorm-scout` agent contract：read-only、lens-only、输出短格式、不输出 reviewer verdict。
- agent registry/index 测试确保 `brainstorm-scout` 可被 `spawn_agent` 发现，但不进入 executor output-class routing。
- brainstormer prompt tests 覆盖：Discovery Swarm before planner、Adversarial Swarm default、explicit critic-role compatibility、user-triggered specialists 不被自动派。
- planner prompt tests 覆盖：review policy、risk observation propagation、high-risk mandatory reviewer、low-risk whitelist wording。
- executor prompt tests 覆盖：executor-verified skip、implementer cannot skip、uncertain defaults to reviewer、skip summary reporting。
- reviewer prompt tests 覆盖：高风险 surfaces 与 behavior/contract drift 检查语义仍存在。
- AGENTS.md mirror grep tests 覆盖本设计新增 workflow contract，避免 prompt 与文档漂移。
- 运行 `bun run check` 作为最终质量门；若涉及 prompt snapshots，补充对应 targeted tests。

## Open Questions

- Discovery Swarm 默认 scout 数量建议为 3-5；极复杂 workflow 可扩到 6-8，但具体上限由 planner 结合现有 spawn_agent 成本和 prompt 长度决定。
- `brainstorm-scout` 是否需要机器可解析 JSON final marker：初版不要求，保持短 markdown findings；若 executor 后续需要自动消费再引入结构化 marker。
- low-risk whitelist 是否需要独立配置文件：初版写在 executor/planner prompt 与 AGENTS.md mirror 中，避免过早抽象。

## Behavior

- 当用户提出复杂设计或 workflow-sensitive 变更时，brainstormer 会先用 Discovery Swarm 多视角发现风险和边界，再写设计并进入 planner；用户会看到 design 中显式吸收 swarm findings。
- 当用户泛化请求“对抗性审一下 / 找几个 sub 看看”时，系统默认使用 Adversarial Swarm 产出多视角 findings；当用户明确点名 `critic` role 时，仍按既有 `critic` role 执行。
- planner 输出会包含 review policy，使 executor 知道哪些 task 可尝试低风险跳过 reviewer，哪些必须完整 reviewer。
- executor 只会在白名单低风险、无风险观察、无高风险 surface 时跳过 reviewer；高风险任务和不确定任务会走完整 reviewer。
- 终态汇报会说明 reviewer 覆盖与低风险 skip 情况，用户能核对本设计承诺是否被满足。
