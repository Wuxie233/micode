---
date: 2026-05-23
topic: "CodeGraph Usage Policy in global AGENTS.md + AGENTS bloat audit"
issue: 117
scope: docs
---

# CodeGraph Usage Policy (Global AGENTS.md) + Bloat Audit — Design

**Goal:** 在全局 `~/.config/opencode/AGENTS.md` 中加入一段**安全默认**的 CodeGraph 使用策略，让所有 OpenCode 会话在未显式配置 CodeGraph 之前都能"知道何时不要用、何时按需启用、如何降级"。同时对全局 AGENTS.md 当前已较为庞大的内容做一次**轻量 bloat audit**，给出后续瘦身/迁移的方向（不在本任务里做删改）。

**Scope:** 纯文档/策略变更。不配置 CodeGraph、不安装依赖、不跑 init/index、不重启 OpenCode、不写任何代码片段（policy 段落仅含散文规则与决策表）。

---

## 承诺清单 / Commitments

引用用户原话与本轮明确承诺的用户可见需求 / 验收点：

- "Create a concise validated design for adding a safe-default CodeGraph Usage Policy to the global AGENTS.md" → 设计稿描述要写入全局 `~/.config/opencode/AGENTS.md` 的一段新策略章节（"CodeGraph Usage Policy"），采用**安全默认 = 默认不依赖、按需启用、明确降级**。
- "auditing global AGENTS bloat" → 设计稿包含对当前 `~/.config/opencode/AGENTS.md`（438 行 / 16 个 `##` 段）的轻量 bloat audit 方法与初步观察，不在本任务里执行删改。
- "Design only, no implementation" → 本次产出仅 `thoughts/shared/designs/...` 一份 markdown，不动 `AGENTS.md` 本身、不动任何代码、不跑命令。
- "Include Commitments, Goal Contract, Behavior, and a brief bloat-audit approach" → 设计稿必须包含这四节，且 Behavior 段是可选第 10 段、Goal Contract 是第 11 段，按 micode 既有 design.md 模板顺序排布。
- "Keep changes scoped and no code snippets beyond policy prose" → 设计稿中策略文本采用散文 + 决策表，**禁止**出现 shell / TypeScript / JSON / YAML 代码块作为策略主体；frontmatter 与小型示意表格（markdown 表格）不算代码块。
- "Do not configure CodeGraph, install dependencies, run init/index, or restart OpenCode" → 设计稿明确声明这些都属于 Non-goals 与后续任务范畴。
- 返回路径给调用方，供 planner handoff。

> Sub-decision 备注：本设计稿对若干本可在 brainstorm 阶段问用户的细节采用了保守默认，并显式记录在 Open Questions 段，供后续 planner / 用户复核：
> - "全局 AGENTS.md 中新章节插入位置" → 默认插在 `## Support Files (load on demand)` 之前（参考类章节聚集区），不打散现有 v9 workflow 段落。
> - "CodeGraph 默认开关" → 默认 **off / 按需启用**，因为该工具未在本环境中确认已安装与索引。
> - "策略段名称" → 默认 `## CodeGraph Usage Policy`（与现有 `## Project Memory (v9)` / `## Subagent Resilience (v9)` 风格对齐）。
> - "bloat audit 是否产出 follow-up issue" → 默认**不**自动开 issue，仅在设计稿中列出观察与建议；是否开 follow-up 由用户决定。

---

## Goal Contract

**Objective**
在不引入任何代码变更、不动 CodeGraph 运行时状态的前提下，向全局 `~/.config/opencode/AGENTS.md` 增加一段**安全默认**的 CodeGraph 使用策略，并对全局 AGENTS.md 当前规模做一次轻量 bloat audit，产出可被 planner 直接接续的设计稿。

**Non-goals**
- 不修改 `~/.config/opencode/AGENTS.md` 本身（本任务是 design only）。
- 不配置 CodeGraph，不安装任何依赖，不运行 init / index / refresh 命令。
- 不重启 OpenCode / opencode-web.service / 任何 opencode 进程。
- 不在本设计稿中提供任何 shell / TS / JSON / 完整 YAML 代码块作为"策略示例"——策略以散文与决策表表达。
- 不对全局 AGENTS.md 现有章节做删除 / 合并 / 重命名（即使 bloat audit 发现候选）。
- 不引入新的 plugin tool、agent、slash command、MCP server。
- 不触碰项目本地 `AGENTS.md`（包括 micode 仓库内的 `AGENTS.md`）。
- 不写 Project Memory / Atlas 节点（由后续 planner / executor 阶段按需决定）。

**Acceptance items**

- **AC1 — 设计稿落盘**：`thoughts/shared/designs/2026-05-23-codegraph-agents-policy-design.md` 在 issue #117 的 worktree 中存在、frontmatter 含 `date / topic / issue: 117 / scope: docs`，并被作为返回路径传回调用方。
- **AC2 — Commitments / Goal Contract / Behavior 三段齐备**：设计稿同时含 `## 承诺清单 / Commitments`、`## Goal Contract`（含 Objective / Non-goals / Acceptance items / Required evidence / Blocker policy / Completion rule 六项）、`## Behavior` 三段，顺序符合 micode design.md 既有约定（Commitments → Goal Contract → 主体九段 → Behavior 末尾）。
- **AC3 — 策略章节描述完整**：设计稿主体明确描述将要写入全局 AGENTS.md 的 `## CodeGraph Usage Policy` 章节包含哪些子部分（默认开关、何时使用、何时不使用、降级路径、Secret/隐私边界、与 mindmodel / atlas / project memory 的关系、Drift guard 提示），但**不**给出该章节的最终散文成品（成品由后续 planner → executor docs 任务产出）。
- **AC4 — 安全默认明确**：设计稿在 Constraints 与 Approach 段中显式声明 "default = off / opt-in"，"unconfigured → degrade to existing search / mindmodel / atlas paths"，"never block primary workflow on CodeGraph availability"。
- **AC5 — bloat audit 方法可执行**：设计稿在主体中含独立一节 "Global AGENTS.md Bloat Audit"，给出量化指标（行数、段数、重复主题、镜像段落候选）、初步观察（基于当前 438 行 / 16 段），以及后续可执行的 audit 步骤（不在本任务里执行）。
- **AC6 — 范围守门**：设计稿不含任何 shell / TS / JSON 代码块作为策略主体；不含修改 `~/.config/opencode/AGENTS.md` 的 diff；不含安装 / 配置 / 重启命令。

**Required evidence**

- AC1：`File diff: thoughts/shared/designs/2026-05-23-codegraph-agents-policy-design.md (new file with required frontmatter)`；`Behavior demo: 调用方收到返回路径并能 Read 该文件`。
- AC2：`File diff: 同一设计稿中 grep "^## 承诺清单 / Commitments" / "^## Goal Contract" / "^## Behavior" 各命中 1 次`。
- AC3：`File diff: 设计稿主体含 ## Approach 与 ## Components 段，列出 CodeGraph Usage Policy 章节的子部分清单`。
- AC4：`File diff: 设计稿 Constraints / Approach 段含 "default off" / "opt-in" / "degrade" / "never block" 等关键字符串`。
- AC5：`File diff: 设计稿含 ## Global AGENTS.md Bloat Audit 段，含量化指标与后续步骤清单`。
- AC6：`Behavior demo: 通读设计稿确认无 fenced code block 用作策略主体；无 install/configure/restart 指令`。
- Planner handoff：`Behavior demo: planner agent 读取本设计稿后可直接生成 plan（含 1 个 docs 任务负责把策略章节真正写入 ~/.config/opencode/AGENTS.md，1 个可选 docs 任务负责 bloat audit follow-up）`。

**Blocker policy**

只有以下情况停下来等用户决策：
- 用户在 Open Questions 段中标记的任一保守默认被显式否决（章节插入位置 / 默认开关 / 章节名 / 是否开 follow-up issue）。
- 发现写设计稿动作会触碰到 `~/.config/opencode/AGENTS.md` 本身或 micode 仓库代码（应当不会，此为防御性条款）。
- worktree 中已存在同名设计稿且内容与当前任务语义不一致（应触发 mismatched-skeleton resume 决策）。

非阻塞、按保守默认处理的情况：
- CodeGraph 当前是否已安装 / 已索引 → 默认假设"未配置"，策略按 opt-in 写。
- 全局 AGENTS.md 后续是否要拆分子文件（如 `~/.config/opencode/memory/` 进一步细分）→ 留作 bloat audit follow-up，本设计不决断。
- "CodeGraph" 在此环境中具体指哪个工具实现 → 用泛化术语描述（"any CodeGraph-style code indexer / graph navigator"），策略不绑定具体实现。

**Completion rule**

当 AC1–AC6 全部满足、设计稿路径已返回给调用方、且未触发 Blocker policy 时，本任务标记为 complete。后续策略段真正落地到 `~/.config/opencode/AGENTS.md`、bloat audit 真正执行 / 产出 follow-up issue，**不**计入本任务的 completion；那些是 planner 阶段拆出的独立 task。

---

## Problem Statement

当前全局 `~/.config/opencode/AGENTS.md`（438 行 / 16 个顶级段）已经覆盖了 v9 主工作流、issue-driven lifecycle、ownership 安全闸、Decision Autonomy、Multi-Round Requirement Alignment、Interactive Question Tools 三档表、Project Memory v9、Subagent Resilience、Adversarial Review、Completion Notification 等核心约束，但**没有任何一条关于 "CodeGraph" 类工具（代码图索引 / 符号图导航 / cross-repo code graph）的使用边界**。

潜在风险：
1. 当某个 OpenCode 会话挂载或暴露了 CodeGraph 工具时，agent 可能在**未配置、未索引、与项目语义不匹配**的情况下盲目调用，浪费 token、误导路由、甚至触发慢路径阻塞 primary workflow。
2. 当 CodeGraph **不可用**时，agent 可能本应直接走 `grep` / `glob` / `mindmodel_lookup` / `atlas_lookup` 这些已有路径，却尝试反复 retry CodeGraph，造成 dead-end 调用。
3. CodeGraph 的索引可能携带或暴露源码片段；目前没有显式声明它的 Secret / 隐私边界与 Project Memory / Atlas 的关系。
4. 在引入安全默认策略之前，用户每次新建 CodeGraph-aware 环境都要重新口头交代规则，不可持续。

同时，进行该新增动作前需要顺手做一次轻量 bloat audit：在我们持续往全局 AGENTS.md 加策略段（CodeGraph 是又一段）之前，需要意识到目前体积、识别可能的镜像 / 重复 / 可外移段落，避免后续每次新策略都使全局 AGENTS.md 单调膨胀至 agent 难以稳定遵循。

---

## Constraints

- **Default off / opt-in**：策略文本必须明确"在未显式配置 CodeGraph 之前，agent 默认不调用 CodeGraph 工具"。
- **Never block primary workflow**：CodeGraph 不可用、慢、超时、报错时，agent **不得**因此停下来报 blocked；必须 degrade 到既有 `grep` / `glob` / `mindmodel_lookup` / `atlas_lookup` / `project_memory_lookup` 等路径。
- **No new tools / agents / commands**：本设计只产出策略文本草案描述，不引入 plugin tool、subagent、slash command、MCP server 或配置文件。
- **No code blocks as policy body**：策略段落以散文 + markdown 决策表表达；不嵌入 shell / TS / JSON / YAML 代码块。
- **No mutation in this task**：本任务只写 `thoughts/shared/designs/...`；不修改 `~/.config/opencode/AGENTS.md`；不修改任何 `src/` 文件。
- **Lifecycle-bound**：本任务在 issue #117 worktree 中执行，设计稿放该 worktree 的 `thoughts/shared/designs/` 下；`thoughts/` 已被 project-gitignored，但 lifecycle artifact pointer 由后续阶段记录。
- **Atlas / Project Memory boundary**：本任务不写 Atlas vault、不写 Project Memory；任何 promote 决策由后续 planner / executor 在落地阶段按 protocol 自行判断。
- **No restart**：高影响安全规则——不重启 OpenCode 服务。
- **Secret hygiene**：设计稿与未来策略文本均不得粘贴具体 CodeGraph 配置 / token / 私有索引路径。

---

## Approach

整体思路：**先写策略骨架，再守门安全默认，最后顺手 audit**。

1. **新增一节 `## CodeGraph Usage Policy`**（落地动作由后续 planner 任务执行；本设计只描述形状）。该节采用与现有 `## Project Memory (v9)` / `## Subagent Resilience (v9)` 同构的散文体例，包含：
   - 一句话场景定位（"CodeGraph 是可选的代码图索引层，不是 OpenCode 主路径"）。
   - **决策表**：在什么情况下用 / 不用 CodeGraph，对照已有的 `grep` / `glob` / `mindmodel_lookup` / `atlas_lookup` / `project_memory_lookup` / `codebase-locator` / `codebase-analyzer` / `pattern-finder`。
   - **默认状态**：未配置 → 默认 off；agent 不主动调用、不报告 "CodeGraph unavailable"。
   - **降级路径**：CodeGraph 错误 / 超时 / 返回空 → fallback 顺序（先 `mindmodel_lookup` / `atlas_lookup`，再 `grep` / `glob`，最后 spawn 子 agent）。
   - **Secret / 隐私边界**：禁止把 CodeGraph 索引内容写入 Project Memory / Atlas / GitHub issue / PR / QQ notification / 公开预览；本地调试可以看，远端 egress 不行。
   - **与既有知识层关系**：CodeGraph ≠ Mindmodel（代码风格） ≠ Atlas（共享心智模型） ≠ Project Memory（历史决策）；明确职责分工，避免重复。
   - **Drift guard 提示**：策略变更的单源是 `~/.config/opencode/AGENTS.md` 本节；本节若被项目本地 `AGENTS.md` 覆盖，则该项目的覆盖优先。
2. **插入位置**：默认插在 `## Support Files (load on demand)` 之前，即排在 `## Completion Notification (QQ)` 之后、`## Support Files` 之前。理由：CodeGraph 是"可选辅助工具"，与 Support Files / Preview Hosting 这一组"环境辅助"段落聚集。
3. **轻量 bloat audit**：在本设计稿独立一节给出量化指标（当前行数、段数）、识别已存在的镜像段落（如多个 `## ... v9` 段彼此引用、与 `~/.config/opencode/memory/*.md` 重叠的部分），列出**候选**可外移到 support file 的章节；**不在本任务里实际外移或删除**。
4. **范围守门**：明确 design-only、no install、no restart、no code body。

不采用的替代方案：
- ❌ 直接在 micode 仓库 `AGENTS.md` 加：CodeGraph 是跨项目通用工具，应在全局策略层而非项目层定义。
- ❌ 引入新的 MCP / plugin 配置：超出"design only"范围。
- ❌ 立刻执行 bloat audit 并提交瘦身 PR：超出本任务承诺范围，也违反 minimal scope。

---

## Architecture

本任务的"架构"是文档结构层面：

```
~/.config/opencode/AGENTS.md (global)
├── ... (现有 16 段保持不变)
├── ## Completion Notification (QQ)
├── ## CodeGraph Usage Policy           ← 本设计提议新增
├── ## Support Files (load on demand)
└── ## Preview Hosting
```

CodeGraph Usage Policy 段在职责光谱中的位置：

| 知识层 | 单源位置 | 回答的问题 |
|---|---|---|
| Mindmodel | `.mindmodel/` | 代码具体怎么写（风格、约定） |
| Atlas | `atlas/` | 项目现在是怎样组织的（共享心智模型） |
| Project Memory | SQLite (per-project) | 之前为什么这么选 / 踩过什么坑 |
| **CodeGraph (proposed)** | **可选外部工具 + 全局 AGENTS.md 策略** | **符号 / 调用图导航；按需开启的加速器** |
| Built-in search | `grep` / `glob` / `Read` | 当下文件内容查找 |
| Subagent suite | `codebase-locator` / `codebase-analyzer` / `pattern-finder` | 开放式复杂探索 |

CodeGraph 不是新知识层；它是**可选的加速器**，与 built-in search / subagent suite 并列，且永远可降级到后者。

---

## Components

设计稿对将来要写入 `~/.config/opencode/AGENTS.md` 的 `## CodeGraph Usage Policy` 章节，提出以下子部分（**仅描述形状，不在此处给出最终散文**）：

1. **Scope sentence**：一句话定位"CodeGraph 是可选的、按需启用的代码图索引层"。
2. **Default state**：默认 off / opt-in 的明确声明，以及"未配置时 agent 不主动尝试调用、不报 unavailable"的规则。
3. **When to use（决策表）**：以 markdown 表格列出"任务类型 → 推荐路径"，例如：
   - 找单个文件名 → `glob`，**不要** CodeGraph。
   - 全文搜某字符串 → `grep`，**不要** CodeGraph。
   - 跨模块调用关系 / 大规模符号导航 → 若已配置 → CodeGraph；否则 → `codebase-analyzer` / `pattern-finder` subagent。
   - 项目历史决策 → `project_memory_lookup`，**不要** CodeGraph。
   - 代码风格约束 → `mindmodel_lookup`，**不要** CodeGraph。
4. **When NOT to use**：枚举禁用场景（未配置、无索引、单文件级问题、慢路径会阻塞 primary workflow、敏感仓库未确认隐私边界）。
5. **Degradation path**：失败时的明确 fallback 顺序，以及"不得 retry > N 次 / 不得 surface 'CodeGraph unavailable' 给用户"的规则。
6. **Secret / privacy boundary**：与全局 `## Operational Preferences → Secret Handling Boundary` 一致——本地可见、远端 egress 禁止把索引内容写入 GitHub / Project Memory / Atlas / 公共预览。
7. **Relationship to existing layers**：明确 CodeGraph 不是 Mindmodel、不是 Atlas、不是 Project Memory，避免 agent 把 CodeGraph 结果当作 durable knowledge。
8. **Project override note**：项目本地 `AGENTS.md` 可覆盖此策略（与现有 Priority Rules 段一致）。
9. **Drift guard hint**：本节单源即此处；不在 micode 项目 `AGENTS.md` 镜像本段；如未来引入相关测试 / runtime tooling，drift guard 由那时设计。

---

## Data Flow

本任务的"数据流"是文档与决策流：

1. 用户在 issue #117 worktree 中触发本任务 →
2. planner agent 读取本设计稿，生成一个 docs 任务："把 §Components 描述的章节写入 `~/.config/opencode/AGENTS.md`"，以及一个可选 docs 任务："执行 §Bloat Audit 提到的步骤" →
3. executor → implementer-general 真正编辑全局 AGENTS.md（在 issue #117 worktree 之外，因为全局 AGENTS.md 不属于 micode 仓库；可能需要单独的 mutation 路径 + 用户授权） →
4. reviewer 校验策略段含 default off / degrade / never block / secret boundary 等关键字符串 →
5. lifecycle_finish 关闭 issue #117。

⚠️ **关键约束**：`~/.config/opencode/AGENTS.md` **不在** micode 仓库 worktree 内。后续 planner 设计 docs 任务时必须把它当作 "external file mutation"，需要用户在执行阶段显式授权，且不可被 lifecycle_commit / push 自动捕获。该约束本设计提示出来，但最终决定留给 planner / 执行阶段。

---

## Error Handling

本设计稿落盘阶段可能的失败：
- 文件路径不存在 → 上层 worktree 已确认存在 `thoughts/shared/designs/`，路径可直接写入。
- 同名文件已存在 → 按 `<resume-rule>` 检查；当前 `ls` 未发现同名 → 视为 fresh write。
- 写盘失败（权限 / 磁盘）→ 报告失败、停止、不重试 destructive 操作。

未来策略落地阶段（不属于本任务）的失败模式：
- 全局 AGENTS.md 已存在内容冲突段名 → 当前 16 段名无 `CodeGraph`；冲突概率低。
- 用户拒绝 default off → 走 Open Questions 路径，由用户决定。
- bloat audit 发现的"重复段落"实际上有微妙差异 → audit 阶段标记 "merge candidate"，不自动合并。

---

## Testing Strategy

本任务是 design-only 文档变更，**不引入代码测试**。验证方式：

- **结构验证**：通读设计稿确认含 frontmatter、Commitments、Goal Contract（6 子项齐全）、Problem Statement / Constraints / Approach / Architecture / Components / Data Flow / Error Handling / Testing Strategy / Open Questions / Behavior / Bloat Audit 段；段顺序符合既有 micode design.md 模板。
- **关键字符串 grep 验证**：在设计稿中能 grep 到 `default off` / `opt-in` / `degrade` / `never block` / `secret` / `Project Memory` / `Atlas` / `Mindmodel` 等关键 token。
- **范围验证**：grep 设计稿确认无 fenced code block（```sh / ```ts / ```json / ```yaml）作为策略主体；无 `systemctl` / `npm install` / `pnpm install` / `bun install` / `opencode-index` 之类命令。
- **planner handoff 验证**：人工或 planner agent 读完能直接生成 ≥1 docs task 与 ≥1 可选 audit task，不需要再回头问用户基础信息。

未来策略段落落地后的测试由那时的 planner 设计；本设计不预先决定。

---

## Open Questions

以下是 brainstorm 阶段未与用户逐项确认的 sub-decisions，本设计采用保守默认，列出供 planner / 用户复核：

1. **章节名**：默认 `## CodeGraph Usage Policy`。备选：`## CodeGraph Integration Policy` / `## Code Graph Tools Policy`。
2. **插入位置**：默认在 `## Completion Notification (QQ)` 之后、`## Support Files (load on demand)` 之前。备选：紧贴 `## Project Memory (v9)` 之后（与"知识层"聚集）。
3. **默认开关**：默认 off / opt-in。备选：用户在某个环境希望默认 on（应由用户在 planner 阶段显式声明）。
4. **bloat audit 是否产 follow-up issue**：默认**不**自动开，仅在本设计稿 §Bloat Audit 节列出观察。备选：自动开 issue（需用户在 planner 阶段授权）。
5. **bloat audit 是否包含 `~/.config/opencode/memory/*.md` 与 `archive/` 索引文件**：默认只 audit `~/.config/opencode/AGENTS.md` 本体，不下钻到 memory 子文件；备选：一并审计。
6. **"CodeGraph" 是否绑定具体实现**：默认泛化为 "CodeGraph-style indexer"，不绑定具体工具名；备选：用户指定具体实现（如 `codegraph` CLI / 某 MCP server）后再细化。

---

## Behavior

用户在本设计稿落地、且后续 planner / executor 把策略段真正写入 `~/.config/opencode/AGENTS.md` 之后，可以观察到的行为：

- 新建任意 OpenCode 会话时，agent 在系统 prompt 中看到 `## CodeGraph Usage Policy` 段，并在涉及"跨模块搜索 / 调用关系导航"类任务时，**先**判断 CodeGraph 是否已配置；未配置时**不**尝试调用、**不**对用户报告 "CodeGraph unavailable"，直接走 `grep` / `glob` / subagent / `mindmodel_lookup` / `atlas_lookup`。
- 当 CodeGraph 已配置但慢 / 出错时，agent 不阻塞主流程，自动 fallback 到上述路径，最多在终态汇报中以一行说明 "CodeGraph 调用失败，已 fallback"。
- agent **不**把 CodeGraph 返回的代码片段写入 Project Memory / Atlas / GitHub issue / PR / QQ notification / 公开预览。
- 项目本地 `AGENTS.md` 若有覆盖（例如某项目显式禁用 CodeGraph），那个项目的会话遵循覆盖规则。
- 本任务**本身**不立即改变任何运行时行为；用户在 issue #117 完成后能从设计稿路径读到完整方案，但全局 AGENTS.md 内容此时仍是 438 行 / 16 段不变。
- bloat audit 章节本身不立即触发任何变更；用户可以选择把 audit 观察转成 follow-up issue 或留在设计稿里供参考。

---

## Global AGENTS.md Bloat Audit

### 当前量化指标（2026-05-23 快照）

- 文件：`~/.config/opencode/AGENTS.md`。
- 行数：**438 行**。
- 顶级 `##` 段数：**16 段**。
- 现有段名：Scope / Priority Rules / Primary Workflow (v9) / Operational Preferences / Repository Ownership Awareness (CRITICAL) / Decision Autonomy / Need-First Critical Thinking / Multi-Round Requirement Alignment (pre-lifecycle) / Interactive Question Tools (v9) / Project Memory (v9) / Subagent Resilience (v9) / Adversarial Subagent Review (user-triggered) / Completion Notification (QQ) / Support Files (load on demand) / Preview Hosting。
- Support Files 段已经把 9+ 个领域 playbook 外移到 `~/.config/opencode/memory/`、`archive/`、`secrets/`。

### 初步观察（不在本任务里执行删改）

1. **强度尚可，但单调上升**：当前 438 行约 16 段，对一个 agent 一次性可靠遵循而言已经偏长；每加一段（包括本次拟加的 CodeGraph 段）就更进一步。
2. **候选可外移段**（仅候选，不在本任务删改）：
   - `## Multi-Round Requirement Alignment` 段约 90 行——是 brainstormer/commander 流程的具体规则，可以考虑迁到 `~/.config/opencode/memory/multi-round-alignment.md` 并在主文件留 1-2 句摘要 + 引用。
   - `## Adversarial Subagent Review` 段约 60 行——是 user-triggered 偶发流程，可以同样外移。
   - `## Interactive Question Tools` 段约 60 行的三档表——使用频率高，建议**留在主文件**。
3. **镜像 / 重复主题候选**：
   - "Octto / 内置 question 工具 / plain chat" 三档表在 `Interactive Question Tools` 段和 micode `AGENTS.md` 的 `effect-first-reporting` 相关镜像中均提到（micode 项目侧），属于跨文件镜像，drift guard 由 micode 项目侧测试已覆盖；全局 AGENTS.md 侧无需调整。
   - "Repository Ownership Awareness" 段与 `~/.config/opencode/memory/issue-driven-delivery.md` 内容可能存在概念重叠，建议在 audit follow-up 阶段确认是否可以让全局只保留 1-2 句指向 memory 文件的摘要。
4. **未在主文件出现但相关**：CodeGraph 是当前明确**缺失**的策略主题；本设计补齐这一缺口。

### 后续可执行的 audit 步骤（**不在本任务里执行**）

- 步骤 A：用脚本/手工统计 16 段各自行数，识别 >80 行的段落作为外移候选。
- 步骤 B：对每个候选段，判断它是"高频必读"还是"低频参考"；后者外移到 `~/.config/opencode/memory/<topic>.md`，主文件保留 ≤5 行摘要 + 引用。
- 步骤 C：审查 `~/.config/opencode/memory/*.md` 与主文件的语义重叠（特别是 `issue-driven-delivery.md` / `remote-ask-policy.md` / `windows-bridge.md`），消除"双源"。
- 步骤 D：评估是否值得引入 grep-based drift guard 测试（参考 micode 已有 `tests/agents/agents-md-*.test.ts` 模式）。
- 步骤 E：把 audit 结论沉淀为一个独立 follow-up issue / Project Memory `wrote-decision` 条目，**由用户决定**是否开。

### 不做（明确范围外）

- ❌ 在本任务内执行任何上述步骤 A–E。
- ❌ 在本任务内删除 / 合并 / 重命名全局 AGENTS.md 现有段落。
- ❌ 在本任务内改动 `~/.config/opencode/memory/*.md` 任意一个文件。
- ❌ 在本任务内引入新的 drift guard 测试或脚本。

---

## Handoff

本设计稿落盘后，planner 可基于以下骨架直接出 plan（具体 task 拆分由 planner 决定）：

- **Task 1（docs / general，必做）**：根据 §Components 把 `## CodeGraph Usage Policy` 章节写入 `~/.config/opencode/AGENTS.md`。注意该文件不在 micode 仓库 worktree 内，需用户在执行阶段显式授权 mutation，且不被 lifecycle_commit / push 捕获。
- **Task 2（docs / general，可选）**：根据 §Bloat Audit 后续步骤 A–E 启动一次 audit，产 follow-up issue 或 Project Memory decision；是否启动由用户在 plan 审阅时决定。
- **Task 3（reviewer-mandatory）**：对 Task 1 的落地结果做 reviewer pass，验证关键字符串（default off / opt-in / degrade / never block / secret boundary / Mindmodel / Atlas / Project Memory）齐全且无 fenced code block 作为策略主体。

Planner 与 executor 在执行阶段需遵守的硬约束（本设计已声明）：
- 不配置 CodeGraph、不安装依赖、不跑 init/index、不重启 OpenCode。
- 不写 Project Memory / Atlas（除非 planner / executor 自身按 protocol 在阶段切换 checkpoint 决定 promote）。
- 全局 AGENTS.md 的 mutation 走显式授权路径；不要把它当作仓库内文件随手 commit。

设计稿路径：`thoughts/shared/designs/2026-05-23-codegraph-agents-policy-design.md`（在 issue #117 worktree 内）。
