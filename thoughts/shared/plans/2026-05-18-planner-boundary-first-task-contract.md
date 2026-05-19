---
date: 2026-05-18
topic: "Planner boundary-first task contract"
issue: 102
scope: planner
contract: none
---

# Planner Boundary-First Task Contract Implementation Plan

**Goal:** Tighten planner micro-task splitting so semantic / coupling / reuse / contract boundaries outrank file-count parallelism, and propagate three mandatory philosophy fields (`Coupling surface`, `Reused wheels`, `New wheel justification`) through planner → executor context-brief → reviewer awareness → AGENTS.md mirror, with grep-based drift-guard tests for each.

**Architecture:** Workflow-contract-layer change only. Four coupling surfaces, each owned by exactly one prompt file plus one drift-guard test: (1) `src/agents/planner.ts` prompt encodes boundary-first precedence + 3 mandatory task fields + cleans up duplicate `## Review Policy`; (2) `src/agents/executor.ts` extends `<context-brief>` to propagate the 3 fields and parses them from plan tasks; (3) `src/agents/reviewer.ts` adds a `<coupling-reuse-review>` block consuming the 3 fields from the context-brief; (4) `AGENTS.md` mirror corrects the stale "no new task fields" wording and gains a new `## Planner Boundary-First Task Contract` section. No runtime parser, no plan schema, no spawn/concurrency change.

**Design:** `thoughts/shared/designs/2026-05-18-planner-boundary-first-task-contract-design.md`

**Contract:** "none" — single-domain (general) prompt-contract change, no frontend/backend split.

---

## 行为承诺映射

design.md `## Behavior` / `## 承诺清单 / Commitments` 段列出本次的可核对承诺。每一条都对应到一个 task；executor 在 batch 完成时也由 reviewer 验证：

- 承诺「planner 计划必须把边界优先级写在 one-file / max-parallel heuristics 之前」→ Batch 1 Task 1.1 (planner prompt 中 `<boundary-first-precedence>` 落在 `<micro-task-design>` 之前)；由 Batch 2 Task 2.1 drift-guard 验证字符串次序。
- 承诺「planner task node 必须包含三项哲学字段，并要求缺失时视为计划不合格」→ Batch 1 Task 1.1 (`<task-node-format>` 加 3 个 mandatory 字段 + `<never-do>` 加 forbidden 项)；由 Batch 2 Task 2.1 验证。
- 承诺「executor 必须把三项字段作为 context-brief 的 task facts 下传给 implementer/reviewer」→ Batch 1 Task 1.2 (executor `<context-brief>` template 加 3 行 `本次 Task 耦合面 / 复用轮子 / 新轮子理由`)；由 Batch 2 Task 2.2 验证。
- 承诺「reviewer 必须检查 task 是否遵守耦合面、复用轮子、新轮子理由；高风险面不可被 reviewer skip 掩盖」→ Batch 1 Task 1.3 (reviewer `<coupling-reuse-review>` 块 + checklist coupling-reuse 子项) 与 Batch 1 Task 1.2 (executor `<review-policy-execution>` 提醒高风险 mandatory 不变)；由 Batch 2 Task 2.3 验证。
- 承诺「AGENTS.md 镜像与 drift guard 测试必须同步，避免继续宣称'不引入新 task 字段'」→ Batch 1 Task 1.4 (AGENTS.md 在 `## Behavior 段约定 / 不引入` 列表中删除/修正"不引入新 task 字段"行，并新增 `## Planner Boundary-First Task Contract` 节)；由 Batch 2 Task 2.4 验证。
- 承诺「本次不改变 spawn_agent runtime、batch-first fan-out、Promise.allSettled 执行语义、deploy/restart/lifecycle recovery 行为」→ 不需要新 task，因为本次所有 task 都只改 prompt 字符串与 markdown 镜像，且 Batch 2 各 drift-guard 测试都 grep prompt 文本不调动运行时；同时不修改 `src/lifecycle/`、`src/tools/spawn-agent/`、`src/workflow-retry/`，由现有 `tests/lifecycle/workflow-retry-exclusion.test.ts`、`tests/tools/spawn-agent/classify-no-regression.test.ts` 等 regression 测试守护。
- Behavior 承诺「planner 不再把'拆成很多文件让更多 Agent 并发'当作最高优先级；先说明每个 task 的耦合面、复用轮子、新轮子理由，再在这些边界内安排并发 batch」→ 由 Batch 1 Task 1.1 实现，由 Batch 2 Task 2.1 验证 + 本计划自身作为首个范例（每个 task 节点都包含 `Coupling surface` / `Reused wheels` / `New wheel justification`）。
- response-UX / decision-minimal 承诺：本设计无 explicit response-UX 改动；executor 终态汇报由现有 `<effect-first-reporting>` 镜像处理，本次不动。

**未对应任何 task 的行为**：无。所有 Behavior / Commitments 行都已映射。

---

## Review Policy

- **Reviewer mandatory:**
  - Task 1.1 (`src/agents/planner.ts`): agent prompt + planner/executor/reviewer contract surface + concurrency-policy text — mandatory.
  - Task 1.2 (`src/agents/executor.ts`): agent prompt + context-brief schema (planner/executor/reviewer contract) — mandatory.
  - Task 1.3 (`src/agents/reviewer.ts`): agent prompt + review-policy surface — mandatory.
  - Task 1.4 (`AGENTS.md`): user-visible Commitments mirror + drift-guard mirror — mandatory (per design Constraints: AGENTS.md mirror must be synced, not skipped).
  - Tasks 2.1–2.4 (drift-guard tests): tests guarding agent prompt contracts — mandatory (whitelist `test-only drift guard addition with no production logic change` does NOT override the explicit risk observation "drift guard must lock in planner/executor/reviewer contract").
- **Reviewer-skip eligible:** none. Every task in this plan touches an agent prompt contract or its drift-guard test; the entire surface is on the mandatory-reviewer list (`<mandatory-reviewer-surfaces>`: agent prompts; planner/executor/reviewer contracts or context-brief schema; Behavior / Commitments).
- **Risk observations (from design Discovery Swarm — adopted):**
  - entrypoint-boundary: fields must reach implementer/reviewer through context-brief, not only planner prompt → mapped to Task 1.2 + 1.3, verified by 2.2 + 2.3.
  - safety-recovery: reviewer must enforce coupling-surface check on high-risk surfaces; reviewer-skip must not mask field violations → mapped to Task 1.3 (`<coupling-reuse-review>` interacts with `<review-policy-awareness>`), verified by 2.3.
  - minimal-scope-yagni: no runtime parser / no plan schema / no spawn change → enforced by absence of tasks under `src/lifecycle/`, `src/tools/spawn-agent/`, `src/plan/` (none exists), and by existing regression tests.
  - regression-drift-guard: AGENTS.md mirror currently contradicts the new contract → mapped to Task 1.4, verified by 2.4.
  - historical conflict with PM `lifecycle-identity-resolution` decision "No executor/planner/reviewer flow changes" (#98) → reviewer for Tasks 1.2 / 1.3 must confirm this batch is a local-scope prompt-contract change, not a runtime flow change; design's Constraints section explicitly scopes #98's decision as local. If reviewer concludes the change exceeds scope, escalate `Project Memory observation: conflict — lifecycle-identity-resolution`.

---

## Dependency Graph

```
Batch 1 (parallel): 1.1, 1.2, 1.3, 1.4 [foundation prompt + mirror changes - no deps among themselves]
Batch 2 (parallel): 2.1, 2.2, 2.3, 2.4 [drift-guard tests - each depends on its Batch 1 prompt/mirror counterpart]
```

Batch 1 tasks all edit different files (`src/agents/planner.ts`, `src/agents/executor.ts`, `src/agents/reviewer.ts`, `AGENTS.md`) and do not import each other; they share the same coupling surface family (the boundary-first contract) but are independent at the file level and can run in parallel. Batch 2 tasks each grep prompt/mirror strings landed in Batch 1, so each is dependent on exactly one Batch 1 task.

---

## Batch 1: Prompt + Mirror Changes (parallel - 4 implementers)

All tasks in this batch have NO dependencies on each other and run simultaneously.
Tasks: 1.1, 1.2, 1.3, 1.4

### Task 1.1: Planner prompt — boundary-first precedence + 3 mandatory task fields + dedupe `## Review Policy`
**File:** `src/agents/planner.ts`
**Test:** none (prompt-only wording change; drift guard test lives in Task 2.1 and is the canonical risk-locking artifact for this surface)
**Depends:** none
**Domain:** general
**Atlas-impact:** new-node (introduces a `atlas/40-decisions/planner-boundary-first-task-contract.md` style decision; the actual atlas write is done by executor at batch completion per `<behavior-checkpoint-maintenance>`, not by this task)
**Review policy:** mandatory — agent prompt contract change on planner; planner is on `<mandatory-reviewer-surfaces>` list (agent prompts / planner-executor-reviewer contract / Behavior / Commitments).
**Coupling surface:** planner prompt only — specifically the `<micro-task-design>`, `<task-node-format>`, `<skeleton-template>`, `<principles>`, `<never-do>` blocks of `src/agents/planner.ts`. Does NOT touch executor, reviewer, runtime, spawn_agent, plan parser, lifecycle.
**Reused wheels:**
  - existing `<task-node-format>` block (extend it; do not replace the `File / Test / Depends / Domain / Atlas-impact / Review policy` fields).
  - existing `<never-do>` `<forbidden>` list style (append three new `<forbidden>` entries).
  - existing `mindmodel_lookup` reference and `.mindmodel/architecture/coupling-reuse.md` deep-link as the single source of design philosophy — do NOT inline the philosophy text in this prompt.
  - existing skeleton-then-fill `<write-protocol>` (untouched).
**New wheel justification:** Introduces one new XML-style block `<boundary-first-precedence>` inside `<micro-task-design>` — necessary because no existing block expresses the "semantic / coupling / reuse / contract boundaries outrank one-file and maximum-parallelism heuristics" rule, and reusing `<micro-task-design>` text alone would silently leave the conflicting "Target: 5-15 micro-tasks per batch for maximum parallelism" guidance authoritative. The new block sits in front of `<granularity>` to establish precedence.

```typescript
// COMPLETE implementation — edits applied to src/agents/planner.ts.
// Apply via the Edit tool, not a full Write. Five Edit calls in this exact order:

// EDIT 1 — Insert <boundary-first-precedence> block at the top of <micro-task-design>.
// Locate:
//   <micro-task-design>
//   CRITICAL: Each micro-task = ONE file creation/modification + its test.
//
//   <granularity>
// Replace with:
//   <micro-task-design>
//   CRITICAL: Each micro-task = ONE file creation/modification + its test, BUT boundary-first precedence applies.
//
//   <boundary-first-precedence priority="critical" description="Semantic / coupling / reuse / contract boundaries outrank one-file and maximum-parallelism heuristics">
//   <rule>When splitting tasks, FIRST identify each task's semantic boundary, coupling surface, reused wheels, and contract boundary. THEN split for one-file granularity and maximum parallelism within those boundaries.</rule>
//   <rule>The single source of truth for low-coupling / modular wheel-assembly / high-reuse / wheels-first philosophy is `.mindmodel/architecture/coupling-reuse.md`. Read it via `mindmodel_lookup` BEFORE finalizing batches; do NOT inline the philosophy here.</rule>
//   <rule>Boundary-first outranks file-count parallelism: if two files share one coupling surface (one prompt contract, one schema, one workflow contract, one shared type, one cache layer), they MUST stay together (same task when possible, or strictly ordered batches when not). Do NOT split them into the same batch just to add parallel implementers — that breaks the coupling boundary.</rule>
//   <rule>Conservative default for boundary uncertainty: when unsure whether two tasks share a coupling surface, mark them as the same coupling surface and place them in stricter (later) batches with reviewer mandatory. Do NOT optimize for parallelism by guessing they are independent.</rule>
//   <rule>One primary file per task remains the contract (`<granularity>` below). Boundary-first does NOT permit multi-file tasks; it constrains WHICH files go in WHICH batch.</rule>
//   </boundary-first-precedence>
//
//   <granularity>

// EDIT 2 — Extend <task-node-format> with three mandatory philosophy fields.
// Locate the existing task-node-format block (currently ending with **Commit:** line).
// Replace the field-list portion (between "### Task N.M:" line and the first code fence) with:
//   ### Task N.M: [Config/Type/Schema/Module/Component Name]
//   **File:** `exact/path/to/file.ts`
//   **Test:** `tests/exact/path/to/file.test.ts` (or "none" for low-risk tasks: prompt-only, pure config, glue code, agent strings — see semantic-risk rule)
//   **Depends:** none | 1.1, 1.2 (imports types from these)
//   **Domain:** frontend-ui | frontend-code | backend | general
//   **Atlas-impact:** none | layer-update | new-node (optional; defaults to none if omitted)
//   **Review policy:** mandatory | skip-eligible — [mandatory reason OR whitelist condition]
//   **Coupling surface:** [exact module / file / contract / schema / cache layer this task touches; "isolated" only when the file truly has no upstream/downstream caller. Boundary-first MANDATORY field — missing this field makes the plan unfit for executor handoff.]
//   **Reused wheels:** [existing modules / helpers / patterns this task reuses, with paths or names; "none" only when the task is a leaf primitive with no reusable upstream. Boundary-first MANDATORY field.]
//   **New wheel justification:** [if the task introduces a new abstraction / module / helper, justify why no existing wheel fits; if the task reuses everything, write "no new wheel". Boundary-first MANDATORY field. "none" is NOT permitted as a value when a new wheel is actually being introduced — it must be an explicit justification or "no new wheel".]

// EDIT 3 — Remove the duplicate `## Review Policy` block in the skeleton-template.
// The skeleton currently contains the section twice (lines ~496 and ~504 of planner.ts).
// Remove the second occurrence (lines 502-509 by the existing file's count) so only one
// `## Review Policy` section remains immediately after `## 行为承诺映射` and before `## Dependency Graph`.
// Verify by grep: after the edit, `## Review Policy` appears exactly ONCE in planner.ts.

// EDIT 4 — Append three principles to <principles>.
// Insert these three <principle> lines as the LAST three entries before </principles>:
//   <principle name="boundary-first">Semantic / coupling / reuse / contract boundaries outrank one-file and maximum-parallelism heuristics; see <boundary-first-precedence></principle>
//   <principle name="mandatory-philosophy-fields">Every Task node MUST carry Coupling surface, Reused wheels, and New wheel justification; missing any of the three makes the plan unfit for executor handoff</principle>
//   <principle name="wheels-first-source-of-truth">.mindmodel/architecture/coupling-reuse.md is the single source of design philosophy; planner reads it via mindmodel_lookup and does NOT inline the philosophy in the plan</principle>

// EDIT 5 — Append three forbiddens to <never-do>.
// Insert these three <forbidden> lines as the LAST three entries before </never-do>:
//   <forbidden>Never emit a Task node that lacks Coupling surface, Reused wheels, or New wheel justification — the plan is then unfit and executor MUST escalate</forbidden>
//   <forbidden>Never write "none" for New wheel justification when the task actually introduces a new abstraction / module / helper — write an explicit justification, or rework the task to reuse an existing wheel</forbidden>
//   <forbidden>Never group tasks into the same batch purely to maximize implementer parallelism when they share one coupling surface; boundary-first outranks parallelism per <boundary-first-precedence></forbidden>
```

**Verify:**
1. `rg -n '<boundary-first-precedence' src/agents/planner.ts` → exactly 1 hit, line before `<granularity>`.
2. `rg -n 'Coupling surface' src/agents/planner.ts` → at least 2 hits (task-node-format + never-do + principles).
3. `rg -n '## Review Policy' src/agents/planner.ts` → exactly 1 hit.
4. `bun test tests/agents/planner.test.ts` → all existing planner tests pass (this task does not break them).
5. `bun test tests/agents/planner-atlas-protocol.test.ts` → still passes (Atlas-impact field unchanged).

**Commit:** `feat(planner): boundary-first task splitting + 3 mandatory philosophy fields`

### Task 1.2: Executor context-brief — propagate 3 philosophy fields to implementer/reviewer
**File:** `src/agents/executor.ts`
**Test:** none (prompt-only context-brief template wording; drift guard lives in Task 2.2)
**Depends:** none (this task does NOT import the planner's prompt; the coupling between them is a plan-text contract checked by Batch 2 drift-guard tests, not a TypeScript import)
**Domain:** general
**Atlas-impact:** layer-update (refines `atlas/10-impl/executor-context-brief.md` if it exists; executor maintains atlas/20-behavior at batch completion per `<behavior-checkpoint-maintenance>`)
**Review policy:** mandatory — agent prompt + context-brief schema (planner/executor/reviewer contract).
**Coupling surface:** executor prompt only — specifically the `<context-brief>` block (`<mandatory-spawn-block>` template, `<construction-flow>`, `<size-limit>`), the `<workflow><phase name="parse-plan">` block (for parsing the new task fields), and the `<rules>` list. Does NOT touch planner, reviewer, runtime, spawn_agent, lifecycle.
**Reused wheels:**
  - existing `<context-brief>` schema (extend the `<confirmed>` template with 3 new lines; do NOT replace the schema).
  - existing `<construction-flow>` numbered steps (extend step 1 to also extract the 3 fields from each task in the plan).
  - existing `<review-policy-execution>` block (unchanged; high-risk mandatory rules already cover coupling-reuse risk surfaces).
  - existing `<behavior-checkpoint-maintenance>` block (unchanged; atlas/behavior maintenance still triggers at batch end).
**New wheel justification:** No new block; only field additions inside the existing `<confirmed>` template. The 3 new context-brief lines are the minimal wheel needed to surface planner's mandatory philosophy fields to implementer/reviewer without rewriting the context-brief schema. No new tool, no new parser, no new module.

```typescript
// COMPLETE implementation — edits applied to src/agents/executor.ts.
// Two Edit calls in this exact order:

// EDIT 1 — Extend the <context-brief><confirmed> template with 3 philosophy lines.
// Locate the existing template inside <mandatory-spawn-block> (around line 223-243).
// In the <confirmed> list, immediately AFTER the line
//   - Review policy: <default full reviewer; missing review policy 或 uncertain defaults to reviewer 时必须 reviewer；只有 executor verifies low-risk whitelist 时才可写 "review skipped: low-risk whitelist">
// INSERT (preserving indentation):
//       - 本次 Task 耦合面 (Coupling surface): <一句话引用 plan task 节点的 Coupling surface 字段；该字段在 plan 中是 mandatory；若 plan 缺失，executor MUST escalate "Plan unfit: missing Coupling surface" 而不是凭猜测填写>
//       - 本次 Task 复用轮子 (Reused wheels): <一句话引用 plan task 节点的 Reused wheels 字段；mandatory；缺失同上 escalate>
//       - 本次 Task 新轮子理由 (New wheel justification): <一句话引用 plan task 节点的 New wheel justification 字段；mandatory；缺失同上 escalate；implementer 必须在新增抽象时遵循该理由，不得自行扩大耦合面>

// EDIT 2 — Extend <construction-flow> step 1 to parse the 3 fields from each task.
// Locate the existing step 1 (line ~254):
//   1. executor 在 parse-plan 阶段收集 plan 头的 Contract 路径 + 各 task 的 Atlas-impact 标签 + Review policy / low-risk whitelist 标签。同时从 plan.md `## 行为承诺映射` 段提取每个 task 对应的行为承诺一句话摘要。
// Replace with:
//   1. executor 在 parse-plan 阶段收集 plan 头的 Contract 路径 + 各 task 的 Atlas-impact 标签 + Review policy / low-risk whitelist 标签 + 三项 mandatory 哲学字段 (Coupling surface / Reused wheels / New wheel justification)。同时从 plan.md `## 行为承诺映射` 段提取每个 task 对应的行为承诺一句话摘要。**Plan-unfit check**: 若任何 task 缺失三项哲学字段中的任意一项, executor 立刻 BLOCK 该 task 并在终态报告中聚合 "Plan unfit: missing <field> on Task N.M"；不要凭猜测填写，不要把缺失视为低风险 skip-eligible。

// EDIT 3 — Append one rule to <rules> (line ~445).
// Insert AFTER the line
//   <rule>Apply <review-policy-execution> before the review phase; ...</rule>
// the new rule:
//   <rule>Every spawn_agent call to implementer-*/reviewer MUST include the 3 philosophy fields (Coupling surface / Reused wheels / New wheel justification) inside the <context-brief><confirmed> block. If the plan task is missing any of these fields, escalate "Plan unfit" instead of spawning. See <context-brief> and <construction-flow> step 1.</rule>
```

**Verify:**
1. `rg -n '本次 Task 耦合面' src/agents/executor.ts` → exactly 1 hit, inside the `<context-brief>` template.
2. `rg -n 'Plan unfit' src/agents/executor.ts` → at least 2 hits (construction-flow + rules).
3. `rg -n 'New wheel justification' src/agents/executor.ts` → at least 2 hits.
4. `bun test tests/agents/executor.test.ts tests/agents/executor-review-policy.test.ts tests/agents/executor-dispatch.test.ts` → all still pass.
5. `bun test tests/agents/behavior-layer.test.ts` → the executor behavior-checkpoint test still passes.

**Commit:** `feat(executor): propagate planner philosophy fields through context-brief`

### Task 1.3: Reviewer prompt — coupling-reuse review section + mandatory-surface escalation
**File:** `src/agents/reviewer.ts`
**Test:** none (prompt-only checklist + review block; drift guard lives in Task 2.3)
**Depends:** none (independent file; coupling to executor's context-brief is a textual contract verified by Batch 2)
**Domain:** general
**Atlas-impact:** none (reviewer behavior is not a long-term Atlas node by itself; the long-term contract sits in planner / executor)
**Review policy:** mandatory — agent prompt + review-policy surface (reviewer is itself one of the planner/executor/reviewer contract triad).
**Coupling surface:** reviewer prompt only — specifically a new `<coupling-reuse-review>` block, plus an additional `<section name="coupling-reuse-consistency">` in the existing `<checklist>`, plus one rule in `<review-policy-awareness>` reaffirming high-risk reviewer mandatory. Does NOT touch planner, executor, runtime, spawn_agent, lifecycle.
**Reused wheels:**
  - existing `<checklist>` `<section>` pattern (add one more `<section>` following the same shape as `<section name="knowledge-consistency">` and `<section name="behavior-consistency">`).
  - existing `<review-policy-awareness>` block (extend with one rule referencing coupling-reuse mandatory check; do NOT replace).
  - existing `<context-brief-consumption>` block (no edit needed; reviewer already reads `<confirmed>` first — the new fields appear there automatically via Task 1.2).
  - existing `<final-marker-rule>` (untouched; verdict line stays last).
  - existing `<observation-format>` (untouched; new observations follow the same format).
**New wheel justification:** Introduces one new XML-style block `<coupling-reuse-review>` parallel to existing `<behavior-drift-detection>` and `<conflict-resolver-review-policy>`. Necessary because no existing block expresses the rule "verify implementation did not cross the declared Coupling surface, reused the declared Reused wheels, and respected the declared New wheel justification" — those are properties of the diff vs the plan's mandatory fields, not of behavior drift or conflict resolution. Sits parallel to `<behavior-drift-detection>` for symmetry; reuses the same escalate-and-verdict pattern.

```typescript
// COMPLETE implementation — edits applied to src/agents/reviewer.ts.
// Three Edit calls in this exact order:

// EDIT 1 — Insert a new <section name="coupling-reuse-consistency"> inside <checklist>.
// Locate the existing <section name="behavior-consistency"> block (line ~130-134).
// IMMEDIATELY AFTER its closing </section>, insert:
//   <section name="coupling-reuse-consistency">
//   <check>Implementation 没有越过 plan task 节点声明的 `Coupling surface`（diff 是否触碰了未声明的模块 / 文件 / 接口）?</check>
//   <check>Implementation 复用了 plan task 节点声明的 `Reused wheels`（diff 是否引入了与已声明 wheel 重复的本地实现而绕过复用）?</check>
//   <check>若 task 标 `New wheel justification` 不为 "no new wheel"，diff 是否实际按理由引入了新抽象，并且新抽象的耦合面没有超出理由所述范围?</check>
//   </section>

// EDIT 2 — Insert a new <coupling-reuse-review> block after <behavior-drift-detection>.
// Locate the closing </behavior-drift-detection> tag (line ~186).
// IMMEDIATELY AFTER it (before <conflict-resolver-review-policy>), insert:
//   <coupling-reuse-review priority="high" description="Boundary-first contract: verify task did not cross Coupling surface, reused declared Reused wheels, and respected New wheel justification">
//   <rule>The <context-brief><confirmed> block下传了三项 plan task 哲学字段：Coupling surface / Reused wheels / New wheel justification。Reviewer MUST 把 diff 对照这三项字段评估，而不是凭个人偏好或一般"低耦合"原则评估。</rule>
//   <rule>耦合面越界 (Coupling surface violation): 若 diff 触碰了未在 Coupling surface 中声明的模块 / 文件 / 接口 (e.g., 同时改了 planner prompt 和 executor prompt 而 plan 只声明了 planner) → 在 `**Findings**` 段加 "Coupling observation: surface-crossed — <实际触碰的文件/模块> — <plan 声明的 Coupling surface>" 单行，并升级 verdict 为 CHANGES REQUESTED。例外: 若实际越界仅为"必要的 import 调整 / 类型对齐 / 显然的 call site 修复"且 implementer 在报告中给出 compact rationale，可保留 APPROVED 并降级为 ⚠️ 备注。</rule>
//   <rule>未复用已声明 wheel (Reused wheels violation): 若 plan 声明 Reused wheels 包含某个 helper / module / pattern，而 diff 反而引入了重复的本地实现绕过它 → 加 "Coupling observation: wheel-bypassed — <重复实现的位置> — <应复用的 wheel>" 单行，并升级 CHANGES REQUESTED。例外: implementer 报告中给出复用失败的 compact rationale (e.g., 类型不兼容 / 接口不匹配) 且改用 New wheel justification 升级 → 视为 escalate 而非违规。</rule>
//   <rule>新轮子理由缺失或不符 (New wheel justification violation): 若 diff 实际引入了新抽象但 plan 中 New wheel justification 为 "no new wheel" 或空 → 加 "Coupling observation: undeclared-wheel — <新抽象的位置> — <plan 字段值>" 单行，并升级 CHANGES REQUESTED。若 plan 给出了理由但新抽象耦合面明显超出理由所述 → 加 "Coupling observation: wheel-scope-exceeded — <耦合面> — <理由所述范围>" 单行，升级 CHANGES REQUESTED。</rule>
//   <rule>三项字段缺失 (Plan unfit): 若 <context-brief> 中三项字段任意一项为空 / "missing" / 占位符 → 在 `**Findings**` 段加 "Coupling observation: plan-unfit — <缺失字段>" 单行，升级 CHANGES REQUESTED；不要凭个人判断"补全"哲学字段。</rule>
//   <rule>高风险面 reviewer mandatory 不可被 skip 掩盖: `src/agents/**` prompt、planner/executor/reviewer contract、concurrency/retry/cache、error handling、lifecycle/runtime/recovery、security/auth/secrets 等 surface 在 <mandatory-reviewer-surfaces> 内出现时，coupling-reuse-review 仍然 mandatory，不允许仅因 task 标 `Review policy: skip-eligible` 而跳过本块。reviewer 此时必须完整执行三项字段检查并给出 verdict。</rule>
//   <rule>verdict 行仍单独最后一行 (APPROVED / CHANGES REQUESTED)，不破坏 <final-marker-rule>。</rule>
//   </coupling-reuse-review>

// EDIT 3 — Add one observation example to <output-format> <template> Findings list.
// Locate the existing Findings list inside <output-format><template> (line ~235-240).
// AFTER the "- 行为一致性: ..." line and its `（发现明显漂移时升级为）` continuation, insert (preserving indentation):
//   - 耦合-复用一致性: ✓ Implementation 未越过声明的 Coupling surface，复用了 Reused wheels，与 New wheel justification 一致
//     （发现违规时升级为）
//     ⚠️ <one of: surface-crossed / wheel-bypassed / undeclared-wheel / wheel-scope-exceeded / plan-unfit> — <具体位置> — <plan 字段值>
```

**Verify:**
1. `rg -n '<coupling-reuse-review' src/agents/reviewer.ts` → exactly 1 hit.
2. `rg -n 'Coupling observation:' src/agents/reviewer.ts` → at least 4 hits (surface-crossed, wheel-bypassed, undeclared-wheel, wheel-scope-exceeded, plan-unfit).
3. `rg -n 'coupling-reuse-consistency' src/agents/reviewer.ts` → exactly 1 hit (inside `<checklist>`).
4. `rg -nc 'verdict MUST appear as the LAST line' src/agents/reviewer.ts` → exactly 1 (per existing `behavior-layer.test.ts` invariant).
5. `bun test tests/agents/reviewer-prompt.test.ts tests/agents/reviewer-review-policy.test.ts tests/agents/reviewer-atlas-protocol.test.ts tests/agents/reviewer-conflict-scope.test.ts tests/agents/behavior-layer.test.ts` → all pass.

**Commit:** `feat(reviewer): coupling-reuse review block for boundary-first task contract`

### Task 1.4: AGENTS.md mirror — correct stale wording + add Planner Boundary-First Task Contract section
**File:** `AGENTS.md`
**Test:** none (markdown mirror; drift guard lives in Task 2.4)
**Depends:** none
**Domain:** general
**Atlas-impact:** none (AGENTS.md is itself the mirror; Atlas decisions are written separately by executor at batch completion if applicable)
**Review policy:** mandatory — user-visible Commitments mirror and drift-guard surface; design Constraints explicitly says "AGENTS.md 镜像与 drift guard 测试必须同步".
**Coupling surface:** `AGENTS.md` only — specifically the `## Behavior 段约定 → ### 不引入` bullet list (one edit, removes the stale "不引入新 task 字段" claim) and adds a new top-level section `## Planner Boundary-First Task Contract` before `## Atlas Shared Mental Model`. Does NOT touch prompt files, runtime, tests, or `.mindmodel/`.
**Reused wheels:**
  - existing AGENTS.md section style: heading + intro prose + Drift guard subsection at end (matches existing `## Behavior 段约定`, `## Sub-decision Identification 约定`, etc.).
  - existing single-source-of-truth pattern: link to `.mindmodel/architecture/coupling-reuse.md`, link to `src/agents/planner.ts` / `src/agents/executor.ts` / `src/agents/reviewer.ts` as prompt单源, name the drift-guard test path.
  - existing "本节是 markdown 镜像" closing convention.
**New wheel justification:** Adds one new top-level `## Planner Boundary-First Task Contract` section because no existing AGENTS.md section captures the planner task contract (boundary-first + 3 mandatory philosophy fields). Reusing `## Behavior 段约定` would mix two unrelated drift-guard concerns; reusing `## Effect-First User-Facing Reports` would conflate user-facing report shape with planner internal contract. The new section is the minimal wheel and follows the existing section template exactly.

```markdown
<!-- COMPLETE implementation — edits applied to AGENTS.md. Two Edit calls. -->

<!-- EDIT 1 — Correct the stale "不引入新 task 字段" line. -->
<!-- Locate the existing line in ## Behavior 段约定 → ### 不引入 (line ~121): -->
<!--   - 不引入新 task 字段（plan task 仍是 File / Test / Depends / Domain / Atlas-impact）。 -->
<!-- Replace with: -->
<!--   - Behavior 层本身不引入新 task 字段；planner task 节点字段在 ## Planner Boundary-First Task Contract 段单独管理。 -->

<!-- EDIT 2 — Insert a new section `## Planner Boundary-First Task Contract`
     IMMEDIATELY BEFORE `## Atlas Shared Mental Model` (around line ~190). -->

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

`src/agents/planner.ts`、`src/agents/executor.ts`、`src/agents/reviewer.ts` 三处各自为单源，互相不引入 byte-identical 镜像；`tests/agents/planner-boundary-first.test.ts`、`tests/agents/executor-boundary-context-brief.test.ts`、`tests/agents/reviewer-coupling-reuse.test.ts`、`tests/agents/agents-md-planner-boundary-first.test.ts` 用 grep-based 关键字符串守护本契约关键字符串落地。本节是 markdown 镜像，命名和段落顺序需保持一致。
```

**Verify:**
1. `rg -n 'Behavior 层本身不引入新 task 字段' AGENTS.md` → exactly 1 hit.
2. `rg -n '不引入新 task 字段（plan task 仍是' AGENTS.md` → 0 hits (the stale line is gone).
3. `rg -n '^## Planner Boundary-First Task Contract' AGENTS.md` → exactly 1 hit.
4. `rg -n 'Coupling surface' AGENTS.md` → exactly 1 hit (in the new section).
5. `rg -n 'New wheel justification' AGENTS.md` → exactly 1 hit (in the new section).
6. Manual check: section sits before `## Atlas Shared Mental Model`.

**Commit:** `docs(agents): mirror Planner Boundary-First Task Contract`

---

## Batch 2: Drift-Guard Tests (parallel - 4 implementers)

All tasks in this batch depend on Batch 1 prompt/mirror strings being landed.
Tasks: 2.1, 2.2, 2.3, 2.4

### Task 2.1: Drift-guard test for planner boundary-first contract
**File:** `tests/agents/planner-boundary-first.test.ts`
**Test:** `tests/agents/planner-boundary-first.test.ts` (the file IS the test; grep-based drift guard locking in Task 1.1's prompt strings)
**Depends:** 1.1 (asserts strings landed by Task 1.1 in `src/agents/planner.ts`)
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — drift-guard tests on planner prompt contract are explicit `<mandatory-reviewer-surfaces>` items ("any Lens Swarm / critic / reviewer / implementer risk observation"); design's regression-drift-guard observation is the risk being mitigated.
**Coupling surface:** `tests/agents/planner-boundary-first.test.ts` only — new test file, no edits to other tests. Imports `plannerAgent` from `@/agents/planner` only; does NOT import executor, reviewer, runtime, lifecycle.
**Reused wheels:**
  - existing test scaffolding pattern from `tests/agents/planner-atlas-protocol.test.ts` (same `import { plannerAgent } from "@/agents/planner"; describe(...); expect(plannerAgent.prompt).toContain(...)`).
  - existing test runner (`bun:test`), no new framework.
  - `tests/agents/behavior-layer.test.ts` ordering-check pattern (`indexOf(A) > indexOf(B)`) for the boundary-first precedence ordering assertion.
**New wheel justification:** New test file because no existing planner test covers the boundary-first contract strings; closest test (`planner-atlas-protocol.test.ts`) only locks Atlas-impact. A new dedicated test follows the existing one-test-per-prompt-concern convention used by `planner-domain.test.ts`, `planner-review-policy.test.ts`, `planner-response-ux.test.ts`, etc.

```typescript
// COMPLETE test code - copy-paste ready
import { describe, expect, it } from "bun:test";

import { plannerAgent } from "@/agents/planner";

const prompt = plannerAgent.prompt ?? "";

describe("planner boundary-first task contract", () => {
  describe("<boundary-first-precedence> block", () => {
    it("declares the block with priority and description", () => {
      expect(prompt).toContain('<boundary-first-precedence priority="critical"');
      expect(prompt).toContain("Semantic / coupling / reuse / contract boundaries outrank one-file and maximum-parallelism heuristics");
    });

    it("sits inside <micro-task-design> before <granularity>", () => {
      const microIdx = prompt.indexOf("<micro-task-design>");
      const precedenceIdx = prompt.indexOf("<boundary-first-precedence");
      const granularityIdx = prompt.indexOf("<granularity>");
      expect(microIdx).toBeGreaterThan(0);
      expect(precedenceIdx).toBeGreaterThan(microIdx);
      expect(granularityIdx).toBeGreaterThan(precedenceIdx);
    });

    it("references .mindmodel/architecture/coupling-reuse.md as the single source", () => {
      expect(prompt).toContain(".mindmodel/architecture/coupling-reuse.md");
    });

    it("forbids splitting a coupling surface across batches for parallelism", () => {
      expect(prompt).toContain("Boundary-first outranks file-count parallelism");
    });

    it("documents the conservative default for boundary uncertainty", () => {
      expect(prompt).toContain("Conservative default for boundary uncertainty");
    });
  });

  describe("<task-node-format> mandatory philosophy fields", () => {
    it("contains Coupling surface as a mandatory field with explicit unfit-on-missing wording", () => {
      expect(prompt).toContain("**Coupling surface:**");
      expect(prompt).toMatch(/Coupling surface[\s\S]{0,400}MANDATORY field/u);
    });

    it("contains Reused wheels as a mandatory field", () => {
      expect(prompt).toContain("**Reused wheels:**");
      expect(prompt).toMatch(/Reused wheels[\s\S]{0,400}MANDATORY field/u);
    });

    it("contains New wheel justification as a mandatory field and forbids 'none' as a value when introducing a new wheel", () => {
      expect(prompt).toContain("**New wheel justification:**");
      expect(prompt).toMatch(/New wheel justification[\s\S]{0,400}MANDATORY field/u);
      expect(prompt).toContain('"none" is NOT permitted as a value when a new wheel is actually being introduced');
    });

    it("places the three philosophy fields AFTER the existing core fields (File / Test / Depends / Domain / Atlas-impact / Review policy)", () => {
      const reviewPolicyIdx = prompt.indexOf("**Review policy:** mandatory | skip-eligible");
      const couplingIdx = prompt.indexOf("**Coupling surface:**");
      const reusedIdx = prompt.indexOf("**Reused wheels:**");
      const newWheelIdx = prompt.indexOf("**New wheel justification:**");
      expect(reviewPolicyIdx).toBeGreaterThan(0);
      expect(couplingIdx).toBeGreaterThan(reviewPolicyIdx);
      expect(reusedIdx).toBeGreaterThan(couplingIdx);
      expect(newWheelIdx).toBeGreaterThan(reusedIdx);
    });
  });

  describe("<principles> additions", () => {
    it("declares the boundary-first principle", () => {
      expect(prompt).toContain('<principle name="boundary-first">');
    });

    it("declares the mandatory-philosophy-fields principle", () => {
      expect(prompt).toContain('<principle name="mandatory-philosophy-fields">');
    });

    it("declares the wheels-first-source-of-truth principle pointing at .mindmodel", () => {
      expect(prompt).toContain('<principle name="wheels-first-source-of-truth">');
      expect(prompt).toMatch(/wheels-first-source-of-truth[\s\S]{0,300}\.mindmodel\/architecture\/coupling-reuse\.md/u);
    });
  });

  describe("<never-do> additions", () => {
    it("forbids emitting a Task node missing any of the three philosophy fields", () => {
      expect(prompt).toMatch(/Never emit a Task node that lacks Coupling surface, Reused wheels, or New wheel justification/u);
    });

    it("forbids writing 'none' for New wheel justification when introducing a new abstraction", () => {
      expect(prompt).toMatch(/Never write "none" for New wheel justification/u);
    });

    it("forbids grouping coupled tasks into one batch purely for parallelism", () => {
      expect(prompt).toMatch(/Never group tasks into the same batch purely to maximize implementer parallelism/u);
    });
  });

  describe("skeleton-template hygiene", () => {
    it("contains the `## Review Policy` heading exactly once (duplicate removed)", () => {
      const matches = prompt.match(/^## Review Policy$/gmu) ?? [];
      expect(matches.length).toBe(1);
    });
  });
});
```

**Verify:** `bun test tests/agents/planner-boundary-first.test.ts` — all assertions pass after Task 1.1 lands.
**Commit:** `test(planner): drift-guard for boundary-first task contract`

### Task 2.2: Drift-guard test for executor context-brief propagation
**File:** `tests/agents/executor-boundary-context-brief.test.ts`
**Test:** `tests/agents/executor-boundary-context-brief.test.ts` (the file IS the test)
**Depends:** 1.2
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — drift-guard test on executor prompt contract (planner/executor/reviewer contract surface).
**Coupling surface:** `tests/agents/executor-boundary-context-brief.test.ts` only. Imports `executorAgent` from `@/agents/executor` only; does NOT import planner, reviewer, runtime.
**Reused wheels:**
  - existing pattern from `tests/agents/executor-review-policy.test.ts` and `tests/agents/executor-atlas-protocol.test.ts` (import `executorAgent`, grep `executorAgent.prompt`).
  - `behavior-layer.test.ts` checkpoint-block grep style.
  - `bun:test` runner.
**New wheel justification:** New test file; closest existing tests (`executor.test.ts`, `executor-review-policy.test.ts`, `executor-dispatch.test.ts`) cover unrelated surfaces. A dedicated test follows the same one-concern-per-test-file convention used by sibling executor tests.

```typescript
// COMPLETE test code - copy-paste ready
import { describe, expect, it } from "bun:test";

import { executorAgent } from "@/agents/executor";

const prompt = executorAgent.prompt ?? "";

describe("executor boundary-first context-brief propagation", () => {
  describe("<context-brief><confirmed> template carries the 3 philosophy fields", () => {
    it("carries the Coupling surface line", () => {
      expect(prompt).toContain("本次 Task 耦合面 (Coupling surface):");
    });

    it("carries the Reused wheels line", () => {
      expect(prompt).toContain("本次 Task 复用轮子 (Reused wheels):");
    });

    it("carries the New wheel justification line", () => {
      expect(prompt).toContain("本次 Task 新轮子理由 (New wheel justification):");
    });

    it("instructs executor to escalate Plan unfit on missing fields, not to guess-fill", () => {
      expect(prompt).toContain("Plan unfit: missing Coupling surface");
      expect(prompt).toMatch(/escalate.{0,80}Plan unfit/u);
    });

    it("places the 3 fields inside the <context-brief> block (after Review policy, before </confirmed>)", () => {
      const contextBriefIdx = prompt.indexOf("<context-brief>");
      const couplingIdx = prompt.indexOf("本次 Task 耦合面 (Coupling surface)");
      const newWheelIdx = prompt.indexOf("本次 Task 新轮子理由 (New wheel justification)");
      const confirmedClose = prompt.indexOf("</confirmed>");
      expect(contextBriefIdx).toBeGreaterThan(0);
      expect(couplingIdx).toBeGreaterThan(contextBriefIdx);
      expect(newWheelIdx).toBeGreaterThan(couplingIdx);
      expect(confirmedClose).toBeGreaterThan(newWheelIdx);
    });
  });

  describe("<construction-flow> Plan-unfit check", () => {
    it("step 1 mentions extracting the 3 mandatory philosophy fields", () => {
      expect(prompt).toContain("三项 mandatory 哲学字段 (Coupling surface / Reused wheels / New wheel justification)");
    });

    it("step 1 instructs executor to BLOCK on missing fields rather than guess-fill or skip", () => {
      expect(prompt).toContain("Plan-unfit check");
      expect(prompt).toMatch(/BLOCK[\s\S]{0,200}Plan unfit/u);
    });
  });

  describe("<rules> additions", () => {
    it("requires the 3 fields inside <context-brief><confirmed> on every implementer/reviewer spawn", () => {
      expect(prompt).toMatch(/Every spawn_agent call to implementer-\*\/reviewer MUST include the 3 philosophy fields/u);
    });
  });

  describe("invariants preserved", () => {
    it("<review-policy-execution> block is still present", () => {
      expect(prompt).toContain('<review-policy-execution priority="critical"');
    });

    it("<behavior-checkpoint-maintenance> block is still present", () => {
      expect(prompt).toContain('<behavior-checkpoint-maintenance priority="high"');
    });

    it("batch-first parallel fan-out language is preserved (no concurrency runtime change)", () => {
      expect(prompt).toContain("Fire ALL implementers as spawn_agent calls in ONE message");
    });
  });
});
```

**Verify:** `bun test tests/agents/executor-boundary-context-brief.test.ts` — passes after Task 1.2 lands.
**Commit:** `test(executor): drift-guard for boundary-first context-brief propagation`

### Task 2.3: Drift-guard test for reviewer coupling-reuse block
**File:** `tests/agents/reviewer-coupling-reuse.test.ts`
**Test:** `tests/agents/reviewer-coupling-reuse.test.ts` (the file IS the test)
**Depends:** 1.3
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — drift-guard test on reviewer prompt contract.
**Coupling surface:** `tests/agents/reviewer-coupling-reuse.test.ts` only. Imports `reviewerAgent` from `@/agents/reviewer` only.
**Reused wheels:**
  - existing pattern from `tests/agents/reviewer-prompt.test.ts`, `tests/agents/reviewer-review-policy.test.ts`, `tests/agents/reviewer-conflict-scope.test.ts`.
  - `behavior-layer.test.ts` final-marker-rule invariant assertion (`occurrences.length === 1`).
**New wheel justification:** New test file mirrors the existing reviewer test-naming convention (`reviewer-<topic>.test.ts`); a different name would break that convention.

```typescript
// COMPLETE test code - copy-paste ready
import { describe, expect, it } from "bun:test";

import { reviewerAgent } from "@/agents/reviewer";

const prompt = reviewerAgent.prompt ?? "";

describe("reviewer coupling-reuse review block", () => {
  describe("<checklist> coupling-reuse-consistency section", () => {
    it("declares <section name=\"coupling-reuse-consistency\">", () => {
      expect(prompt).toContain('<section name="coupling-reuse-consistency">');
    });

    it("checks Coupling surface boundary", () => {
      expect(prompt).toMatch(/没有越过 plan task 节点声明的 `Coupling surface`/u);
    });

    it("checks Reused wheels reuse", () => {
      expect(prompt).toMatch(/复用了 plan task 节点声明的 `Reused wheels`/u);
    });

    it("checks New wheel justification scope", () => {
      expect(prompt).toMatch(/New wheel justification/u);
    });
  });

  describe("<coupling-reuse-review> block", () => {
    it("declares the block with priority", () => {
      expect(prompt).toContain('<coupling-reuse-review priority="high"');
    });

    it("instructs reviewer to evaluate diff against the 3 brief fields, not personal preference", () => {
      expect(prompt).toMatch(/Reviewer MUST 把 diff 对照这三项字段评估，而不是凭个人偏好/u);
    });

    it("defines the five violation observation kinds", () => {
      expect(prompt).toContain("Coupling observation: surface-crossed");
      expect(prompt).toContain("Coupling observation: wheel-bypassed");
      expect(prompt).toContain("Coupling observation: undeclared-wheel");
      expect(prompt).toContain("Coupling observation: wheel-scope-exceeded");
      expect(prompt).toContain("Coupling observation: plan-unfit");
    });

    it("forbids letting reviewer-skip eligibility mask coupling-reuse-review on high-risk surfaces", () => {
      expect(prompt).toMatch(/高风险面 reviewer mandatory 不可被 skip 掩盖/u);
    });

    it("preserves <final-marker-rule>: verdict still on its own last line", () => {
      expect(prompt).toMatch(/verdict 行仍单独最后一行 \(APPROVED \/ CHANGES REQUESTED\)/u);
    });
  });

  describe("<output-format><template> Findings list", () => {
    it("mentions 耦合-复用一致性 as a Findings sub-item", () => {
      expect(prompt).toContain("耦合-复用一致性");
    });
  });

  describe("invariants preserved", () => {
    it("<final-marker-rule priority=\"critical\"> still appears exactly once", () => {
      const matches = prompt.match(/verdict MUST appear as the LAST line/gu) ?? [];
      expect(matches.length).toBe(1);
    });

    it("<behavior-drift-detection> block is still present", () => {
      expect(prompt).toContain('<behavior-drift-detection priority="medium"');
    });

    it("<conflict-resolver-review-policy> block is still present", () => {
      expect(prompt).toContain('<conflict-resolver-review-policy priority="critical"');
    });
  });
});
```

**Verify:** `bun test tests/agents/reviewer-coupling-reuse.test.ts` — passes after Task 1.3 lands.
**Commit:** `test(reviewer): drift-guard for coupling-reuse review block`

### Task 2.4: Drift-guard test for AGENTS.md Planner Boundary-First Task Contract mirror
**File:** `tests/agents/agents-md-planner-boundary-first.test.ts`
**Test:** `tests/agents/agents-md-planner-boundary-first.test.ts` (the file IS the test)
**Depends:** 1.4
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — drift-guard test on AGENTS.md mirror; design Constraints explicitly says "AGENTS.md 镜像与 drift guard 测试必须同步".
**Coupling surface:** `tests/agents/agents-md-planner-boundary-first.test.ts` only. Reads `AGENTS.md` via `readFileSync` only.
**Reused wheels:**
  - existing pattern from `tests/agents/agents-md-knowledge-bootstrap.test.ts`, `tests/agents/agents-md-lens-swarm.test.ts`, `tests/agents/agents-md-conflict-response-ux.test.ts`, `tests/agents/agents-md-lifecycle-recovery.test.ts`, `tests/agents/agents-md-bounded-upstream-retry.test.ts`. They all do `readFileSync(join(__dirname, "..", "..", "AGENTS.md"), "utf-8")` and grep specific section markers.
  - `bun:test` runner.
**New wheel justification:** New test file follows the existing `agents-md-*.test.ts` family naming and shape; no existing test covers the Planner Boundary-First Task Contract mirror specifically.

```typescript
// COMPLETE test code - copy-paste ready
import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const AGENTS_MD = readFileSync(join(__dirname, "..", "..", "AGENTS.md"), "utf-8");

describe("AGENTS.md mirror: Planner Boundary-First Task Contract", () => {
  describe("stale wording removed", () => {
    it("removes the stale '不引入新 task 字段（plan task 仍是 File / Test / Depends / Domain / Atlas-impact）' line", () => {
      expect(AGENTS_MD).not.toContain("不引入新 task 字段（plan task 仍是 File / Test / Depends / Domain / Atlas-impact）");
    });

    it("replaces it with a Behavior-scoped clarification that points at the new section", () => {
      expect(AGENTS_MD).toContain("Behavior 层本身不引入新 task 字段");
      expect(AGENTS_MD).toContain("## Planner Boundary-First Task Contract");
    });
  });

  describe("new section declared", () => {
    it("declares the top-level heading exactly once", () => {
      const matches = AGENTS_MD.match(/^## Planner Boundary-First Task Contract$/gmu) ?? [];
      expect(matches.length).toBe(1);
    });

    it("sits BEFORE ## Atlas Shared Mental Model", () => {
      const boundaryIdx = AGENTS_MD.indexOf("## Planner Boundary-First Task Contract");
      const atlasIdx = AGENTS_MD.indexOf("## Atlas Shared Mental Model");
      expect(boundaryIdx).toBeGreaterThan(0);
      expect(atlasIdx).toBeGreaterThan(boundaryIdx);
    });
  });

  describe("section content", () => {
    it("names the three mandatory philosophy fields", () => {
      expect(AGENTS_MD).toContain("`Coupling surface`");
      expect(AGENTS_MD).toContain("`Reused wheels`");
      expect(AGENTS_MD).toContain("`New wheel justification`");
    });

    it("declares boundary-first precedence over file-count parallelism", () => {
      expect(AGENTS_MD).toMatch(/边界优先级|boundary-first|不允许仅为了让更多 implementer 并行/u);
    });

    it("points at .mindmodel/architecture/coupling-reuse.md as the philosophy single source", () => {
      expect(AGENTS_MD).toContain(".mindmodel/architecture/coupling-reuse.md");
    });

    it("names planner / executor / reviewer prompt files as the prompt single sources", () => {
      expect(AGENTS_MD).toContain("src/agents/planner.ts");
      expect(AGENTS_MD).toContain("src/agents/executor.ts");
      expect(AGENTS_MD).toContain("src/agents/reviewer.ts");
    });

    it("references the four drift-guard test paths", () => {
      expect(AGENTS_MD).toContain("tests/agents/planner-boundary-first.test.ts");
      expect(AGENTS_MD).toContain("tests/agents/executor-boundary-context-brief.test.ts");
      expect(AGENTS_MD).toContain("tests/agents/reviewer-coupling-reuse.test.ts");
      expect(AGENTS_MD).toContain("tests/agents/agents-md-planner-boundary-first.test.ts");
    });

    it("explicitly states scope: prompt + AGENTS.md + drift-guard tests only, no runtime change", () => {
      expect(AGENTS_MD).toMatch(/不动 `?spawn_agent`? runtime/u);
      expect(AGENTS_MD).toMatch(/不动 batch-first parallel fan-out|不动 Promise\.allSettled/u);
      expect(AGENTS_MD).toMatch(/不动 lifecycle recovery/u);
    });

    it("acknowledges the historical Project Memory conflict with #98 as local-scope", () => {
      expect(AGENTS_MD).toContain("lifecycle-identity-resolution");
      expect(AGENTS_MD).toMatch(/局部范围约束/u);
    });
  });

  describe("invariants preserved", () => {
    it("Behavior 段约定 mirror section is still present", () => {
      expect(AGENTS_MD).toMatch(/^##\s+Behavior 段约定$/mu);
    });

    it("Atlas Shared Mental Model section is still present", () => {
      expect(AGENTS_MD).toMatch(/^##\s+Atlas Shared Mental Model$/mu);
    });
  });
});
```

**Verify:** `bun test tests/agents/agents-md-planner-boundary-first.test.ts` — passes after Task 1.4 lands.
**Commit:** `test(agents-md): drift-guard for Planner Boundary-First Task Contract mirror`
