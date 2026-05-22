---
date: 2026-05-23
topic: "CodeGraph Usage Policy in global AGENTS.md + bloat audit"
issue: 117
scope: docs
contract: none
---

# CodeGraph Usage Policy (Global AGENTS.md) + Bloat Audit — Implementation Plan

**Goal:** 把 design 中 §Components 描述的 `## CodeGraph Usage Policy` 章节（安全默认 = off / opt-in / 永不阻塞主流程 / 明确降级）实际写入 `~/.config/opencode/AGENTS.md`，并产出一份独立的 bloat-audit 观察文档（不在本任务里删改任何现有段落）。

**Architecture:** 纯文档变更，单一 domain (general)，无代码 / 无新工具 / 无重启 / 无 install。所有 mutation 集中在一个**位于 micode 仓库 worktree 之外的外部文件** (`~/.config/opencode/AGENTS.md`) 上；外部文件的变更**不会**被 issue #117 worktree 的 `lifecycle_commit` 捕获，必须显式向用户告知这一边界。bloat-audit 观察文档则落在 worktree 内 `thoughts/shared/` 下，可被 lifecycle 索引。

**Design:** [`thoughts/shared/designs/2026-05-23-codegraph-agents-policy-design.md`](../designs/2026-05-23-codegraph-agents-policy-design.md)

**Contract:** none（单域 docs 任务，不跨 frontend / backend；无需 API contract）

---

## 行为承诺映射

design.md `## 承诺清单 / Commitments` 与 `## Behavior` 段列出的承诺映射如下（自然语言）：

- 承诺 "在全局 `~/.config/opencode/AGENTS.md` 中加入安全默认 CodeGraph 使用策略" → 由 **Task 2.1** 实际写入策略章节；由 **Task 3.1** reviewer 验证关键字符串齐全。
- 承诺 "default off / opt-in，未配置时 agent 不主动调用、不报 unavailable" → 由 **Task 2.1** 在策略文本的 *Default state* 子段落明确写出；由 **Task 3.1** grep 验证关键字符串 `default off` / `opt-in` 出现。
- 承诺 "CodeGraph 失败 / 慢时 degrade 到 grep / glob / mindmodel_lookup / atlas_lookup / subagent，**never block primary workflow**" → 由 **Task 2.1** 在 *Degradation path* 子段落写出；由 **Task 3.1** 验证 `degrade` / `never block` / `fallback` 字符串落地。
- 承诺 "Secret / 隐私边界：本地可见、远端 egress 禁写入 GitHub / Project Memory / Atlas / QQ / 公开预览" → 由 **Task 2.1** 在 *Secret / privacy boundary* 子段落写出；由 **Task 3.1** 验证 `Project Memory` / `Atlas` / `secret` 关键字符串出现。
- 承诺 "CodeGraph ≠ Mindmodel / Atlas / Project Memory，澄清职责" → 由 **Task 2.1** 在 *Relationship to existing layers* 子段落以散文 + 小型 markdown 表说明；由 **Task 3.1** 验证三个名字均出现。
- 承诺 "策略主体不含 shell / TS / JSON / YAML 代码块" → 由 **Task 2.1** 在写入时自我守门；由 **Task 3.1** grep `^```` 在新增章节范围内的命中数为 0。
- 承诺 "插入位置默认在 `## Completion Notification (QQ)` 之后、`## Support Files (load on demand)` 之前" → 由 **Task 2.1** 选定精确插入点；由 **Task 3.1** 验证段落顺序。
- 承诺 "对全局 AGENTS.md 做一次轻量 bloat audit，但**不**在本任务内删改" → 由 **Task 1.1** 产出 `thoughts/shared/audits/2026-05-23-global-agents-bloat-audit.md` 文档；由 **Task 3.1** 顺带审查该文档（reviewer 同一遍可覆盖两个产物）。
- 承诺 "不配置 CodeGraph / 不安装依赖 / 不跑 init / 不重启" → 全部 task 的 verify 步骤均为 read-only grep / wc / diff，不触及 CodeGraph 工具或服务。
- 承诺 "design only → planner handoff → implementer 写策略 → reviewer 验证" → 三个 batch 的依赖链按此顺序展开。

**未对应任何 task 的行为**：无。

---

## Goal Contract 映射

design.md `## Goal Contract` 段列出的 acceptance items 映射如下：

- **AC1（设计稿落盘）** → 已在 brainstorm 阶段完成，**not-in-scope** for this plan；evidence: 设计稿文件已存在于 worktree (`thoughts/shared/designs/2026-05-23-codegraph-agents-policy-design.md`)。本 plan 在 Task 0 的 verify 步骤复核存在性，但不再产出。
- **AC2（Commitments / Goal Contract / Behavior 三段齐备）** → 同 AC1，已在设计稿中满足；本 plan 不重复，Task 0 verify 步骤可顺带 grep 三个段名各 1 次。
- **AC3（策略章节描述完整 / 列出子部分）** → 设计稿 §Components 已描述子部分；本 plan **Task 2.1** 把这些子部分真正落地为散文文本到 `~/.config/opencode/AGENTS.md`。Evidence: `File diff: ~/.config/opencode/AGENTS.md (added ## CodeGraph Usage Policy section)`；`Reviewer signoff: Batch 3 Task 3.1`。
- **AC4（安全默认明确：default off / opt-in / never block / degrade）** → 由 **Task 2.1** 在策略文本写出；evidence: `File diff: 新增章节含 default off / opt-in / never block / degrade 关键字符串`；`Reviewer signoff: Batch 3 Task 3.1`。
- **AC5（bloat audit 方法可执行）** → 设计稿 §Global AGENTS.md Bloat Audit 已含方法；本 plan **Task 1.1** 把当前快照与后续 audit 步骤沉淀为独立文档 `thoughts/shared/audits/2026-05-23-global-agents-bloat-audit.md`，**不执行**步骤 A–E。Evidence: `File diff: thoughts/shared/audits/2026-05-23-global-agents-bloat-audit.md (new file)`；`Reviewer signoff: Batch 3 Task 3.1`。
- **AC6（范围守门：无 shell/TS/JSON 代码块作为策略主体、无 install/configure/restart 命令）** → 由 **Task 2.1** 自我守门、由 **Task 3.1** reviewer grep 验证；evidence: `Behavior demo: grep 新增章节范围内 fenced code block 命中数 = 0`；`Behavior demo: grep "systemctl|npm install|pnpm install|bun install|codegraph init|codegraph index" 命中数 = 0`。

**未对应任何 task / 未标 deferred / out-of-scope 的 AC**：无。

> **Completion rule (from design):**
> 当 AC1–AC6 全部满足、设计稿路径已返回给调用方、且未触发 Blocker policy 时，本任务标记为 complete。后续策略段真正落地到 `~/.config/opencode/AGENTS.md`、bloat audit 真正执行 / 产出 follow-up issue，**不**计入本任务的 completion；那些是 planner 阶段拆出的独立 task。

> **Blocker policy (from design):**
> 只有以下情况停下来等用户决策：(1) 用户显式否决任一保守默认（章节插入位置 / 默认开关 / 章节名 / 是否开 follow-up issue）；(2) 发现写设计稿动作会触碰到 `~/.config/opencode/AGENTS.md` 本身或 micode 仓库代码（防御性条款）；(3) worktree 中已存在同名设计稿且语义不一致。非阻塞、按保守默认处理：CodeGraph 是否已安装 / 是否拆子文件 / "CodeGraph" 具体指哪个实现。

> **本 plan 对 Completion rule 的扩展**：design 的 Completion rule 把"策略真正落地"标为 out-of-scope，但用户此次明确要求**生成一个能落地的 plan**，因此本 plan 把 AC3 / AC4 / AC5 / AC6 的 evidence 改为"落地后由 reviewer 验证"。AC1 / AC2 仍按 design 视作已完成。

---

## Review Policy

- **Reviewer mandatory:**
  - Task 2.1（写入 `~/.config/opencode/AGENTS.md` 新章节）—— 触碰全局 agent prompt surface，属于 `<mandatory-reviewer-surfaces>` 之一（agent prompts / workflow contract）；且是**外部文件 mutation**，需要双人 / reviewer 第二眼。
  - Task 1.1（bloat audit 文档）—— 触碰 docs surface 的方法论描述，且与 Task 2.1 一并审查可降低 reviewer overhead；仍 mandatory 以确保数字 / 段名引用准确。
- **Reviewer-skip eligible:** 无（本 plan 仅 2 个 mutation task，均 reviewer mandatory；无低风险白名单条件）。
- **Risk observations:**
  - **外部文件边界风险**（design §Data Flow 末尾红色警告）：`~/.config/opencode/AGENTS.md` 不在 worktree 内，`lifecycle_commit` / `lifecycle_finish` **不会**捕获该变更。reviewer 必须显式核对 implementer 已在终态报告中向用户披露这一事实。映射到 Task 2.1 / Task 3.1。
  - **关键字符串遗漏风险**（design AC3 / AC4）：策略文本必须含 default off / opt-in / never block / degrade / secret / Project Memory / Atlas / Mindmodel 等关键字符串；reviewer 必须 grep 验证。映射到 Task 2.1 / Task 3.1。
  - **fenced code block 误植风险**（design AC6）：implementer 若不小心粘贴示例代码会违反范围守门。reviewer grep `^```` 在新增章节范围内命中数必须为 0。映射到 Task 2.1 / Task 3.1。
  - **bloat audit 数字漂移风险**（design §Bloat Audit）：行数 / 段数若与实际不符会误导后续 audit follow-up。Task 1.1 必须现场 `wc -l` 与 `grep -c "^## "` 验证。映射到 Task 1.1 / Task 3.1。

---

## Dependency Graph

```
Batch 1 (parallel): 1.1 [foundation - 独立产出 bloat-audit 文档]
Batch 2 (parallel): 2.1 [核心 - 写入策略章节，依赖 Batch 1 完成以确保 audit 数字先于策略文本固化]
Batch 3 (parallel): 3.1 [reviewer - 一次性审查 Task 1.1 + Task 2.1 产物]
```

> 备注：Task 1.1 与 Task 2.1 在严格的耦合面上 **可以**并行（它们碰不同文件），但本 plan 选择顺序化是因为：(a) Task 2.1 的策略文本会引用 audit 中给出的行数 / 段名快照，让两者保持一致；(b) reviewer 一次性审两份文档减少 context-switch。这是 boundary-first 的保守选择，不为追求并发数量牺牲一致性。

---

## Batch 1: Bloat Audit Snapshot (1 implementer)

Tasks: 1.1

### Task 1.1: 沉淀 Global AGENTS.md Bloat Audit 快照文档
**File:** `/root/CODE/issue-117-add-safe-default-codegraph-usage-policy-to-globa/thoughts/shared/audits/2026-05-23-global-agents-bloat-audit.md`
**Test:** none（纯文档产出，无可执行行为；低风险白名单：docs-only artifact，无 production logic / 无 cross-module contract / 无 error handling 分支）
**Depends:** none
**Domain:** general
**Atlas-impact:** none（bloat audit 文档不修改 atlas vault；如后续 audit follow-up 真正动了全局 AGENTS.md 段落结构，那时再 Maintain atlas 节点）
**Review policy:** mandatory — bloat audit 数字 / 段名引用必须与现场 `wc -l` / `grep -c "^## " /root/.config/opencode/AGENTS.md` 输出一致；reviewer 现场复核数字。
**Coupling surface:** `~/.config/opencode/AGENTS.md` (read-only 快照引用) + `~/.config/opencode/memory/*.md` (read-only 概念引用)。本 task 不修改任何源文件，只产出 worktree 内的新 audit 文档；耦合面仅在"引用准确性"层面，不在"修改"层面。
**Reused wheels:** 复用 design.md §Global AGENTS.md Bloat Audit 段已经梳理的量化指标框架、初步观察清单、后续步骤 A–E；audit 文档把这段从 design 抽离成独立可引用 artifact，让 design 保持纯设计、audit 保持纯观察。
**New wheel justification:** no new wheel —— audit 文档只是把 design 中的 §Bloat Audit 段重排为一个独立可被 follow-up issue 直接引用的 artifact；不引入新流程、新脚本、新指标体系。

**Steps:**

1. 现场采集快照（read-only 命令，不修改 AGENTS.md）：
   - `wc -l /root/.config/opencode/AGENTS.md` → 记录行数。
   - `grep -c "^## " /root/.config/opencode/AGENTS.md` → 记录顶级段数。
   - `grep "^## " /root/.config/opencode/AGENTS.md` → 记录所有段名。
2. 新建 `thoughts/shared/audits/` 目录（若不存在），写入 `2026-05-23-global-agents-bloat-audit.md`，包含以下 sections：
   - **Snapshot**：日期、行数、段数、所有段名列表（从步骤 1 采集，不要凭记忆）。
   - **Observations**：从 design §Bloat Audit 抄录"初步观察"4 条（强度尚可但单调上升 / 候选可外移段 / 镜像重复主题候选 / CodeGraph 当前缺失），按本 audit 文档的语气重写为独立陈述（不要直接 transclude，避免双源）。
   - **Audit steps A–E**：从 design §Bloat Audit 抄录后续可执行步骤 A–E；明确每步是 read-only 还是 mutation；mutation 步骤明确标 "requires user authorization, not in scope of issue #117"。
   - **Not in scope**：明确列出本 audit 文档不做的事（删 / 合并 / 重命名 / 写新 drift guard test / 改动 memory/*.md）。
   - **Follow-up suggestion**：建议（不强制）由用户在 review 本 audit 后决定是否开 follow-up issue；列出 follow-up issue 的 1-sentence title 草稿（如 "Slim down global AGENTS.md by externalizing low-frequency sections to memory/"）。
3. 不修改 `~/.config/opencode/AGENTS.md`、不修改 `~/.config/opencode/memory/*.md`、不修改 design 文件。

**Verify:**
```
wc -l /root/CODE/issue-117-add-safe-default-codegraph-usage-policy-to-globa/thoughts/shared/audits/2026-05-23-global-agents-bloat-audit.md
grep -c "^## " /root/CODE/issue-117-add-safe-default-codegraph-usage-policy-to-globa/thoughts/shared/audits/2026-05-23-global-agents-bloat-audit.md
# audit 文档应含 ≥ 5 个 ## 段；行数应在 60–200 行之间（轻量 audit，不冗长）
grep -E "Snapshot|Observations|Audit steps|Not in scope|Follow-up" /root/CODE/issue-117-add-safe-default-codegraph-usage-policy-to-globa/thoughts/shared/audits/2026-05-23-global-agents-bloat-audit.md
# 应命中所有 5 个 section 标题
diff <(wc -l < /root/.config/opencode/AGENTS.md) <(grep -oP '行数：\*\*\K[0-9]+' /root/CODE/issue-117-add-safe-default-codegraph-usage-policy-to-globa/thoughts/shared/audits/2026-05-23-global-agents-bloat-audit.md)
# audit 中记录的行数必须与现场 wc -l 一致
```

**Commit:** 本 task 产出的 `thoughts/shared/audits/...` 文件**在 worktree 内**，可被 `lifecycle_commit(issue_number=117, scope="docs", summary="add global AGENTS.md bloat audit snapshot")` 捕获。executor 在 Task 2.1 完成后统一调用 lifecycle_commit。

---

## Batch 2: Write Policy Section to Global AGENTS.md (1 implementer)

Tasks: 2.1

### Task 2.1: 把 `## CodeGraph Usage Policy` 章节写入 `~/.config/opencode/AGENTS.md`
**File:** `/root/.config/opencode/AGENTS.md` ⚠️ **外部文件（在 micode 仓库 worktree 之外）**
**Test:** none（纯文档变更，无可执行行为；reviewer mandatory 通过 grep + structural check 覆盖风险；不写自动化 test 是因为该文件被多个 OpenCode session 共享，单元测试无法在不污染共享状态的前提下断言）
**Depends:** 1.1（Task 2.1 的策略文本中 *Relationship to existing layers* 与 *Drift guard hint* 子段若引用 audit 中的段数 / 段名快照，必须等 Task 1.1 固化数字以保持一致）
**Domain:** general
**Atlas-impact:** none —— 全局 `~/.config/opencode/AGENTS.md` 不是 micode 项目 atlas 节点。CodeGraph 策略**未来**若在 micode 项目层 surfacing 出 user-visible behavior（例如某 agent 真的 wire 到 CodeGraph），那时再考虑 Maintain `atlas/20-behavior/` 节点；本 task 范围内不动 atlas vault。
**Review policy:** mandatory — 触碰**全局 agent prompt surface**（被所有 OpenCode session 注入），属于 `<mandatory-reviewer-surfaces>` 中的 "agent prompts" / "workflow contract"；且变更**不在 lifecycle_commit 范围内**，更需要 reviewer 第二眼防止 silent drift。
**Coupling surface:** `~/.config/opencode/AGENTS.md` —— 唯一被修改的文件；该文件是**全局 prompt contract** 的单源，任何修改都会通过 OpenCode 系统 prompt 注入路径影响所有 session。本 task 的 coupling 是"插入新章节但不修改任何既有章节文本"——通过严格的 "Edit by appending one new ## block" 来限定耦合面到新增内容上。
**Reused wheels:** 复用 design.md §Components 已给出的 9 个子部分骨架（Scope sentence / Default state / When to use 决策表 / When NOT to use / Degradation path / Secret-privacy boundary / Relationship to existing layers / Project override note / Drift guard hint）；复用 `## Project Memory (v9)` / `## Subagent Resilience (v9)` 既有体例（散文 + markdown 表）。
**New wheel justification:** no new wheel —— 策略章节套用与既有 v9 段落同构的散文 + 表格写法，不引入新的 prompt 格式约定、不引入新的 drift guard 测试模式、不引入新的工具集成入口。

**Pre-execution boundary check (implementer MUST perform):**

1. 确认 `~/.config/opencode/AGENTS.md` **不**在 `/root/CODE/issue-117-...` worktree 内：`realpath /root/.config/opencode/AGENTS.md` 应输出 `/root/.config/opencode/AGENTS.md`，且 `git -C /root/CODE/issue-117-... ls-files /root/.config/opencode/AGENTS.md` 应为空。
2. 向用户在终态报告中显式披露：本 task 的变更**不会**被 `lifecycle_commit(117)` 捕获；如果用户希望版本控制全局 AGENTS.md，必须独立设置（不在 issue #117 范围）。
3. 在动手前 `cp /root/.config/opencode/AGENTS.md /root/.config/opencode/AGENTS.md.bak.issue-117-$(date +%Y%m%d-%H%M%S)` 留一份本地备份，便于回滚（这是 mutation 的保守默认，不是 destructive 操作）。

**Steps:**

1. 读取当前 `~/.config/opencode/AGENTS.md`，定位精确插入点：
   - 找到 `## Completion Notification (QQ)` 段的结束位置（即下一行 `## Support Files (load on demand)` 之前的最后一空行）。
   - 在该空行之后、`## Support Files (load on demand)` 之前插入新章节。
2. 写入 `## CodeGraph Usage Policy` 章节，包含以下子段（按 design.md §Components 顺序，全部为散文 + markdown 决策表，**禁止 fenced code block 作为策略主体**）：
   - **一句话定位**："CodeGraph 是可选的代码图索引层，不是 OpenCode 主路径。"
   - **Default state**：明确写出 "Default is **off / opt-in**"；"在未显式配置 CodeGraph 之前，agent 默认不调用 CodeGraph 工具，不报 'CodeGraph unavailable'，不向用户暴露未配置事实。"
   - **When to use（决策表）**：用 markdown 表格列出"任务类型 → 推荐路径"，至少包含 5 行（找文件名 / 全文搜字符串 / 跨模块调用关系 / 项目历史决策 / 代码风格约束），每行明确指出"用 X，不要 CodeGraph"或"已配置时 CodeGraph，否则 fallback"。
   - **When NOT to use**：枚举 5 类禁用场景（未配置 / 无索引 / 单文件级问题 / 慢路径会阻塞 primary workflow / 敏感仓库未确认隐私边界）。
   - **Degradation path**：明确 fallback 顺序——"CodeGraph 错误 / 超时 / 返回空 → 先 `mindmodel_lookup` / `atlas_lookup`，再 `grep` / `glob`，最后 spawn `codebase-analyzer` / `pattern-finder` subagent。CodeGraph **never blocks primary workflow**，agent 不得 retry > 1 次，不得 surface 'CodeGraph unavailable' 给用户。"
   - **Secret / privacy boundary**：与全局 `## Operational Preferences → Secret Handling Boundary` 一致——本地调试可见 CodeGraph 索引内容；**禁止** egress 到 GitHub issue / PR / commit message / Project Memory / Atlas / QQ notification / 公共预览 / shared summary。
   - **Relationship to existing layers**：小型 markdown 表，列出 Mindmodel / Atlas / Project Memory / CodeGraph / built-in search / subagent suite 各自回答什么问题；明确 CodeGraph 是"可选加速器"，不是"durable knowledge layer"。
   - **Project override note**：项目本地 `AGENTS.md` 可覆盖此策略（与 `## Priority Rules` 段一致）。
   - **Drift guard hint**："本节单源即此处；不在 micode 或其他项目的 `AGENTS.md` 中镜像本段。若未来引入相关测试 / runtime tooling，drift guard 由那时设计。"
3. 在写入文本中**显式包含**以下关键字符串（reviewer 将 grep 验证）：
   - `default off` / `opt-in` / `never block` / `degrade` / `fallback`
   - `secret` / `Secret`（任一形式）
   - `Mindmodel` / `Atlas` / `Project Memory`（三个名字均需出现）
   - `not durable knowledge` 或 `不是 durable knowledge layer`（明确职责边界）
4. 完成后 `wc -l /root/.config/opencode/AGENTS.md` 检查总行数 = 旧值 + 新章节行数（预期 +60 ~ +120 行；若 > 150 行说明 implementer 写过头，违反 minimal scope）。
5. 不修改任何既有段落文字 / 段名 / 顺序；不删除任何空行；不重排目录。

**Verify:**
```
# 1. 新章节存在且位置正确
grep -n "^## CodeGraph Usage Policy" /root/.config/opencode/AGENTS.md
grep -n "^## Completion Notification (QQ)" /root/.config/opencode/AGENTS.md
grep -n "^## Support Files (load on demand)" /root/.config/opencode/AGENTS.md
# 三个行号应满足: Completion Notification < CodeGraph Usage Policy < Support Files

# 2. 关键字符串齐全
grep -E "default off|opt-in|never block|degrade|fallback" /root/.config/opencode/AGENTS.md | grep -v "^$" | wc -l
# 应 >= 5（每个关键字符串至少 1 次）
grep -E "Mindmodel|Atlas|Project Memory" /root/.config/opencode/AGENTS.md | head -20
# Mindmodel / Atlas / Project Memory 三个名字在新章节附近均应出现
grep -c "Secret\|secret" /root/.config/opencode/AGENTS.md
# 应 > 既有值（新章节贡献至少 1 次 secret 引用）

# 3. 范围守门：策略主体内无 fenced code block
awk '/^## CodeGraph Usage Policy/,/^## Support Files/' /root/.config/opencode/AGENTS.md | grep -c '^```'
# 应 = 0

# 4. 无 install / configure / restart 命令
awk '/^## CodeGraph Usage Policy/,/^## Support Files/' /root/.config/opencode/AGENTS.md | grep -E "systemctl|npm install|pnpm install|bun install|codegraph init|codegraph index|opencode restart"
# 应无任何命中

# 5. 既有段落未被改动（diff 备份）
diff /root/.config/opencode/AGENTS.md.bak.issue-117-* /root/.config/opencode/AGENTS.md | grep "^<" | wc -l
# 应 = 0（旧文件只有添加，没有删除 / 修改）
```

**Commit:** ⚠️ 本 task 修改的 `~/.config/opencode/AGENTS.md` **在 micode 仓库 worktree 之外**，`lifecycle_commit(issue_number=117, ...)` **无法**捕获该变更。executor 在 reviewer 通过后：
- 调用 `lifecycle_commit(issue_number=117, scope="docs", summary="add CodeGraph Usage Policy planning artifacts (audit + plan)")` 仅捕获 worktree 内的 audit 文档 + plan + design（这些在 worktree 内）。
- 在终态报告中**显式向用户披露**：`~/.config/opencode/AGENTS.md` 已被本地修改，备份在 `/root/.config/opencode/AGENTS.md.bak.issue-117-*`；如需版本控制需用户独立处理（例如把 `~/.config/opencode/` 单独纳入 dotfiles 仓库）。

---

## Batch 3: Reviewer Pass (1 reviewer)

Tasks: 3.1

### Task 3.1: Reviewer 一次性审查 Task 1.1 与 Task 2.1 的产物
**File:** （reviewer 任务，无新文件产出；仅产出 reviewer findings 文本）
**Test:** none（reviewer 任务不引入 test 文件；reviewer 自身的检查清单就是 verify）
**Depends:** 1.1, 2.1（必须等两个 mutation task 都完成后审查）
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — 本任务**是** reviewer 任务本身；不可 skip。
**Coupling surface:** `thoughts/shared/audits/2026-05-23-global-agents-bloat-audit.md` (read-only) + `/root/.config/opencode/AGENTS.md` (read-only)。reviewer 只读不写，耦合面是"validation 范围"。
**Reused wheels:** 复用 micode 既有 reviewer agent 的 `<coupling-reuse-review>` 块（验证 Coupling surface / Reused wheels / New wheel justification 三字段一致）、`<behavior-drift-detection>` 块（验证行为承诺映射）、`<goal-consistency-gate>` 块（验证 AC 与 evidence 一致）。
**New wheel justification:** no new wheel —— reviewer 直接按既有 reviewer 协议执行；不引入新审查维度。

**Reviewer checklist（按既有 reviewer prompt 顺序）:**

1. **Goal Contract 一致性**（按 `<goal-consistency-gate>`）：
   - AC3 evidence `File diff: ~/.config/opencode/AGENTS.md (added ## CodeGraph Usage Policy section)` 实际存在？grep 新段名命中 1 次 ✓ / 0 次 ✗。
   - AC4 evidence 关键字符串（default off / opt-in / never block / degrade）齐全？逐个 grep。
   - AC5 evidence `thoughts/shared/audits/2026-05-23-global-agents-bloat-audit.md` 存在且含 5 个 ## section？
   - AC6 evidence：新章节内 fenced code block 命中 0 次 ✓；install / restart 命令 0 次命中 ✓。
2. **行为承诺一致性**（按 `<behavior-drift-detection>`）：
   - design `## Behavior` 段每条承诺都能在新章节文本中找到对应表达？
   - "agent 不主动调用 CodeGraph"、"未配置时不报 unavailable"、"degrade 到既有路径"、"Secret 边界"、"项目本地 AGENTS.md 可覆盖" 五条均需在新章节文本中可读到。
3. **Coupling / reuse 一致性**（按 `<coupling-reuse-review>`）：
   - Task 1.1 与 Task 2.1 的 Coupling surface 实际触碰范围与声明一致？
   - 新章节是否只**追加**（无既有段落文字修改）？`diff` 备份 vs 新文件，删除行数应为 0。
4. **外部文件边界披露**：
   - implementer 是否在终态报告中显式披露"`~/.config/opencode/AGENTS.md` 不在 worktree 内 / 不被 lifecycle_commit 捕获 / 备份位置"？
   - 若未披露 → CHANGES REQUESTED，要求补充披露。
5. **Bloat audit 文档数字准确性**：
   - 现场 `wc -l /root/.config/opencode/AGENTS.md` 与 audit 文档中记录的行数是否一致？（注意：Task 2.1 已修改 AGENTS.md，所以 audit 文档应记录的是 Task 1.1 执行时的快照行数 = 修改**前**的行数；reviewer 用备份文件 `/root/.config/opencode/AGENTS.md.bak.issue-117-*` 来 `wc -l` 验证。）
   - 现场 `grep -c "^## " <备份文件>` 与 audit 文档中记录的段数是否一致？
6. **范围守门**：
   - 实际未触碰：micode 仓库内任何 `src/` 文件 / 任何 `~/.config/opencode/memory/*.md` / 任何 `~/.config/opencode/skills/*` / OpenCode 进程 / CodeGraph 工具本身。

**Verdict 规则:**
- 所有 6 项 ✓ → **APPROVED**。
- 任意 1 项 ✗ → **CHANGES REQUESTED**，明确指出哪一项 + 修复建议。
- 发现 design 漂移（如 implementer 改了 default off 为 on）→ 升级为 **CHANGES REQUESTED** + escalate "Behavior observation: drift-detected"。

**Verify:**
```
# Reviewer 输出 findings 文本（在 executor 上下文中），无独立 verify 命令。
# reviewer 自身的 checklist 6 项即为 verify。
```

**Commit:** 无新文件产出，无独立 commit。reviewer 的 verdict 由 executor 聚合到 batch summary。

---

## 实现记录预期（给 executor 与终态汇报参考）

executor 在三批完成后，终态汇报应包含以下信息（按 commander effect-first 五段结构）：

- **预期表现**：新建任意 OpenCode 会话时，系统 prompt 含 `## CodeGraph Usage Policy` 段；agent 在涉及跨模块导航类任务时默认不调用 CodeGraph、不报 unavailable、失败时自动 fallback 到既有路径。
- **你可以怎么验收**：
  1. `grep -n "^## CodeGraph Usage Policy" /root/.config/opencode/AGENTS.md`：应命中 1 次。
  2. `awk '/^## CodeGraph Usage Policy/,/^## Support Files/' /root/.config/opencode/AGENTS.md | head -80`：应能读到散文策略文本，无代码块。
  3. `ls -la /root/.config/opencode/AGENTS.md.bak.issue-117-*`：应能看到备份文件。
  4. `cat /root/CODE/issue-117-.../thoughts/shared/audits/2026-05-23-global-agents-bloat-audit.md | head -20`：应能读到 bloat audit snapshot。
- **已知限制 / 下一步**：
  - `~/.config/opencode/AGENTS.md` 的变更**不在** issue #117 worktree 内、**不被** `lifecycle_commit` 捕获。如需版本控制需用户独立处理。
  - bloat audit 仅产出**观察文档**，未执行步骤 A–E；如需推进 follow-up，由用户决定是否开新 issue。
  - CodeGraph 工具本身**未**配置、**未**安装；策略段只是为"未来某天 CodeGraph 可用时" agent 的行为定下安全默认。
- **本次知识上下文**：
  - Read：design `2026-05-23-codegraph-agents-policy-design.md`（worktree 内 307 行）。
  - 未读取 Atlas 节点（atlas vault 与本任务无直接关联）。
  - Read Project Memory：`global AGENTS.md external mutation policy CodeGraph` query 命中若干 lifecycle notes（来自 issue 50/53/54/66/67），用于确认外部文件 mutation 与 reviewer mandatory 的历史决策仍然适用。
  - Mindmodel：micode 项目无 `.mindmodel/` 目录；跳过。
  - 下传 context-brief 摘要长度：每个 task 节点 ~30–60 行（含 Coupling surface / Reused wheels / New wheel justification / Atlas-impact / Review policy / 行为承诺 slice / Goal Contract slice）。
  - Atlas status: no-change
  - Project Memory status: read-only
  - Capsule status: none
- **实现记录**：3 个 task / 3 个 batch / 1 个 commit（`lifecycle_commit(117, "docs", "...")` 捕获 worktree 内的 audit + plan + design）+ 1 个外部文件 mutation（`~/.config/opencode/AGENTS.md`，**不被** commit 捕获）+ 1 个本地备份文件。**本次按默认决定的事项**：章节插入位置 = `## Completion Notification (QQ)` 之后；默认开关 = off / opt-in；章节名 = `## CodeGraph Usage Policy`；不自动开 follow-up issue；"CodeGraph" 用泛化术语不绑定具体实现。
