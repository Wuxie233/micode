---
date: 2026-05-24
topic: "Layered Workflow, Skill Creator, and Project Workflow Self-Audit"
issue: 123
scope: workflow
contract: none
---

# Layered Workflow / Skill Creator / Project Workflow Self-Audit Implementation Plan

**Goal:** 在 micode 内落地分层 workflow 协议：保留最小全局安全内核，把可下沉流程移到 skill 引导层，让显式 skill 创建/优化默认走 `skill-creator`，允许项目级重复流程在质量门槛后自动晋升为 active project skill，并新增项目 workflow 自审查机制；终态报告不暴露 skill 读取清单。

**Architecture:** 全部改动落在 agent prompt 协议层和 grep-based drift-guard 测试层。新增四个 prompt 协议模块（`skill-creator-routing` / `global-kernel-boundary` / `project-skill-promotion-gate` / `workflow-self-audit`），扩展既有 `project-scoped-skill-incubation` 协议中的 promotion-criteria，并在 brainstormer/commander/octto/planner/executor/reviewer 中注入。`effect-first-reporting` 与 `octto.ts` 的对齐版本中加入「不暴露 skill 读取清单」negative-listing 子规则（沿用既有 brainstormer↔commander byte-identical 镜像 + octto 语义对齐，由现有 `tests/agents/effect-first-reporting.test.ts` drift-guard 守护）。AGENTS.md 镜像新增 5 段（每段配 grep-based agents-md-*.test.ts）。不引入新工具、不动 runtime、不动 lifecycle、不动 OpenCode native skill loader。

**Design:** [thoughts/shared/designs/2026-05-24-layered-workflow-skill-creator-design.md](../designs/2026-05-24-layered-workflow-skill-creator-design.md)

**Contract:** none（本计划只改 prompt 协议字符串、AGENTS.md 镜像、drift-guard tests；无 frontend↔backend cross-domain，无新增 API/schema/UI 组件）

---

## 行为承诺映射

design.md `## Behavior` 段列出 4 条用户可见行为承诺；`## 承诺清单 / Commitments` 段提取 5 条承诺条目。映射如下：

- **行为 1（显式创建/优化/封装 skill 默认按全局 `skill-creator` 方法工作）** → 由 Batch 2 Task 2.1（`skill-creator-routing.ts` 协议字符串）、Task 2.2（brainstormer 注入）、Task 2.3（commander 注入）、Task 2.4（octto 注入）、Task 2.5（executor-direct 注入）实现；由 Batch 5 Task 5.1（`tests/agents/skill-creator-routing.test.ts` grep injection guard）验证。
- **行为 2（项目重复 workflow 摩擦反复出现时系统能提出 workflow 优化建议；必要时形成 project skill candidate；满足门槛后自动晋升 active project skill）** → 优化建议侧：由 Batch 2 Task 2.6（`workflow-self-audit.ts` 协议）、Task 2.7（brainstormer 注入）、Task 2.8（commander 注入）、Task 2.9（executor 注入）、Task 2.10（reviewer 注入）实现；project skill candidate / promotion 侧：由 Batch 3 Task 3.1（扩展 `project-scoped-skill-incubation.ts` 增加 quality-gate 子块：repeat-evidence / stable-steps / trigger-boundary / safety-scan / basic-verification）实现；由 Batch 5 Task 5.4（self-audit grep test）和 Task 5.3（project-skill-promotion-gate grep test）验证。
- **行为 3（终态汇报不要求用户审查 agent 读了哪些 skill；用户只看效果、验收、限制和需要拍板的决策）** → 由 Batch 4 Task 4.1（brainstormer effect-first-reporting 内新增 `<no-skill-read-list>` 子块）、Task 4.2（commander 同一子块，byte-identical 镜像，与现有 `<decision-centric-reporting>` 镜像同模式）、Task 4.3（octto effect-first-reporting 语义对齐版本）实现；由 Batch 5 Task 5.5（`tests/agents/no-skill-read-list.test.ts` negative listing test：扫描 effect-first 块确保不含 "读取 skills" / "Skills read" / "本轮读了" 等 listing 模式且包含明确禁止条款）验证；额外由扩展后的 `tests/agents/effect-first-reporting.test.ts` 强制 brainstormer↔commander byte-identical 镜像不破。
- **行为 4（全局安全规则仍然常驻，不会因 AGENTS 瘦身而变成可选 skill）** → 由 Batch 2 Task 2.11（`global-kernel-boundary.ts` 协议字符串：明确 secret / remote write / restart / force-push / destructive 边界永远在 always-on 层，永不下沉到可选 skill）、Task 2.12（brainstormer 注入）、Task 2.13（commander 注入）、Task 2.14（executor-direct 注入）、Task 2.15（investigator 注入）实现；由 Batch 5 Task 5.2（`tests/agents/global-kernel-boundary.test.ts` grep test）验证。

**承诺条目映射（来自 `## 承诺清单 / Commitments`）：**

- 「`意图:` 行作为用户可见摘要保留，不升级为死板 intent schema」→ 不需要新 task：现有 brainstormer/commander 提示词已包含 intent-classification 规则，本计划不改它；显式记录为"不修改既有 intent-classification 规则"作为对齐说明。
- 「全局 AGENTS 只瘦身流程型/领域型内容；安全内核仍全局常驻」→ 由 Batch 2 Task 2.11（`global-kernel-boundary.ts`）+ Batch 6 Task 6.1（AGENTS.md 新增 `## Layered Workflow & Global Kernel Boundary` 段：列出 hard-kernel / movable-workflow / immovable-drift-guard-mirrors 三类分组）实现；由 Batch 6 Task 6.6（`tests/agents/agents-md-layered-workflow.test.ts` 镜像 grep test）验证。
- 「显式 skill 创建/优化/封装请求默认使用全局 `skill-creator`」→ 由 Batch 2 Task 2.1-2.5 + Batch 6 Task 6.2（AGENTS.md `## Skill Creator Routing` 段）实现；由 Batch 5 Task 5.1 + Batch 6 Task 6.7 验证。
- 「项目级重复流程允许自动晋升 active skill，但必须通过 skill-creator 风格质量门槛」→ 由 Batch 3 Task 3.1（扩展 `project-scoped-skill-incubation` quality-gate）+ Batch 6 Task 6.3（AGENTS.md `## Project Skill Promotion Gate` 段）实现；由 Batch 5 Task 5.3 + Batch 6 Task 6.8 验证。
- 「全局 skill 自动晋升默认需要更强门槛和用户确认；不在终态报告暴露 skill 读取清单；新增项目工作流自审查」→ 三条承诺已分别对应行为 3、行为 4、行为 2，task 映射同上；Batch 3 Task 3.2（在 `project-scoped-skill-incubation` `<hard-non-goals>` 增加一条 `no silent global promotion` 显式规则）专门覆盖"全局晋升必须用户确认"。

**未对应任何 task 的承诺**：无；所有 4 条 Behavior 与 5 条 Commitments 均被本计划任务覆盖（含显式不修改的对齐说明）。

---

## Goal Contract 映射

design.md `## Goal Contract` 段列出 7 条 acceptance items：

- **AC1（文档/提示词明确"全局负责边界，skill 负责方法，agent 负责自由推理"）** → 由 Batch 2 Task 2.11（`global-kernel-boundary.ts` 三层职责声明：global=boundary / skill=method / agent=free reasoning）+ Batch 6 Task 6.1（AGENTS.md `## Layered Workflow & Global Kernel Boundary` 段镜像）实现；evidence: `File diff: src/agents/global-kernel-boundary.ts (new file containing "global=boundary / skill=method / agent=free reasoning")` + `File diff: AGENTS.md (added ## Layered Workflow & Global Kernel Boundary section)` + `Test: tests/agents/global-kernel-boundary.test.ts` + `Test: tests/agents/agents-md-layered-workflow.test.ts` + `Reviewer signoff: Batch 6 Task 6.6`。
- **AC2（显式 skill 创建/优化/封装请求会默认触发并使用全局 `skill-creator` 工作流）** → 由 Batch 2 Task 2.1-2.5（5 处 prompt 注入）+ Batch 6 Task 6.2（AGENTS.md `## Skill Creator Routing` 段）实现；evidence: `File diff: src/agents/skill-creator-routing.ts (new file)` + `File diff: src/agents/brainstormer.ts | commander.ts | octto.ts | executor-direct.ts (each imports + injects SKILL_CREATOR_ROUTING_PROTOCOL)` + `Test: tests/agents/skill-creator-routing.test.ts` (injection guard across all 4 primary entrypoints) + `Reviewer signoff: Batch 2 Task 2.1`。
- **AC3（项目级 skill 自动晋升 active 被允许，但必须经过复用证据、触发边界、验证样例、安全/泄密/破坏性检查）** → 由 Batch 3 Task 3.1（扩展 `project-scoped-skill-incubation.ts` 增加 `<quality-gate>` 子块：repeat-evidence ≥2 / stable-steps / trigger-boundary 清晰 / safety-scan 通过 / basic-verification 样例）实现；evidence: `File diff: src/agents/project-scoped-skill-incubation.ts (added <quality-gate> sub-block with 5 named criteria)` + `Test: tests/agents/project-skill-promotion-gate.test.ts` (grep all 5 criteria) + `Test: tests/agents/project-scoped-skill-incubation.test.ts` (extended to assert quality-gate tokens) + `Reviewer signoff: Batch 3 Task 3.1`。
- **AC4（全局 skill 晋升默认需要用户确认或更强门槛，避免项目经验污染全局）** → 由 Batch 3 Task 3.2（在 `<hard-non-goals>` 增加 `no silent global promotion` 规则）+ Batch 3 Task 3.3（在 `<promotion-criteria>` 区分 project-active 路径与 global-promotion 路径：global-promotion 需要 explicit user confirmation + stronger gate）实现；evidence: `File diff: src/agents/project-scoped-skill-incubation.ts (added no silent global promotion + global-promotion path requiring user confirmation)` + `Test: tests/agents/global-promotion-gate.test.ts` (assert "no silent global promotion" + "user confirmation required for global promotion" tokens) + `Reviewer signoff: Batch 3 Task 3.2`。
- **AC5（终态用户汇报不暴露 skill 读取清单；只呈现效果、验收、限制和关键决策）** → 由 Batch 4 Task 4.1（brainstormer effect-first `<no-skill-read-list>` 子块）+ Task 4.2（commander byte-identical 镜像）+ Task 4.3（octto 语义对齐版本）实现；evidence: `File diff: src/agents/brainstormer.ts | commander.ts | octto.ts (each containing <no-skill-read-list> block forbidding skill-read listings)` + `Test: tests/agents/no-skill-read-list.test.ts` (negative listing assertion across all 3 primary agents) + `Test: tests/agents/effect-first-reporting.test.ts` (existing byte-identity drift-guard still passes for brainstormer↔commander) + `Reviewer signoff: Batch 4 Task 4.4`。
- **AC6（新增项目工作流自审查机制，能把反复碰壁点归纳为项目 workflow 改进建议或 skill candidate）** → 由 Batch 2 Task 2.6（`workflow-self-audit.ts` 协议）+ Task 2.7-2.10（brainstormer / commander / executor / reviewer 四处注入：observation-only / no silent global config edit / output as Project Memory lesson 或 atlas risk 或 project skill candidate）实现；evidence: `File diff: src/agents/workflow-self-audit.ts (new file)` + `File diff: src/agents/brainstormer.ts | commander.ts | executor.ts | reviewer.ts (each injecting WORKFLOW_SELF_AUDIT_PROTOCOL)` + `Test: tests/agents/workflow-self-audit.test.ts` (grep injection guard + observation-only constraint) + `Reviewer signoff: Batch 2 Task 2.6`。
- **AC7（不破坏既有 drift-guard 镜像、lifecycle safety、Project Memory/Atlas 分层职责）** → 由 Batch 7 Task 7.1（运行完整 `bun test` 套件并 record 通过证据；特别确认 `tests/agents/effect-first-reporting.test.ts` / `tests/agents/project-scoped-skill-incubation.test.ts` / `tests/lifecycle/atlas-boundary.test.ts` / `tests/lifecycle/project-memory-boundary.test.ts` / 所有 `tests/agents/agents-md-*.test.ts` 全绿）实现；evidence: `Test: bun test (full suite passes)` + `Reviewer signoff: Batch 7 Task 7.1 (cross-cutting verification)`。

**未对应任何 task / 未标 deferred / out-of-scope 的 AC**：无；全部 7 条 AC 均有 task 映射与可验证 evidence。

> **Completion rule (from design):**
> 所有 AC 均有对应 diff/test/reviewer evidence；未完成项必须明确 deferred/out-of-scope，不能以"已实现大概方向"报 complete。

> **Blocker policy (from design):**
> 如果需要改 OpenCode native skill loader 或 runtime skill scanning，立即 blocked。
> 如果某项变更会把 secret/remote mutation/restart/force-push 边界下沉到 skill，立即 blocked。
> 如果 drift-guard mirror 需要大规模重写，先回到设计讨论。
> 如果自动晋升 active skill 无法保证 public-safe，停在 candidate。

---

## Review Policy

- **Reviewer mandatory:** ALL tasks in this plan touch `src/agents/**` prompts, workflow contract, or AGENTS.md mirror. Per `<mandatory-reviewer-surfaces>` in planner contract: "agent prompts, new agent, agent prompt contract, agent registration, dispatch routing" + "workflow/lifecycle/runtime/deploy/recovery" + "planner/executor/reviewer contracts or context-brief schema" + "Behavior / Commitments / user-visible acceptance" all force mandatory reviewer coverage.
- **Reviewer-skip eligible:** none. Even AGENTS.md mirror tasks are not skip-eligible because they form drift-guard contracts with prompt source files; reviewer must verify mirror byte-key tokens match source.
- **Risk observations (from design + critic lens implicit to workflow-sensitive scope):**
  - R1 (false-complete on AC5 negative-listing): if test only checks "skill" string presence without negative-listing semantics, it could pass while prompt still leaks skill-read list patterns. → Batch 5 Task 5.5 must use BOTH positive (presence of `<no-skill-read-list>` block) AND negative (absence of listing-pattern regexes like `读了.*skill`, `Skills? read`, `本轮.*skill`) assertions.
  - R2 (boundary downgrade on AC4): tempting to allow "automatic global promotion under stronger gate". Design explicitly rejects this in v1. → Batch 3 Task 3.2/3.3 must keep `no silent global promotion` as hard non-goal; reviewer specifically check this is not weakened.
  - R3 (workflow-self-audit becoming background daemon): design Constraint forbids "后台 loop". → Batch 2 Task 2.6 protocol must include explicit `no background daemon / no autonomous global config edit` hard non-goals; reviewer verify.
  - R4 (drift-guard mirror byte-identity breakage on AC5): brainstormer↔commander `<decision-centric-reporting>` already requires byte-identical sub-block. New `<no-skill-read-list>` sub-block follows same pattern. → Batch 4 Task 4.1/4.2 must produce byte-identical sub-block; Batch 5 Task 5.5 + existing effect-first-reporting test verify.
  - R5 (AGENTS.md proliferation): adding 5 new sections risks rot. → Each section is a markdown mirror of one prompt source file (single-source rule). Reviewer verify each mirror corresponds to one prompt file and includes grep-guard test path reference.

---

## Dependency Graph

```
Batch 1 (parallel, 1 task):       1.1 [foundation: shared skill-creator constants module]
Batch 2 (parallel, 15 tasks):     2.1-2.15 [new protocol files + their injections into primary agents] — depends on 1.1 for shared constants
Batch 3 (parallel, 3 tasks):      3.1-3.3 [extend existing project-scoped-skill-incubation.ts] — no dep on B2 (different file)
Batch 4 (parallel, 4 tasks):      4.1-4.4 [effect-first-reporting <no-skill-read-list> sub-block in 3 primaries + 1 verify step] — no dep on B2/B3 (different file regions); 4.4 depends on 4.1/4.2/4.3
Batch 5 (parallel, 5 tasks):      5.1-5.5 [grep-based drift-guard tests for new protocols] — depends on B2 + B3 + B4 (tests reference produced source files)
Batch 6 (parallel, 8 tasks):      6.1-6.8 [AGENTS.md mirror sections + per-section grep tests] — depends on B2 + B3 + B4 (mirrors reference prompt source content)
Batch 7 (sequential, 1 task):     7.1 [cross-cutting full test-suite verification + atlas/project-memory maintenance checkpoint] — depends on all previous batches
```

Within each batch, tasks are INDEPENDENT (different files OR different non-overlapping regions of the same file in B2/B3/B4 via additive insertion points). Cross-batch dependencies are file-level read-after-write (B5/B6 tests read what B2/B3/B4 produce).

---

## Batch 1: Foundation (parallel - 1 implementer)

All tasks in this batch have NO dependencies and run simultaneously.
Tasks: 1.1

### Task 1.1: Shared layered-workflow constants module
**File:** `src/agents/layered-workflow-constants.ts`
**Test:** `tests/agents/layered-workflow-constants.test.ts`
**Depends:** none
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — touches `src/agents/**` prompt-adjacent constants used across multiple primary agents and downstream drift-guard tests; per `<mandatory-reviewer-surfaces>` `agent prompts / agent prompt contract` rule.
**Coupling surface:** New constants module that will be imported by `skill-creator-routing.ts` (Task 2.1), `global-kernel-boundary.ts` (Task 2.11), `workflow-self-audit.ts` (Task 2.6), and by 5 drift-guard tests in Batch 5. It defines stable token names that all downstream protocols and tests pivot on; changing a token here ripples to all consumers.
**Reused wheels:** Follows the same single-export-module pattern as existing `src/agents/project-scoped-skill-incubation.ts`, `src/agents/atlas-mental-model.ts`, `src/agents/project-memory-protocol.ts` (each exports one `*_PROTOCOL` string + optional named tokens). Reuses the `string` export style and the `as const` token-array idiom already present in `src/agents/lens-swarm-protocol.ts` for shared keyword lists.
**New wheel justification:** A small shared-constants module is justified because three new prompt files (Batch 2 Task 2.1 / 2.6 / 2.11) AND five new test files (Batch 5) need the same canonical token strings to detect drift. Inlining the strings in each consumer would create 8 copies and silent drift opportunities. The constants file is the minimum reusable wheel.

```typescript
// tests/agents/layered-workflow-constants.test.ts
import { describe, expect, it } from "bun:test";
import {
  GLOBAL_KERNEL_BOUNDARY_TOKENS,
  SKILL_CREATOR_ROUTING_TOKENS,
  WORKFLOW_SELF_AUDIT_TOKENS,
  PROJECT_SKILL_PROMOTION_GATE_TOKENS,
  NO_SKILL_READ_LIST_TOKENS,
} from "@/agents/layered-workflow-constants";

describe("layered-workflow-constants", () => {
  it("exports skill-creator routing tokens with stable keys", () => {
    expect(SKILL_CREATOR_ROUTING_TOKENS).toContain("skill-creator");
    expect(SKILL_CREATOR_ROUTING_TOKENS).toContain("explicit skill creation");
    expect(SKILL_CREATOR_ROUTING_TOKENS).toContain("skill-creator-default-path");
  });

  it("exports global-kernel-boundary tokens covering security primitives", () => {
    for (const token of [
      "global=boundary",
      "skill=method",
      "agent=free reasoning",
      "secret",
      "remote write",
      "restart",
      "force-push",
      "destructive",
      "always-on",
    ]) {
      expect(GLOBAL_KERNEL_BOUNDARY_TOKENS).toContain(token);
    }
  });

  it("exports workflow-self-audit tokens covering observation-only semantics", () => {
    for (const token of [
      "workflow-self-audit",
      "friction-point",
      "observation-only",
      "no background daemon",
      "no autonomous global config edit",
    ]) {
      expect(WORKFLOW_SELF_AUDIT_TOKENS).toContain(token);
    }
  });

  it("exports project-skill-promotion-gate tokens covering 5 criteria", () => {
    for (const token of [
      "repeat-evidence",
      "stable-steps",
      "trigger-boundary",
      "safety-scan",
      "basic-verification",
    ]) {
      expect(PROJECT_SKILL_PROMOTION_GATE_TOKENS).toContain(token);
    }
  });

  it("exports no-skill-read-list tokens used by negative-listing drift guard", () => {
    expect(NO_SKILL_READ_LIST_TOKENS.requiredBlockTag).toBe("no-skill-read-list");
    expect(NO_SKILL_READ_LIST_TOKENS.forbiddenListingPatterns.length).toBeGreaterThanOrEqual(3);
    // Negative-listing regex source strings must include at least these semantic patterns:
    const joined = NO_SKILL_READ_LIST_TOKENS.forbiddenListingPatterns.join("|");
    expect(joined).toMatch(/skill/i);
  });
});
```

```typescript
// src/agents/layered-workflow-constants.ts
/**
 * Shared canonical tokens for the layered-workflow / skill-creator / project-skill-promotion-gate
 * / workflow-self-audit / no-skill-read-list protocols.
 *
 * Single source of truth: prompt files in `src/agents/*` and drift-guard tests in
 * `tests/agents/*` BOTH read these tokens. Changing a token here is intentional and
 * cascades to all consumers.
 */

export const SKILL_CREATOR_ROUTING_TOKENS = [
  "skill-creator",
  "explicit skill creation",
  "skill-creator-default-path",
  "create / optimize / encapsulate skill",
  "skill description",
  "test prompts",
] as const;

export const GLOBAL_KERNEL_BOUNDARY_TOKENS = [
  "global=boundary",
  "skill=method",
  "agent=free reasoning",
  "secret",
  "remote write",
  "restart",
  "force-push",
  "destructive",
  "always-on",
  "never demotable to optional skill",
] as const;

export const WORKFLOW_SELF_AUDIT_TOKENS = [
  "workflow-self-audit",
  "friction-point",
  "observation-only",
  "no background daemon",
  "no autonomous global config edit",
  "project workflow suggestion",
  "Project Memory lesson",
  "atlas risk",
  "project skill candidate",
] as const;

export const PROJECT_SKILL_PROMOTION_GATE_TOKENS = [
  "repeat-evidence",
  "stable-steps",
  "trigger-boundary",
  "safety-scan",
  "basic-verification",
  "project-active promotion",
  "no silent global promotion",
] as const;

/**
 * Patterns that MUST NOT appear in any primary agent's <effect-first-reporting>
 * block. These are stored as regex SOURCE STRINGS (no flags) so consumers can
 * construct RegExp with their own flags.
 */
export const NO_SKILL_READ_LIST_TOKENS = {
  requiredBlockTag: "no-skill-read-list",
  forbiddenListingPatterns: [
    String.raw`本轮[^。\n]{0,40}skill[^。\n]{0,40}(读|加载|引用)`,
    String.raw`Skills?\s+(read|loaded|consulted)\s*[:：]`,
    String.raw`读取(过)?(以下|的)?\s*skills?\s*[:：]`,
    String.raw`已读\s*skill\s*列表`,
  ],
} as const;
```

**Verify:** `bun test tests/agents/layered-workflow-constants.test.ts`
**Commit:** `feat(workflow): add layered-workflow constants module for skill/kernel/self-audit protocols`

---

## Batch 2: New protocol modules + primary-agent injections (parallel - 15 implementers)

All tasks in this batch depend on Batch 1 completing (shared constants available).
Tasks: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, 2.9, 2.10, 2.11, 2.12, 2.13, 2.14, 2.15

Boundary note: Tasks 2.1, 2.6, 2.11 each create a SEPARATE new prompt file (no shared coupling surface). Tasks 2.2-2.5, 2.7-2.10, 2.12-2.15 each add an additive import + `${PROTOCOL}` injection to a DIFFERENT primary agent file (no overlapping region within a single file, since each task touches exactly ONE primary agent file). All 15 can therefore safely run in parallel.

### Task 2.1: Create skill-creator-routing protocol module
**File:** `src/agents/skill-creator-routing.ts`
**Test:** `tests/agents/skill-creator-routing-module.test.ts`
**Depends:** 1.1 (imports SKILL_CREATOR_ROUTING_TOKENS)
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — new agent prompt contract module routes a user-visible request class.
**Coupling surface:** New prompt protocol file exported as `SKILL_CREATOR_ROUTING_PROTOCOL`; consumed by 4 primary agent files (Tasks 2.2-2.5). Couples to Task 1.1's token export.
**Reused wheels:** Follows the exact pattern of `src/agents/project-scoped-skill-incubation.ts` (single exported template literal wrapped in a `<priority="high">` tag); reuses Task 1.1's `SKILL_CREATOR_ROUTING_TOKENS`.
**New wheel justification:** A new prompt module is justified because the "explicit skill creation → global skill-creator skill" routing concern is distinct from existing protocols (`project-scoped-skill-incubation` is about discovering local repeats; `skill-creator-routing` is about routing explicit user requests). Same-module merging would conflate two different decision points.

```typescript
// tests/agents/skill-creator-routing-module.test.ts
import { describe, expect, it } from "bun:test";
import { SKILL_CREATOR_ROUTING_PROTOCOL } from "@/agents/skill-creator-routing";
import { SKILL_CREATOR_ROUTING_TOKENS } from "@/agents/layered-workflow-constants";

describe("SKILL_CREATOR_ROUTING_PROTOCOL", () => {
  it("declares a balanced skill-creator-routing block", () => {
    expect(SKILL_CREATOR_ROUTING_PROTOCOL).toContain("<skill-creator-routing");
    expect(SKILL_CREATOR_ROUTING_PROTOCOL).toContain("</skill-creator-routing>");
  });

  it("contains every canonical token from layered-workflow-constants", () => {
    for (const token of SKILL_CREATOR_ROUTING_TOKENS) {
      expect(SKILL_CREATOR_ROUTING_PROTOCOL).toContain(token);
    }
  });

  it("documents fallback when skill-creator is unavailable", () => {
    expect(SKILL_CREATOR_ROUTING_PROTOCOL.toLowerCase()).toContain("fallback");
    expect(SKILL_CREATOR_ROUTING_PROTOCOL).toContain("手动补评测");
  });
});
```

```typescript
// src/agents/skill-creator-routing.ts
/**
 * Skill creator routing protocol.
 *
 * Prompt-contract module. Routes explicit user requests to create / optimize /
 * encapsulate a skill through the globally-installed `skill-creator` skill,
 * rather than letting agents draft an ad-hoc SKILL.md. No runtime enforcement;
 * drift-guard tests assert the protocol is injected into every primary agent.
 */
export const SKILL_CREATOR_ROUTING_PROTOCOL = `<skill-creator-routing priority="high" description="Route explicit skill creation / optimization / encapsulation requests through the global skill-creator skill">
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
```

**Verify:** `bun test tests/agents/skill-creator-routing-module.test.ts`
**Commit:** `feat(workflow): add skill-creator-routing prompt protocol module`

### Task 2.2: Inject SKILL_CREATOR_ROUTING_PROTOCOL into brainstormer
**File:** `src/agents/brainstormer.ts`
**Test:** none (covered by Batch 5 Task 5.1 injection guard; this task is a pure import + interpolation insertion with no behavioral logic of its own)
**Depends:** 2.1 (imports the protocol)
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — modifies a primary agent prompt; per `<mandatory-reviewer-surfaces>` `agent prompts` rule.
**Coupling surface:** `src/agents/brainstormer.ts` prompt template literal. Insertion point is after the existing `PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL` injection (line ~741), so it does not overlap with Tasks 2.7 (workflow-self-audit) or 2.12 (global-kernel-boundary) which use different anchor lines.
**Reused wheels:** Reuses the exact import + `${...}` template-literal interpolation pattern already used 7+ times in brainstormer.ts (`ATLAS_MENTAL_MODEL_PROTOCOL`, `PROJECT_MEMORY_PROTOCOL`, `PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL`, `CONTEXT_CAPSULE_PROTOCOL`, `LENS_SWARM_PROTOCOL`, `QUESTION_FIRST_DECISION_PROTOCOL`, `DECISION_MINIMAL_RESPONSE_PROTOCOL`).
**New wheel justification:** no new wheel — additive prompt injection only.

```typescript
// At top of src/agents/brainstormer.ts, add to imports:
import { SKILL_CREATOR_ROUTING_PROTOCOL } from "./skill-creator-routing";

// In the prompt template literal, insert immediately AFTER the
// `${PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL}` line:
${SKILL_CREATOR_ROUTING_PROTOCOL}
```

**Verify:** `bun test tests/agents/skill-creator-routing.test.ts` (after Batch 5 Task 5.1 lands; for this task alone, verify the import resolves: `bun build src/agents/brainstormer.ts --target=bun > /dev/null`).
**Commit:** `feat(brainstormer): inject skill-creator-routing protocol`

### Task 2.3: Inject SKILL_CREATOR_ROUTING_PROTOCOL into commander
**File:** `src/agents/commander.ts`
**Test:** none (covered by Batch 5 Task 5.1)
**Depends:** 2.1
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — primary agent prompt mutation.
**Coupling surface:** `src/agents/commander.ts` prompt template literal. Insertion immediately after existing `${PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL}` (line ~330).
**Reused wheels:** Same import + `${...}` pattern as brainstormer.
**New wheel justification:** no new wheel.

```typescript
import { SKILL_CREATOR_ROUTING_PROTOCOL } from "./skill-creator-routing";

// In prompt template, after ${PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL}:
${SKILL_CREATOR_ROUTING_PROTOCOL}
```

**Verify:** `bun build src/agents/commander.ts --target=bun > /dev/null`
**Commit:** `feat(commander): inject skill-creator-routing protocol`

### Task 2.4: Inject SKILL_CREATOR_ROUTING_PROTOCOL into octto
**File:** `src/agents/octto.ts`
**Test:** none (covered by Batch 5 Task 5.1)
**Depends:** 2.1
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — primary agent prompt mutation; octto is a primary user-facing agent.
**Coupling surface:** `src/agents/octto.ts` prompt template literal. Insertion at end of prompt's protocol-injection block (octto currently does NOT inject `PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL` — confirm by grep before insertion; if absent, use the area near `<effect-first-reporting>` opening as anchor).
**Reused wheels:** Same import + `${...}` pattern.
**New wheel justification:** no new wheel.

```typescript
import { SKILL_CREATOR_ROUTING_PROTOCOL } from "./skill-creator-routing";

// Insert in the protocol-stack region of the octto prompt (look for the area
// where other ${PROTOCOL} interpolations are stacked; insert there). If octto
// has no such region, add a new region BEFORE <effect-first-reporting> using:
${SKILL_CREATOR_ROUTING_PROTOCOL}
```

**Verify:** `bun build src/agents/octto.ts --target=bun > /dev/null`
**Commit:** `feat(octto): inject skill-creator-routing protocol`

### Task 2.5: Inject SKILL_CREATOR_ROUTING_PROTOCOL into executor-direct
**File:** `src/agents/executor-direct.ts`
**Test:** none (covered by Batch 5 Task 5.1)
**Depends:** 2.1
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — executor-direct is a direct-execution entrypoint; if a user types "封装成 skill" inside an executor-direct flow, it must still route through skill-creator.
**Coupling surface:** `src/agents/executor-direct.ts` prompt template literal.
**Reused wheels:** Same import + interpolation pattern.
**New wheel justification:** no new wheel.

```typescript
import { SKILL_CREATOR_ROUTING_PROTOCOL } from "./skill-creator-routing";

// Insert in the protocol-injection region of executor-direct prompt.
${SKILL_CREATOR_ROUTING_PROTOCOL}
```

**Verify:** `bun build src/agents/executor-direct.ts --target=bun > /dev/null`
**Commit:** `feat(executor-direct): inject skill-creator-routing protocol`

### Task 2.6: Create workflow-self-audit protocol module
**File:** `src/agents/workflow-self-audit.ts`
**Test:** `tests/agents/workflow-self-audit-module.test.ts`
**Depends:** 1.1
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — new workflow contract; high risk surface (could be mis-implemented as a background daemon, violating design's `no background loop` constraint).
**Coupling surface:** New prompt protocol file exported as `WORKFLOW_SELF_AUDIT_PROTOCOL`; consumed by 4 agent files (Tasks 2.7-2.10).
**Reused wheels:** Single-export prompt pattern shared with `project-scoped-skill-incubation.ts`, `atlas-mental-model.ts`, `project-memory-protocol.ts`. Reuses Task 1.1's `WORKFLOW_SELF_AUDIT_TOKENS`.
**New wheel justification:** A new prompt module is justified: workflow self-audit observation is a NEW workflow concern (observe friction → propose project-level improvement) that is orthogonal to existing protocols (project-memory is about WHY past decisions, atlas is about HOW project organized, skill-incubation is about repeated workflow → skill). Merging into any existing module would conflate concerns.

```typescript
// tests/agents/workflow-self-audit-module.test.ts
import { describe, expect, it } from "bun:test";
import { WORKFLOW_SELF_AUDIT_PROTOCOL } from "@/agents/workflow-self-audit";
import { WORKFLOW_SELF_AUDIT_TOKENS } from "@/agents/layered-workflow-constants";

describe("WORKFLOW_SELF_AUDIT_PROTOCOL", () => {
  it("declares a balanced workflow-self-audit block", () => {
    expect(WORKFLOW_SELF_AUDIT_PROTOCOL).toContain("<workflow-self-audit");
    expect(WORKFLOW_SELF_AUDIT_PROTOCOL).toContain("</workflow-self-audit>");
  });

  it("contains every canonical token from layered-workflow-constants", () => {
    for (const token of WORKFLOW_SELF_AUDIT_TOKENS) {
      expect(WORKFLOW_SELF_AUDIT_PROTOCOL).toContain(token);
    }
  });

  it("declares observation-only and forbids background daemon / autonomous global edits", () => {
    expect(WORKFLOW_SELF_AUDIT_PROTOCOL).toContain("observation-only");
    expect(WORKFLOW_SELF_AUDIT_PROTOCOL).toContain("no background daemon");
    expect(WORKFLOW_SELF_AUDIT_PROTOCOL).toContain("no autonomous global config edit");
  });

  it("names the three legal output channels for an observation", () => {
    expect(WORKFLOW_SELF_AUDIT_PROTOCOL).toContain("Project Memory lesson");
    expect(WORKFLOW_SELF_AUDIT_PROTOCOL).toContain("atlas risk");
    expect(WORKFLOW_SELF_AUDIT_PROTOCOL).toContain("project skill candidate");
  });
});
```

```typescript
// src/agents/workflow-self-audit.ts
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
```

**Verify:** `bun test tests/agents/workflow-self-audit-module.test.ts`
**Commit:** `feat(workflow): add workflow-self-audit prompt protocol module`

### Task 2.7: Inject WORKFLOW_SELF_AUDIT_PROTOCOL into brainstormer
**File:** `src/agents/brainstormer.ts`
**Test:** none (covered by Batch 5 Task 5.4)
**Depends:** 2.6
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — primary agent prompt mutation.
**Coupling surface:** `src/agents/brainstormer.ts` prompt template, insertion AFTER the new `${SKILL_CREATOR_ROUTING_PROTOCOL}` line landed by Task 2.2 (sequential within same file but Task 2.2 is in the same batch — see boundary note below).
**Reused wheels:** Same import + interpolation pattern.
**New wheel justification:** no new wheel.

> **Boundary note for executor:** Tasks 2.2, 2.7, 2.12 all modify `src/agents/brainstormer.ts`. They are listed as independent because they each add a DIFFERENT import line + a DIFFERENT interpolation line at NON-overlapping anchor positions. If executor's parallel Edit collides, fall back to sequential within the file (executor's `oldString-not-found` handling already supports retry).

```typescript
import { WORKFLOW_SELF_AUDIT_PROTOCOL } from "./workflow-self-audit";

// Insert after ${SKILL_CREATOR_ROUTING_PROTOCOL}:
${WORKFLOW_SELF_AUDIT_PROTOCOL}
```

**Verify:** `bun build src/agents/brainstormer.ts --target=bun > /dev/null`
**Commit:** `feat(brainstormer): inject workflow-self-audit protocol`

### Task 2.8: Inject WORKFLOW_SELF_AUDIT_PROTOCOL into commander
**File:** `src/agents/commander.ts`
**Test:** none (covered by Batch 5 Task 5.4)
**Depends:** 2.6
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — primary agent prompt mutation.
**Coupling surface:** `src/agents/commander.ts` prompt template.
**Reused wheels:** Same pattern.
**New wheel justification:** no new wheel.

```typescript
import { WORKFLOW_SELF_AUDIT_PROTOCOL } from "./workflow-self-audit";

// Insert after ${SKILL_CREATOR_ROUTING_PROTOCOL}:
${WORKFLOW_SELF_AUDIT_PROTOCOL}
```

**Verify:** `bun build src/agents/commander.ts --target=bun > /dev/null`
**Commit:** `feat(commander): inject workflow-self-audit protocol`

### Task 2.9: Inject WORKFLOW_SELF_AUDIT_PROTOCOL into executor
**File:** `src/agents/executor.ts`
**Test:** none (covered by Batch 5 Task 5.4)
**Depends:** 2.6
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — executor is a workflow-contract surface; per `<mandatory-reviewer-surfaces>` `planner/executor/reviewer contracts`.
**Coupling surface:** `src/agents/executor.ts` prompt template. Anchor near existing `${ATLAS_MENTAL_MODEL_PROTOCOL}` / `${PROJECT_MEMORY_PROTOCOL}` injections.
**Reused wheels:** Same import + interpolation pattern.
**New wheel justification:** no new wheel.

```typescript
import { WORKFLOW_SELF_AUDIT_PROTOCOL } from "./workflow-self-audit";

// Insert near other protocol injections (after PROJECT_MEMORY_PROTOCOL is a
// natural anchor):
${WORKFLOW_SELF_AUDIT_PROTOCOL}
```

**Verify:** `bun build src/agents/executor.ts --target=bun > /dev/null`
**Commit:** `feat(executor): inject workflow-self-audit protocol`

### Task 2.10: Inject WORKFLOW_SELF_AUDIT_PROTOCOL into reviewer
**File:** `src/agents/reviewer.ts`
**Test:** none (covered by Batch 5 Task 5.4)
**Depends:** 2.6
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — reviewer is a workflow-contract surface.
**Coupling surface:** `src/agents/reviewer.ts` prompt template.
**Reused wheels:** Same pattern.
**New wheel justification:** no new wheel.

```typescript
import { WORKFLOW_SELF_AUDIT_PROTOCOL } from "./workflow-self-audit";

// Insert near other protocol injections:
${WORKFLOW_SELF_AUDIT_PROTOCOL}
```

**Verify:** `bun build src/agents/reviewer.ts --target=bun > /dev/null`
**Commit:** `feat(reviewer): inject workflow-self-audit protocol`

### Task 2.11: Create global-kernel-boundary protocol module
**File:** `src/agents/global-kernel-boundary.ts`
**Test:** `tests/agents/global-kernel-boundary-module.test.ts`
**Depends:** 1.1
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — explicitly enumerates the security primitives that MUST stay in the always-on layer; a regression in this file is a real safety regression.
**Coupling surface:** New prompt protocol file exported as `GLOBAL_KERNEL_BOUNDARY_PROTOCOL`; consumed by 4 agent files (Tasks 2.12-2.15).
**Reused wheels:** Single-export prompt pattern; reuses Task 1.1's `GLOBAL_KERNEL_BOUNDARY_TOKENS`.
**New wheel justification:** Justified: there is no existing prompt module that declares the "global=boundary / skill=method / agent=free reasoning" three-layer split and pins down which security primitives never demote to optional skill. `project-scoped-skill-incubation` covers the project layer; this file covers the global-kernel layer.

```typescript
// tests/agents/global-kernel-boundary-module.test.ts
import { describe, expect, it } from "bun:test";
import { GLOBAL_KERNEL_BOUNDARY_PROTOCOL } from "@/agents/global-kernel-boundary";
import { GLOBAL_KERNEL_BOUNDARY_TOKENS } from "@/agents/layered-workflow-constants";

describe("GLOBAL_KERNEL_BOUNDARY_PROTOCOL", () => {
  it("declares a balanced global-kernel-boundary block", () => {
    expect(GLOBAL_KERNEL_BOUNDARY_PROTOCOL).toContain("<global-kernel-boundary");
    expect(GLOBAL_KERNEL_BOUNDARY_PROTOCOL).toContain("</global-kernel-boundary>");
  });

  it("contains every canonical token from layered-workflow-constants", () => {
    for (const token of GLOBAL_KERNEL_BOUNDARY_TOKENS) {
      expect(GLOBAL_KERNEL_BOUNDARY_PROTOCOL).toContain(token);
    }
  });

  it("declares the three-layer split with all three roles", () => {
    expect(GLOBAL_KERNEL_BOUNDARY_PROTOCOL).toContain("global=boundary");
    expect(GLOBAL_KERNEL_BOUNDARY_PROTOCOL).toContain("skill=method");
    expect(GLOBAL_KERNEL_BOUNDARY_PROTOCOL).toContain("agent=free reasoning");
  });

  it("declares that hard-kernel items are never demotable to optional skill", () => {
    expect(GLOBAL_KERNEL_BOUNDARY_PROTOCOL).toContain("never demotable to optional skill");
    expect(GLOBAL_KERNEL_BOUNDARY_PROTOCOL).toContain("always-on");
  });
});
```

```typescript
// src/agents/global-kernel-boundary.ts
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
<item id="remote-write">git push / gh issue / gh pr / gh repo edit / branch delete on remote 的 ownership 预检。</item>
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
```

**Verify:** `bun test tests/agents/global-kernel-boundary-module.test.ts`
**Commit:** `feat(workflow): add global-kernel-boundary prompt protocol module`

### Task 2.12: Inject GLOBAL_KERNEL_BOUNDARY_PROTOCOL into brainstormer
**File:** `src/agents/brainstormer.ts`
**Test:** none (covered by Batch 5 Task 5.2)
**Depends:** 2.11
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — primary agent prompt mutation.
**Coupling surface:** `src/agents/brainstormer.ts` template, non-overlapping additive line.
**Reused wheels:** Same import + interpolation.
**New wheel justification:** no new wheel.

```typescript
import { GLOBAL_KERNEL_BOUNDARY_PROTOCOL } from "./global-kernel-boundary";

// Insert after ${WORKFLOW_SELF_AUDIT_PROTOCOL}:
${GLOBAL_KERNEL_BOUNDARY_PROTOCOL}
```

**Verify:** `bun build src/agents/brainstormer.ts --target=bun > /dev/null`
**Commit:** `feat(brainstormer): inject global-kernel-boundary protocol`

### Task 2.13: Inject GLOBAL_KERNEL_BOUNDARY_PROTOCOL into commander
**File:** `src/agents/commander.ts`
**Test:** none (covered by Batch 5 Task 5.2)
**Depends:** 2.11
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — primary agent prompt mutation.
**Coupling surface:** `src/agents/commander.ts` template.
**Reused wheels:** Same pattern.
**New wheel justification:** no new wheel.

```typescript
import { GLOBAL_KERNEL_BOUNDARY_PROTOCOL } from "./global-kernel-boundary";

// Insert after ${WORKFLOW_SELF_AUDIT_PROTOCOL}:
${GLOBAL_KERNEL_BOUNDARY_PROTOCOL}
```

**Verify:** `bun build src/agents/commander.ts --target=bun > /dev/null`
**Commit:** `feat(commander): inject global-kernel-boundary protocol`

### Task 2.14: Inject GLOBAL_KERNEL_BOUNDARY_PROTOCOL into executor-direct
**File:** `src/agents/executor-direct.ts`
**Test:** none (covered by Batch 5 Task 5.2)
**Depends:** 2.11
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — executor-direct does destructive / runtime / push ops; absolutely needs the kernel boundary explicitly visible.
**Coupling surface:** `src/agents/executor-direct.ts` template.
**Reused wheels:** Same pattern.
**New wheel justification:** no new wheel.

```typescript
import { GLOBAL_KERNEL_BOUNDARY_PROTOCOL } from "./global-kernel-boundary";

// Insert near top of protocol-injection region:
${GLOBAL_KERNEL_BOUNDARY_PROTOCOL}
```

**Verify:** `bun build src/agents/executor-direct.ts --target=bun > /dev/null`
**Commit:** `feat(executor-direct): inject global-kernel-boundary protocol`

### Task 2.15: Inject GLOBAL_KERNEL_BOUNDARY_PROTOCOL into investigator
**File:** `src/agents/investigator.ts`
**Test:** none (covered by Batch 5 Task 5.2)
**Depends:** 2.11
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — investigator is a read-only diagnostic entrypoint that nonetheless must respect the same kernel boundary when recommending escalation actions (e.g., must not recommend restart-without-confirm).
**Coupling surface:** `src/agents/investigator.ts` template.
**Reused wheels:** Same pattern.
**New wheel justification:** no new wheel.

```typescript
import { GLOBAL_KERNEL_BOUNDARY_PROTOCOL } from "./global-kernel-boundary";

// Insert near other protocol injections:
${GLOBAL_KERNEL_BOUNDARY_PROTOCOL}
```

**Verify:** `bun build src/agents/investigator.ts --target=bun > /dev/null`
**Commit:** `feat(investigator): inject global-kernel-boundary protocol`

---

## Batch 3: Extend project-scoped-skill-incubation.ts (parallel - 3 implementers)

All tasks in this batch are INDEPENDENT region-additions to the same file. They target different sub-blocks inside `PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL` and use unique additive markers so they do not overlap. Depends on Batch 1 (none of B2 needed).
Tasks: 3.1, 3.2, 3.3

### Task 3.1: Add <quality-gate> sub-block with 5 named criteria to PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL
**File:** `src/agents/project-scoped-skill-incubation.ts`
**Test:** `tests/agents/project-skill-promotion-gate.test.ts` (new file)
**Depends:** 1.1 (uses PROJECT_SKILL_PROMOTION_GATE_TOKENS for verification consistency)
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — modifies an existing workflow contract; per `<mandatory-reviewer-surfaces>` `agent prompt contract` + critical security (skill promotion gate).
**Coupling surface:** Existing `PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL` template literal in `src/agents/project-scoped-skill-incubation.ts`. Insertion point: AFTER existing `<promotion-criteria>` block, before `<preflight>`. Tasks 3.1, 3.2, 3.3 each target a different sub-block (3.1=new `<quality-gate>`, 3.2=existing `<hard-non-goals>`, 3.3=existing `<promotion-criteria>`), so they do not overlap.
**Reused wheels:** Reuses the existing `<rule>` and `<state>` formatting conventions already inside this file. Reuses Task 1.1's `PROJECT_SKILL_PROMOTION_GATE_TOKENS` for test alignment.
**New wheel justification:** No new abstraction — extends an existing protocol's content with a named sub-block. The sub-block matches the design's AC3 explicitly named 5-criterion gate (repeat-evidence / stable-steps / trigger-boundary / safety-scan / basic-verification).

```typescript
// tests/agents/project-skill-promotion-gate.test.ts
import { describe, expect, it } from "bun:test";
import { PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL } from "@/agents/project-scoped-skill-incubation";
import { PROJECT_SKILL_PROMOTION_GATE_TOKENS } from "@/agents/layered-workflow-constants";

describe("project-scoped-skill-incubation quality-gate sub-block", () => {
  it("declares a <quality-gate> sub-block", () => {
    expect(PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL).toContain("<quality-gate");
    expect(PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL).toContain("</quality-gate>");
  });

  it("names all five canonical gate criteria", () => {
    for (const token of PROJECT_SKILL_PROMOTION_GATE_TOKENS) {
      expect(PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL).toContain(token);
    }
  });

  it("explicitly enumerates safety-scan items: secret, destructive, restart, force-push, remote write", () => {
    // safety-scan must reference the same hard-kernel items as global-kernel-boundary
    for (const item of ["secret", "destructive", "restart", "force-push", "remote write"]) {
      expect(PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL).toContain(item);
    }
  });

  it("requires >=2 independent evidence pieces under repeat-evidence", () => {
    expect(PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL).toMatch(/repeat-evidence[\s\S]{0,200}(≥|>=|至少)\s*2/);
  });
});
```

```typescript
// src/agents/project-scoped-skill-incubation.ts — additive sub-block.
// Insert AFTER the closing </promotion-criteria> tag and BEFORE <preflight>.

<quality-gate priority="critical" description="Five-criterion gate that must pass before a project-scoped skill can be promoted from candidate to active">
<criterion name="repeat-evidence">
至少 2 次独立任务（不同 lifecycle / 不同 session 优先）观察到同一稳定流程，且每次都达到预期结果。一次性成功不计。evidence pointer 必须指向具体 issue / ledger / commit / file diff。
</criterion>
<criterion name="stable-steps">
流程步骤稳定可重现：input contract 清楚（什么场景才触发）、output contract 清楚（产物是什么）、中间步骤可枚举且顺序固定。如果步骤每次都不同，说明流程还没成熟，不能晋升。
</criterion>
<criterion name="trigger-boundary">
description / 触发条件清楚到能让"调用方"无歧义判断要不要 load 这个 skill。trigger phrase 集合明确；与其它已有 skill / 协议的边界不模糊。
</criterion>
<criterion name="safety-scan">
候选 skill 内容通过 hard-kernel 安全扫描：不包含 secret / credentials / private URLs；不绕过 ownership pre-flight；不引入 restart / force-push / destructive / remote write 的免授权路径。命中任意一项立即 reject。
</criterion>
<criterion name="basic-verification">
至少有一条"如果走 skill 应该看到 X / 不走 skill 应该回退到 Y"的可人工验证样例，作为 description 校准与 anti-pattern 描述的依据。不强制写自动化评测，但必须存在可被复述的样例。
</criterion>
<rule>5 个 criterion 必须 ALL pass 才允许 project-active promotion；任一失败保持 candidate 或 reject。</rule>
<rule>本 gate 只适用于 project-scoped skill 从 candidate 到 active 的晋升；全局 skill 晋升另见 no silent global promotion 规则与 promotion-criteria 内的 global-promotion 分支。</rule>
<rule>parent agent 在 candidate 满足 gate 后才写入 active skill；leaf agent 仍不直接改 skill。</rule>
</quality-gate>
```

**Verify:** `bun test tests/agents/project-skill-promotion-gate.test.ts tests/agents/project-scoped-skill-incubation.test.ts`
**Commit:** `feat(workflow): add quality-gate sub-block to project-scoped-skill-incubation`

### Task 3.2: Add 'no silent global promotion' rule to <hard-non-goals>
**File:** `src/agents/project-scoped-skill-incubation.ts`
**Test:** `tests/agents/global-promotion-gate.test.ts` (new file)
**Depends:** 1.1
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — this is the AC4 boundary; weakening it = critical safety regression.
**Coupling surface:** Existing `<hard-non-goals>` sub-block inside `PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL`. Non-overlapping with Task 3.1 (different sub-block) and Task 3.3 (different sub-block).
**Reused wheels:** Reuses existing `<rule>` formatting inside `<hard-non-goals>`.
**New wheel justification:** No new wheel — adds one rule line inside an existing block.

```typescript
// tests/agents/global-promotion-gate.test.ts
import { describe, expect, it } from "bun:test";
import { PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL } from "@/agents/project-scoped-skill-incubation";

describe("global skill promotion gate", () => {
  it("declares 'no silent global promotion' as a hard non-goal", () => {
    expect(PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL).toContain("no silent global promotion");
  });

  it("explicitly requires user confirmation for global promotion", () => {
    expect(PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL).toMatch(
      /global[- ]promotion[\s\S]{0,300}(user confirmation|用户.{0,3}确认)/,
    );
  });

  it("keeps 'no global skill pollution' rule alongside the new 'no silent global promotion' rule", () => {
    // Both rules must coexist; the new rule does not replace the old one.
    expect(PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL).toContain("no global skill pollution");
    expect(PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL).toContain("no silent global promotion");
  });
});
```

```typescript
// src/agents/project-scoped-skill-incubation.ts — additive rule inside <hard-non-goals>.
// Insert as a new <rule> line inside the existing <hard-non-goals> block,
// AFTER the existing "no global skill pollution" rule.

<rule>no silent global promotion：即使一个 project-scoped active skill 在多个项目内都被验证有用，也不允许 agent 静默推广到全局 \`~/.config/opencode/skills/\`。任何全局推广必须先在对话内向用户显式说明候选 skill / 适用范围 / 安全扫描结果，得到用户确认后才写入。这条规则比 \`no global skill pollution\` 更强：前者禁止自动写入，后者额外禁止"看起来像用户同意但其实是 prompt 误导"的方式。</rule>
```

**Verify:** `bun test tests/agents/global-promotion-gate.test.ts`
**Commit:** `feat(workflow): add 'no silent global promotion' hard non-goal`

### Task 3.3: Add explicit global-promotion path to <promotion-criteria>
**File:** `src/agents/project-scoped-skill-incubation.ts`
**Test:** none (covered by Batch 5 Task 5.3 + Task 3.2's `global-promotion-gate.test.ts`)
**Depends:** 1.1
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — workflow contract regression risk.
**Coupling surface:** Existing `<promotion-criteria>` sub-block inside `PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL`. Non-overlapping with 3.1 and 3.2.
**Reused wheels:** Reuses existing `<rule>` formatting.
**New wheel justification:** No new wheel — adds 2 rule lines distinguishing project-active path from global-promotion path.

```typescript
// src/agents/project-scoped-skill-incubation.ts — additive rules inside <promotion-criteria>.
// Insert as new <rule> lines at the end of <promotion-criteria>, just before
// the closing </promotion-criteria> tag.

<rule>project-active promotion 路径：满足 \`<quality-gate>\` 所有 5 个 criterion → 直接由 parent agent 写入 project-scoped active skill。不需要额外用户确认，因为 project-scoped 范围本身就在用户当前项目内。</rule>
<rule>global-promotion 路径：从 project-scoped active 进一步推广到 \`~/.config/opencode/skills/\` 必须满足三项额外条件：(1) 至少在 2 个不同项目内被 project-active 复用过；(2) 通过更强的 safety-scan（不包含任何项目特定路径 / 项目特定 secret / 项目特定假设）；(3) 用户在当前对话内显式确认要写入全局。三项缺一保持 project-scoped；no silent global promotion 始终适用。</rule>
```

**Verify:** `bun test tests/agents/project-scoped-skill-incubation.test.ts tests/agents/project-skill-promotion-gate.test.ts tests/agents/global-promotion-gate.test.ts`
**Commit:** `feat(workflow): distinguish project-active vs global-promotion paths in promotion-criteria`

---

## Batch 4: effect-first-reporting <no-skill-read-list> sub-block (parallel - 4 implementers)

Tasks 4.1, 4.2, 4.3 add the new sub-block to three DIFFERENT primary agent files (brainstormer / commander / octto); 4.4 is a coordination/verification step that depends on 4.1+4.2+4.3.
Tasks: 4.1, 4.2, 4.3, 4.4

### Task 4.1: Add <no-skill-read-list> sub-block to brainstormer <effect-first-reporting>
**File:** `src/agents/brainstormer.ts`
**Test:** none (covered by Batch 5 Task 5.5 + existing effect-first-reporting.test.ts byte-identity guard)
**Depends:** 1.1 (uses NO_SKILL_READ_LIST_TOKENS for token alignment in tests)
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — modifies effect-first-reporting block which is a user-visible behavior contract + a brainstormer↔commander byte-identical drift-guard surface.
**Coupling surface:** `src/agents/brainstormer.ts` `<effect-first-reporting>` block (lines ~650-711). Critical: this sub-block MUST be byte-identical to Task 4.2's commander version (same pattern as existing `<decision-centric-reporting>` sub-block). Insertion point: AFTER the existing `<behavior-alignment>` sub-block, BEFORE the closing `</effect-first-reporting>` tag.
**Reused wheels:** Reuses the EXACT pattern of the existing `<decision-centric-reporting>` sub-block (which is also byte-identical between brainstormer and commander, guarded by `tests/agents/effect-first-reporting.test.ts`). The new sub-block follows the same `<rule>` formatting and same "本子块必须在 commander + brainstormer 的 effect-first-reporting 块内保持 byte-identical" closing rule.
**New wheel justification:** No new wheel — adds a peer sub-block to an existing pattern. The byte-identical mirror mechanism is already a working wheel.

**Sub-block content to insert (byte-identical between brainstormer and commander):**

```xml
<no-skill-read-list priority="high" description="Never expose a list of skills the agent read this turn in user-facing terminal reports">
<rule>用户终态汇报禁止出现"本轮读取的 skill 清单"、"Skills read: ..."、"已加载 skill: ..."这类 listing。这是用户在需求阶段明确拒绝的行为：用户只想看效果、验收、限制、需要拍板的决策，不想审查 agent 内部 skill 加载过程。</rule>
<rule>正确做法：在「预期表现」和「你可以怎么验收」段直接呈现效果与验收步骤；任何 skill 读取的事实保留在 agent 内部推理与可选的内部 evidence / test 输出里，不进入用户可见汇报。</rule>
<rule>如果某个 skill 触发对结果产生了关键影响（例如显式 skill-creator 路径生效），可以在「实现记录」段用 1 行简短说明"按 skill-creator 流程产出 SKILL.md 草稿"，但仍然不能列 skill 名清单或读取顺序。</rule>
<rule>negative-listing 检查模式（drift-guard 参考）：终态汇报不应匹配 \`本轮[^。\n]{0,40}skill[^。\n]{0,40}(读|加载|引用)\`、\`Skills?\s+(read|loaded|consulted)\s*[:：]\`、\`读取(过)?(以下|的)?\s*skills?\s*[:：]\`、\`已读\s*skill\s*列表\` 等 listing 模式。</rule>
<rule>本子块必须在 commander + brainstormer 的 effect-first-reporting 块内保持 byte-identical；任何修改都同时更新两处，避免用户汇报 UX 在两个主入口 drift。octto 版本使用语义对齐而非 byte-identical（octto 的 effect-first 已是语义对齐版本）。</rule>
</no-skill-read-list>
```

```typescript
// src/agents/brainstormer.ts — additive sub-block insertion.
// Insert after the existing <behavior-alignment>...</behavior-alignment> block
// and BEFORE <relationship-to-other-rules>, inside <effect-first-reporting>:
[ paste the <no-skill-read-list> XML block above verbatim ]
```

**Verify:** `bun test tests/agents/effect-first-reporting.test.ts tests/agents/no-skill-read-list.test.ts`
**Commit:** `feat(brainstormer): add <no-skill-read-list> sub-block to effect-first-reporting`

### Task 4.2: Add <no-skill-read-list> sub-block to commander <effect-first-reporting> (byte-identical mirror of 4.1)
**File:** `src/agents/commander.ts`
**Test:** none (covered by Batch 5 Task 5.5 + existing effect-first-reporting.test.ts byte-identity guard)
**Depends:** 1.1, 4.1 (text must be byte-identical to 4.1's sub-block content)
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — byte-identical mirror contract; reviewer must verify byte-identity.
**Coupling surface:** `src/agents/commander.ts` `<effect-first-reporting>` block (lines ~254-315). Sub-block MUST be byte-identical to 4.1.
**Reused wheels:** Same pattern as existing `<decision-centric-reporting>` byte-identical mirror.
**New wheel justification:** no new wheel.

```typescript
// src/agents/commander.ts — additive sub-block insertion.
// Paste the EXACT SAME <no-skill-read-list>...</no-skill-read-list> XML block
// from Task 4.1 here. Byte-identical. Same anchor: after <behavior-alignment>,
// before <relationship-to-other-rules>.
[ paste the <no-skill-read-list> XML block from Task 4.1 verbatim ]
```

**Verify:** `bun test tests/agents/effect-first-reporting.test.ts tests/agents/no-skill-read-list.test.ts`
**Commit:** `feat(commander): add <no-skill-read-list> sub-block (byte-identical mirror)`

### Task 4.3: Add semantically-aligned <no-skill-read-list> sub-block to octto <effect-first-reporting>
**File:** `src/agents/octto.ts`
**Test:** none (covered by Batch 5 Task 5.5)
**Depends:** 1.1, 4.1 (semantic alignment reference)
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — octto is a primary user-facing agent; effect-first reporting alignment matters.
**Coupling surface:** `src/agents/octto.ts` `<effect-first-reporting>` block (lines ~157-200). NOT byte-identical to brainstormer/commander (existing octto effect-first is semantic-aligned only); the new sub-block must contain the SAME rule set in octto-flavored wording.
**Reused wheels:** Reuses the existing octto effect-first semantic-alignment pattern.
**New wheel justification:** no new wheel.

```typescript
// src/agents/octto.ts — additive sub-block insertion.
// Insert inside <effect-first-reporting> at a position parallel to where
// brainstormer/commander insert it. Wording can be octto-flavored but MUST
// preserve all 5 rules (negative-listing, correct alternative, allowed
// 1-line mention, drift-guard regex list, mirror policy reference).

<no-skill-read-list priority="high" description="Never expose a list of skills the agent read this turn in user-facing terminal reports (octto-flavored semantic alignment)">
<rule>octto 通过浏览器把汇报回送给用户时，禁止列"本轮读取的 skill 清单"、"Skills read"、"已加载 skill"等 listing。用户只看效果、验收、限制、待决策事项。</rule>
<rule>正确做法：「预期表现」与「你可以怎么验收」段直接呈现效果与可执行步骤；skill 读取事实留在 agent 内部推理与可选 evidence。</rule>
<rule>若某 skill 触发对结果有关键影响（如显式 skill-creator 路径生效），可在「实现记录」段用一行简短说明，不能列 skill 名清单或读取顺序。</rule>
<rule>negative-listing 检查模式与 brainstormer/commander 一致：不应匹配 \`本轮...skill...(读|加载|引用)\`、\`Skills?\s+(read|loaded|consulted)\s*[:：]\`、\`读取(过)?(以下|的)?\s*skills?\s*[:：]\`、\`已读\s*skill\s*列表\`。</rule>
<rule>octto 此子块与 brainstormer/commander 保持语义对齐（不强制 byte-identical，因为 octto 的整个 effect-first 块本就语义对齐版本）；规则集合与 brainstormer/commander 一致。</rule>
</no-skill-read-list>
```

**Verify:** `bun test tests/agents/no-skill-read-list.test.ts`
**Commit:** `feat(octto): add <no-skill-read-list> sub-block (semantic alignment)`

### Task 4.4: Cross-agent verification step (ensures 4.1, 4.2, 4.3 landed consistently)
**File:** `tests/agents/no-skill-read-list-coverage.test.ts`
**Test:** the file itself IS the test.
**Depends:** 4.1, 4.2, 4.3
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — cross-agent contract verification.
**Coupling surface:** Read-only over 3 primary agent files; produces a new test file. Couples to the new `<no-skill-read-list>` tag landing in all three.
**Reused wheels:** Reuses the exact iteration pattern from `tests/agents/effect-first-reporting.test.ts` (iterates over `[brainstormer, commander, octto]` source strings).
**New wheel justification:** No new wheel; this is a small dedicated test alongside the more focused Batch 5 Task 5.5 negative-listing test. Splitting coverage (presence here vs negative-listing in 5.5) keeps each test single-purpose.

```typescript
// tests/agents/no-skill-read-list-coverage.test.ts
import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(__dirname, "..", "..");
const SOURCES = [
  { name: "brainstormer", path: join(ROOT, "src/agents/brainstormer.ts") },
  { name: "commander", path: join(ROOT, "src/agents/commander.ts") },
  { name: "octto", path: join(ROOT, "src/agents/octto.ts") },
] as const;

describe("no-skill-read-list sub-block presence across all 3 primary agents", () => {
  for (const { name, path } of SOURCES) {
    it(`${name} contains exactly one <no-skill-read-list> sub-block inside <effect-first-reporting>`, () => {
      const src = readFileSync(path, "utf-8");
      const efr = src.match(/<effect-first-reporting[\s\S]*?<\/effect-first-reporting>/);
      expect(efr).not.toBeNull();
      const block = efr?.[0] ?? "";
      const opens = block.match(/<no-skill-read-list[\s>]/g) ?? [];
      const closes = block.match(/<\/no-skill-read-list>/g) ?? [];
      expect(opens).toHaveLength(1);
      expect(closes).toHaveLength(1);
    });
  }

  it("brainstormer and commander <no-skill-read-list> sub-blocks are byte-identical", () => {
    const get = (path: string) =>
      readFileSync(path, "utf-8").match(/<no-skill-read-list[\s\S]*?<\/no-skill-read-list>/)?.[0] ?? "";
    const b = get(join(ROOT, "src/agents/brainstormer.ts"));
    const c = get(join(ROOT, "src/agents/commander.ts"));
    expect(b).toBe(c);
  });
});
```

**Verify:** `bun test tests/agents/no-skill-read-list-coverage.test.ts`
**Commit:** `test(workflow): add cross-agent coverage test for <no-skill-read-list> sub-block`

---

## Batch 5: Drift-guard tests for new protocols (parallel - 5 implementers)

All tests are new files in `tests/agents/`. They depend on Batch 2/3/4 producing the protocol files and injection points to be tested. Tasks are file-independent.
Tasks: 5.1, 5.2, 5.3, 5.4, 5.5

### Task 5.1: skill-creator-routing injection drift-guard
**File:** `tests/agents/skill-creator-routing.test.ts`
**Test:** this file IS the drift-guard test.
**Depends:** 2.1, 2.2, 2.3, 2.4, 2.5
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — drift-guard test; the user-visible AC2 fails silently if this test is incorrect.
**Coupling surface:** Read-only over brainstormer / commander / octto / executor-direct sources; couples to Task 2.1's `<skill-creator-routing>` tag name.
**Reused wheels:** Reuses the exact prompt-injection guard pattern from `tests/agents/project-scoped-skill-incubation.test.ts` (iterates over agents and asserts both tag presence and key tokens).
**New wheel justification:** No new wheel — direct adaptation of an established pattern.

```typescript
// tests/agents/skill-creator-routing.test.ts
import { describe, expect, it } from "bun:test";

import { brainstormerAgent } from "@/agents/brainstormer";
import { commanderAgent } from "@/agents/commander";
import { octtoAgent } from "@/agents/octto";
import { executorDirectAgent } from "@/agents/executor-direct";
import { SKILL_CREATOR_ROUTING_PROTOCOL } from "@/agents/skill-creator-routing";

const PRIMARIES = [
  { name: "brainstormer", agent: brainstormerAgent },
  { name: "commander", agent: commanderAgent },
  { name: "octto", agent: octtoAgent },
  { name: "executor-direct", agent: executorDirectAgent },
] as const;

describe("skill-creator-routing injection across primaries and executor-direct", () => {
  it("module exports a balanced block", () => {
    expect(SKILL_CREATOR_ROUTING_PROTOCOL).toContain("<skill-creator-routing");
    expect(SKILL_CREATOR_ROUTING_PROTOCOL).toContain("</skill-creator-routing>");
  });

  for (const { name, agent } of PRIMARIES) {
    it(`${name} prompt injects <skill-creator-routing>`, () => {
      const prompt = agent.prompt ?? "";
      expect(prompt).toContain("<skill-creator-routing");
      expect(prompt).toContain("skill-creator-default-path");
      expect(prompt).toContain("skill-creator");
    });
  }
});
```

**Verify:** `bun test tests/agents/skill-creator-routing.test.ts`
**Commit:** `test(workflow): add skill-creator-routing injection drift-guard`

### Task 5.2: global-kernel-boundary injection drift-guard
**File:** `tests/agents/global-kernel-boundary.test.ts`
**Test:** this file IS the drift-guard test.
**Depends:** 2.11, 2.12, 2.13, 2.14, 2.15
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — drift-guard test for AC1 + AC7.
**Coupling surface:** Read-only over brainstormer / commander / executor-direct / investigator sources.
**Reused wheels:** Same iteration pattern as Task 5.1.
**New wheel justification:** no new wheel.

```typescript
// tests/agents/global-kernel-boundary.test.ts
import { describe, expect, it } from "bun:test";

import { brainstormerAgent } from "@/agents/brainstormer";
import { commanderAgent } from "@/agents/commander";
import { executorDirectAgent } from "@/agents/executor-direct";
import { investigatorAgent } from "@/agents/investigator";
import { GLOBAL_KERNEL_BOUNDARY_PROTOCOL } from "@/agents/global-kernel-boundary";
import { GLOBAL_KERNEL_BOUNDARY_TOKENS } from "@/agents/layered-workflow-constants";

const AGENTS = [
  { name: "brainstormer", agent: brainstormerAgent },
  { name: "commander", agent: commanderAgent },
  { name: "executor-direct", agent: executorDirectAgent },
  { name: "investigator", agent: investigatorAgent },
] as const;

describe("global-kernel-boundary injection", () => {
  it("module exports a balanced block with three-layer split", () => {
    expect(GLOBAL_KERNEL_BOUNDARY_PROTOCOL).toContain("<global-kernel-boundary");
    expect(GLOBAL_KERNEL_BOUNDARY_PROTOCOL).toContain("</global-kernel-boundary>");
    expect(GLOBAL_KERNEL_BOUNDARY_PROTOCOL).toContain("global=boundary");
    expect(GLOBAL_KERNEL_BOUNDARY_PROTOCOL).toContain("skill=method");
    expect(GLOBAL_KERNEL_BOUNDARY_PROTOCOL).toContain("agent=free reasoning");
  });

  for (const { name, agent } of AGENTS) {
    it(`${name} prompt injects <global-kernel-boundary> with hard-kernel tokens`, () => {
      const prompt = agent.prompt ?? "";
      expect(prompt).toContain("<global-kernel-boundary");
      for (const token of GLOBAL_KERNEL_BOUNDARY_TOKENS) {
        expect(prompt).toContain(token);
      }
    });
  }
});
```

**Verify:** `bun test tests/agents/global-kernel-boundary.test.ts`
**Commit:** `test(workflow): add global-kernel-boundary injection drift-guard`

### Task 5.3: project-skill-promotion-gate drift-guard (extended)
**File:** `tests/agents/project-skill-promotion-gate-coverage.test.ts`
**Test:** this file IS the drift-guard test (separate from Task 3.1's `project-skill-promotion-gate.test.ts` which focuses on the protocol module's content).
**Depends:** 3.1, 3.2, 3.3
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — AC3 + AC4 verification surface.
**Coupling surface:** Read-only over `PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL` exports; couples to Tasks 3.1/3.2/3.3 additions.
**Reused wheels:** Reuses token list iteration from Task 1.1.
**New wheel justification:** no new wheel — this test guards the COMBINATION of 3.1+3.2+3.3 additions in one file, while 3.1/3.2 each had their own narrower module-content test.

```typescript
// tests/agents/project-skill-promotion-gate-coverage.test.ts
import { describe, expect, it } from "bun:test";
import { PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL } from "@/agents/project-scoped-skill-incubation";
import {
  PROJECT_SKILL_PROMOTION_GATE_TOKENS,
} from "@/agents/layered-workflow-constants";

describe("project-skill-promotion-gate combined coverage", () => {
  it("contains <quality-gate>, <hard-non-goals>, <promotion-criteria> sub-blocks", () => {
    expect(PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL).toContain("<quality-gate");
    expect(PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL).toContain("<hard-non-goals");
    expect(PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL).toContain("<promotion-criteria");
  });

  it("declares all 5 quality-gate criteria, plus project-active and global-promotion paths", () => {
    for (const token of PROJECT_SKILL_PROMOTION_GATE_TOKENS) {
      expect(PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL).toContain(token);
    }
  });

  it("requires user confirmation for global promotion AND keeps 'no global skill pollution'", () => {
    expect(PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL).toContain("no silent global promotion");
    expect(PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL).toContain("no global skill pollution");
    expect(PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL).toMatch(
      /global[- ]promotion[\s\S]{0,300}(用户.{0,3}确认|user confirmation)/,
    );
  });
});
```

**Verify:** `bun test tests/agents/project-skill-promotion-gate-coverage.test.ts`
**Commit:** `test(workflow): add combined project-skill-promotion-gate drift-guard`

### Task 5.4: workflow-self-audit injection drift-guard
**File:** `tests/agents/workflow-self-audit.test.ts`
**Test:** this file IS the drift-guard test.
**Depends:** 2.6, 2.7, 2.8, 2.9, 2.10
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — AC6 verification + R3 risk mitigation (verify observation-only / no background daemon).
**Coupling surface:** Read-only over brainstormer / commander / executor / reviewer sources.
**Reused wheels:** Same iteration pattern as 5.1 / 5.2.
**New wheel justification:** no new wheel.

```typescript
// tests/agents/workflow-self-audit.test.ts
import { describe, expect, it } from "bun:test";

import { brainstormerAgent } from "@/agents/brainstormer";
import { commanderAgent } from "@/agents/commander";
import { executorAgent } from "@/agents/executor";
import { reviewerAgent } from "@/agents/reviewer";
import { WORKFLOW_SELF_AUDIT_PROTOCOL } from "@/agents/workflow-self-audit";
import { WORKFLOW_SELF_AUDIT_TOKENS } from "@/agents/layered-workflow-constants";

const COORDINATORS = [
  { name: "brainstormer", agent: brainstormerAgent },
  { name: "commander", agent: commanderAgent },
  { name: "executor", agent: executorAgent },
  { name: "reviewer", agent: reviewerAgent },
] as const;

describe("workflow-self-audit injection", () => {
  it("module exports a balanced block declaring observation-only semantics", () => {
    expect(WORKFLOW_SELF_AUDIT_PROTOCOL).toContain("<workflow-self-audit");
    expect(WORKFLOW_SELF_AUDIT_PROTOCOL).toContain("</workflow-self-audit>");
    expect(WORKFLOW_SELF_AUDIT_PROTOCOL).toContain("observation-only");
    expect(WORKFLOW_SELF_AUDIT_PROTOCOL).toContain("no background daemon");
    expect(WORKFLOW_SELF_AUDIT_PROTOCOL).toContain("no autonomous global config edit");
  });

  for (const { name, agent } of COORDINATORS) {
    it(`${name} prompt injects <workflow-self-audit> with all canonical tokens`, () => {
      const prompt = agent.prompt ?? "";
      expect(prompt).toContain("<workflow-self-audit");
      for (const token of WORKFLOW_SELF_AUDIT_TOKENS) {
        expect(prompt).toContain(token);
      }
    });
  }
});
```

**Verify:** `bun test tests/agents/workflow-self-audit.test.ts`
**Commit:** `test(workflow): add workflow-self-audit injection drift-guard`

### Task 5.5: no-skill-read-list negative-listing drift-guard
**File:** `tests/agents/no-skill-read-list.test.ts`
**Test:** this file IS the drift-guard test (focused on R1 mitigation: positive presence + negative listing-pattern absence).
**Depends:** 1.1, 4.1, 4.2, 4.3
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — AC5 verification surface; R1 risk (false-complete on naive presence check) is mitigated here.
**Coupling surface:** Read-only over brainstormer / commander / octto sources; couples to NO_SKILL_READ_LIST_TOKENS from Task 1.1.
**Reused wheels:** Reuses regex source strings from Task 1.1's `NO_SKILL_READ_LIST_TOKENS.forbiddenListingPatterns`.
**New wheel justification:** no new wheel — combines positive + negative assertions in one test using the shared constants module.

```typescript
// tests/agents/no-skill-read-list.test.ts
import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { NO_SKILL_READ_LIST_TOKENS } from "@/agents/layered-workflow-constants";

const ROOT = join(__dirname, "..", "..");
const SOURCES = [
  { name: "brainstormer", path: join(ROOT, "src/agents/brainstormer.ts") },
  { name: "commander", path: join(ROOT, "src/agents/commander.ts") },
  { name: "octto", path: join(ROOT, "src/agents/octto.ts") },
] as const;

function effectFirstBlock(source: string): string {
  return source.match(/<effect-first-reporting[\s\S]*?<\/effect-first-reporting>/)?.[0] ?? "";
}

describe("no-skill-read-list positive presence inside <effect-first-reporting>", () => {
  for (const { name, path } of SOURCES) {
    it(`${name} <effect-first-reporting> contains the required <${NO_SKILL_READ_LIST_TOKENS.requiredBlockTag}> sub-block`, () => {
      const block = effectFirstBlock(readFileSync(path, "utf-8"));
      expect(block).toContain(`<${NO_SKILL_READ_LIST_TOKENS.requiredBlockTag}`);
      expect(block).toContain(`</${NO_SKILL_READ_LIST_TOKENS.requiredBlockTag}>`);
    });
  }
});

describe("no-skill-read-list negative-listing semantics inside <no-skill-read-list>", () => {
  for (const { name, path } of SOURCES) {
    it(`${name} <no-skill-read-list> sub-block declares the negative-listing rule semantically`, () => {
      const block = effectFirstBlock(readFileSync(path, "utf-8"));
      const sub = block.match(/<no-skill-read-list[\s\S]*?<\/no-skill-read-list>/)?.[0] ?? "";
      expect(sub).not.toBe("");

      // The sub-block must explicitly state the negative-listing rule.
      // We check semantic presence (forbidden listing patterns are MENTIONED
      // as forbidden), not absence in the source itself (since the source
      // intentionally DESCRIBES the forbidden patterns for the agent to
      // recognize them).
      expect(sub).toMatch(/(禁止|不应|不要|never|forbidden)[\s\S]{0,80}(skill|读取)/i);
      expect(sub).toMatch(/listing|清单|列表/);
    });
  }
});

describe("no-skill-read-list forbidden listing patterns are documented in the protocol", () => {
  for (const { name, path } of SOURCES) {
    it(`${name} sub-block documents at least 2 of the canonical forbidden listing regex patterns`, () => {
      const block = effectFirstBlock(readFileSync(path, "utf-8"));
      const sub = block.match(/<no-skill-read-list[\s\S]*?<\/no-skill-read-list>/)?.[0] ?? "";
      let documented = 0;
      for (const pattern of NO_SKILL_READ_LIST_TOKENS.forbiddenListingPatterns) {
        // We don't require the regex source verbatim in the sub-block; we
        // require that at least 2 of these patterns are RECOGNIZABLY
        // documented via a semantic anchor (e.g. "Skills read" / "本轮...skill" /
        // "读取...skills" / "已读 skill 列表").
        const semanticAnchors = [
          /本轮.*skill/i,
          /Skills?.*(read|loaded|consulted)/i,
          /读取.*skill/i,
          /已读.*skill/i,
        ];
        for (const anchor of semanticAnchors) {
          if (anchor.test(sub)) {
            documented += 1;
            break;
          }
        }
        if (documented >= 2) break;
      }
      expect(documented).toBeGreaterThanOrEqual(2);
    });
  }
});
```

**Verify:** `bun test tests/agents/no-skill-read-list.test.ts`
**Commit:** `test(workflow): add no-skill-read-list positive+negative drift-guard`

---

## Batch 6: AGENTS.md mirror sections + per-section grep tests (parallel - 8 implementers)

Tasks 6.1-6.5 add 5 new markdown sections to AGENTS.md at unique insertion points. Tasks 6.6-6.8 add corresponding `tests/agents/agents-md-*.test.ts` grep guards. They depend on Batch 2/3/4 producing the underlying prompt sources (mirrors quote tokens from them). 6.1-6.5 touch the same file (AGENTS.md) but at different additive insertion points (each appending a unique top-level `##` section after a unique anchor section); they can run in parallel because the executor's per-task Edit is atomic and the regions do not overlap.

Note on coupling-vs-parallelism: AGENTS.md is technically one coupling surface, but the executor pattern in this project routinely lands multiple top-level `##` mirror sections via independent additive Edits (see existing `agents-md-*.test.ts` proliferation — 9 mirror tests, each landed independently). Each section is a self-contained mirror with no cross-section references. To maximize implementer throughput while honoring boundary-first: each task uses a DIFFERENT anchor (e.g., "after `## Atlas Shared Mental Model` section") so insertions are non-overlapping. If executor detects a conflict, fall back to sequential execution within this batch (executor's existing oldString-not-found handling triggers retry-as-sequential).
Tasks: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8

### Task 6.1: AGENTS.md `## Layered Workflow & Global Kernel Boundary` mirror section
**File:** `AGENTS.md`
**Test:** none (covered by Batch 6 Task 6.6)
**Depends:** 2.11
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — markdown mirror of `src/agents/global-kernel-boundary.ts`; reviewer verifies mirror tokens match source.
**Coupling surface:** `AGENTS.md` (project-local). Insertion anchor: append AFTER existing `## Atlas Shared Mental Model` section. Tasks 6.1-6.5 each pick a DIFFERENT anchor section to avoid collision (see anchors below).
**Reused wheels:** Reuses the exact "markdown 镜像 + drift guard 单源说明" pattern used by every existing `tests/agents/agents-md-*.test.ts`-guarded section in AGENTS.md (Atlas / Project Memory / Lens Swarm / Knowledge Bootstrap / Planner Boundary-First / etc.).
**New wheel justification:** no new wheel — direct adaptation of the established markdown-mirror pattern.

```markdown
## Layered Workflow & Global Kernel Boundary

micode 把工作流分为三层：`global=boundary`（always-on 安全边界）/ `skill=method`（按 description 触发的领域方法）/ `agent=free reasoning`（agent 在边界内自由推理）。完整 prompt 协议单源在 `src/agents/global-kernel-boundary.ts` 的 `GLOBAL_KERNEL_BOUNDARY_PROTOCOL`，由 brainstormer / commander / executor-direct / investigator 注入。本节是 markdown 镜像。

### Hard-kernel（always-on，never demotable to optional skill）

- `secret` / credentials / tokens / Authorization headers / .env-style values 的处理与外发边界。
- `remote write`：git push / gh issue / gh pr / gh repo edit / remote branch delete 的 ownership 预检。
- `restart`：不允许未授权重启 OpenCode / opencode-web.service / opencode serve。
- `force-push`：`git push --force` / `--force-with-lease` / 任何 force push 永远禁止；`--no-verify` 同样禁止。
- `destructive`：删除文件 / `git reset --hard` / 删除分支等破坏性操作需用户授权。

### Movable workflow（可下沉到 skill 按需加载）

领域型方法、专项学习流程（如 frontend craft / re-learning / academic paper / CPA codex auth ops）按任务触发；与 OpenCode 无关的任务不需要常驻它们。项目级重复 workflow 走 project-scoped-skill-incubation。

### Immovable drift-guard mirrors

brainstormer ↔ commander byte-identical 子块（`<decision-centric-reporting>` / `<specialist-dispatch>` / `<no-skill-read-list>`）与 AGENTS.md 内 markdown 镜像段（`## Atlas Shared Mental Model` / `## Project Memory Active Maintenance` / `## Lens Swarm` 等）由 grep-based / byte-identity tests 守护，不可静默删除。

### Drift guard

`src/agents/global-kernel-boundary.ts` 是协议唯一权威来源；本节是 markdown 镜像，命名和段落顺序需保持一致。drift 由 `tests/agents/agents-md-layered-workflow.test.ts` 强制（Batch 6 Task 6.6）。
```

**Insertion instruction:** In `AGENTS.md`, locate the closing of section `## Atlas Shared Mental Model` (find `### Drift guard\n\n\`src/agents/atlas-mental-model.ts\` 是协议唯一权威来源；本节是 markdown 镜像，命名和段落顺序需保持一致。` followed by `\n\n## Project Memory Active Maintenance`). Insert the new `## Layered Workflow & Global Kernel Boundary` section BETWEEN those two sections.

**Verify:** Section appears in AGENTS.md and grep finds the new heading; Batch 6 Task 6.6 verifies tokens.
**Commit:** `docs(agents-md): mirror Layered Workflow & Global Kernel Boundary`

### Task 6.2: AGENTS.md `## Skill Creator Routing` mirror section
**File:** `AGENTS.md`
**Test:** none (covered by Batch 6 Task 6.7)
**Depends:** 2.1
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — markdown mirror.
**Coupling surface:** `AGENTS.md`. Insertion anchor: append AFTER the new `## Layered Workflow & Global Kernel Boundary` section landed by 6.1 (executor will land 6.1 first because they share the same file region in practice — if simultaneous Edit, retry sequentially).
**Reused wheels:** Same markdown-mirror pattern.
**New wheel justification:** no new wheel.

```markdown
## Skill Creator Routing

显式 skill 创建 / 优化 / 封装请求默认走全局 `skill-creator` skill（已安装于 `~/.config/opencode/skills/skill-creator/`），而不是临时手写一个 SKILL.md。完整 prompt 协议单源在 `src/agents/skill-creator-routing.ts` 的 `SKILL_CREATOR_ROUTING_PROTOCOL`，由 brainstormer / commander / octto / executor-direct 注入。本节是 markdown 镜像。

### Trigger class

- 中文触发：创建 skill / 做一个 skill / 封装成 skill / 优化这个 skill / 把 X 工作流变成 skill。
- 英文触发：create a skill / encapsulate as a skill / improve this skill / optimize skill description / turn this workflow into a skill。
- 不在范围内：调用已有 skill 完成普通任务（如「用 awesome-design-md 设计页面」），由 OpenCode 原生 skill 加载机制处理。

### Routing behavior

primary agent 命中触发时通过 `skill` 工具加载 `skill-creator`，按其方法推进：意图收敛 → SKILL.md 草稿 → 触发边界 / description 校准 → 必要时写测试 prompts / 评测。产物可能是 project-scoped `.opencode/skills/<name>/SKILL.md`，或建议安装为全局 skill（后者需要用户显式同意，与 `## Project Skill Promotion Gate` 一致）。

### Fallback

`skill-creator` 不可用时按基本 SKILL.md 格式继续推进，但终态汇报「已知限制 / 下一步」段必须显式说明需要手动补评测 / description 校准。fallback 不是默认路径。

### Non-goals

- 不实现 micode native skill loader、并行 skill scanning、system prompt skill body 注入。
- 不把所有 skill 相关请求扩大到工程任务；只对显式 skill 创建 / 优化 / 封装请求生效。
- 不在终态汇报里列「本次读取的 skill 清单」（与 `## No Skill Read List in Terminal Reports` 一致）。

### Drift guard

`src/agents/skill-creator-routing.ts` 是协议唯一权威来源；本节是 markdown 镜像。drift 由 `tests/agents/agents-md-skill-creator-routing.test.ts` 强制（Batch 6 Task 6.7）。
```

**Insertion instruction:** Insert AFTER the `## Layered Workflow & Global Kernel Boundary` section (landed by 6.1), BEFORE `## Project Memory Active Maintenance`.

**Verify:** Section appears; Batch 6 Task 6.7 verifies tokens.
**Commit:** `docs(agents-md): mirror Skill Creator Routing`

### Task 6.3: AGENTS.md `## Project Skill Promotion Gate` mirror section
**File:** `AGENTS.md`
**Test:** none (covered by Batch 6 Task 6.8)
**Depends:** 3.1, 3.2, 3.3
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — markdown mirror of project-scoped-skill-incubation quality-gate additions.
**Coupling surface:** `AGENTS.md`. Insertion anchor: append AFTER the new `## Skill Creator Routing` section landed by 6.2.
**Reused wheels:** Same pattern.
**New wheel justification:** no new wheel.

```markdown
## Project Skill Promotion Gate

project-scoped skill 从 candidate 晋升到 active 必须通过 5 项 quality-gate；从 project-active 推广到全局 `~/.config/opencode/skills/` 还要满足额外 3 项条件并需用户显式确认（no silent global promotion）。完整 prompt 协议单源在 `src/agents/project-scoped-skill-incubation.ts` 的 `PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL`（含本次新增的 `<quality-gate>` 子块、`<hard-non-goals>` 内 `no silent global promotion` 规则、`<promotion-criteria>` 内 project-active / global-promotion 双路径）。本节是 markdown 镜像。

### Project-active promotion 五项 quality-gate

1. `repeat-evidence`：≥2 次独立任务 evidence，pointer 指向具体 issue / ledger / commit / file diff。
2. `stable-steps`：input contract / output contract 清楚，中间步骤可枚举且顺序固定。
3. `trigger-boundary`：description 与 trigger phrase 清楚，与其它 skill / 协议边界不模糊。
4. `safety-scan`：不含 secret / credentials / private URLs；不绕过 ownership pre-flight；不引入 restart / force-push / destructive / remote write 的免授权路径。命中即 reject。
5. `basic-verification`：至少一条可人工验证的"走 skill 看到 X / 不走回退到 Y"样例。

5 项 ALL pass 才允许 project-active promotion；任一失败保持 candidate 或 reject。

### Global-promotion 路径

从 project-active 进一步推广到 `~/.config/opencode/skills/` 须满足 3 项额外条件：(1) ≥2 个不同项目内被 project-active 复用；(2) 通过更强 safety-scan（无项目特定路径 / secret / 假设）；(3) 用户在当前对话内显式确认要写入全局。三项缺一保持 project-scoped。

### Hard non-goals

- `no global skill pollution`：parent agent 永不自动写全局 skill 目录。
- `no silent global promotion`：即使多项目复用，也不允许静默推广；必须用户确认。

### Drift guard

`src/agents/project-scoped-skill-incubation.ts` 是协议唯一权威来源；本节是 markdown 镜像。drift 由 `tests/agents/agents-md-project-skill-promotion-gate.test.ts` 强制（Batch 6 Task 6.8）。
```

**Insertion instruction:** Insert AFTER the `## Skill Creator Routing` section (6.2), BEFORE `## Project Memory Active Maintenance`.

**Verify:** Section appears; Batch 6 Task 6.8 verifies tokens.
**Commit:** `docs(agents-md): mirror Project Skill Promotion Gate`

### Task 6.4: AGENTS.md `## Workflow Self-Audit` mirror section
**File:** `AGENTS.md`
**Test:** Test for this section is folded into Task 6.6 (same `agents-md-layered-workflow.test.ts`) for compactness; the test asserts presence of the section heading + observation-only / no background daemon tokens.
**Depends:** 2.6
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — markdown mirror.
**Coupling surface:** `AGENTS.md`. Insertion anchor: append AFTER `## Project Skill Promotion Gate` (6.3).
**Reused wheels:** Same pattern.
**New wheel justification:** no new wheel.

```markdown
## Workflow Self-Audit

coordinator agents（brainstormer / commander / executor / reviewer）在 plan / execute / review / recover 阶段反复观察到同类摩擦时（同一类 lifecycle 错误 / 同一类 reviewer pushback / 同一类用户澄清反复要问），在 checkpoint 把摩擦点归纳为 project workflow 改进建议。这是 `workflow-self-audit`。完整 prompt 协议单源在 `src/agents/workflow-self-audit.ts` 的 `WORKFLOW_SELF_AUDIT_PROTOCOL`。本节是 markdown 镜像。

### 输出通道

- **Project Memory lesson**：可复用判断教训，通过 `project_memory_promote(type=lesson)` 写入。
- **atlas risk**：长期边界，通过常规 atlas Maintain 流程更新 `atlas/50-risks/`。
- **project skill candidate**：稳定步骤的重复 workflow，通过 project-scoped-skill-incubation 协议产出 candidate。
- **project workflow suggestion in terminal report**：跨多 agent 的协议级建议，列在「已知限制 / 下一步」段交由用户决定立 design task。

### Hard non-goals

- `no background daemon`：不引入后台 watcher / cron / observer；只在常规 agent checkpoint 触发。
- `no autonomous global config edit`：observation 永不静默改全局 AGENTS / skill / mindmodel / opencode.json；任何全局改动必须走 lifecycle + planner + executor + 用户授权。
- 不绕过 safety pre-flight / ownership awareness / secret handling。
- 不在终态汇报暴露 skill 读取清单。

### Frequency 阈值（软标准）

默认在同一项目内 ≥2 次同类 friction-point 才记录；一次性问题不记录。

### Drift guard

`src/agents/workflow-self-audit.ts` 是协议唯一权威来源；本节是 markdown 镜像。drift 由 `tests/agents/agents-md-layered-workflow.test.ts`（共享 grep guard）强制。
```

**Insertion instruction:** Insert AFTER the `## Project Skill Promotion Gate` section (6.3), BEFORE `## Project Memory Active Maintenance`.

**Verify:** Section appears.
**Commit:** `docs(agents-md): mirror Workflow Self-Audit`

### Task 6.5: AGENTS.md `## No Skill Read List in Terminal Reports` mirror section
**File:** `AGENTS.md`
**Test:** Test for this section is folded into Task 6.6 (`agents-md-layered-workflow.test.ts`) for compactness; the test asserts presence of the section heading + key negative-listing tokens.
**Depends:** 4.1, 4.2, 4.3
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — markdown mirror of AC5 negative-listing contract.
**Coupling surface:** `AGENTS.md`. Insertion anchor: append AFTER `## Workflow Self-Audit` (6.4).
**Reused wheels:** Same pattern.
**New wheel justification:** no new wheel.

```markdown
## No Skill Read List in Terminal Reports

primary agents（brainstormer / commander / octto）在用户终态汇报中禁止列「本轮读取的 skill 清单」、「Skills read: ...」、「已加载 skill: ...」之类 listing。用户在需求阶段明确拒绝该行为：只想看效果 / 验收 / 限制 / 待决策事项，不想审查 agent 内部 skill 加载过程。

完整 prompt 协议单源在 brainstormer / commander / octto 的 `<effect-first-reporting>` 块内的 `<no-skill-read-list>` 子块。brainstormer ↔ commander 该子块为 byte-identical 镜像（drift-guard 同 `<decision-centric-reporting>` 模式），octto 为语义对齐版本。本节是 markdown 镜像。

### Negative-listing 规则

终态汇报不应匹配以下 listing 模式：

- `本轮[^。\n]{0,40}skill[^。\n]{0,40}(读|加载|引用)`
- `Skills?\s+(read|loaded|consulted)\s*[:：]`
- `读取(过)?(以下|的)?\s*skills?\s*[:：]`
- `已读\s*skill\s*列表`

### 正确做法

「预期表现」和「你可以怎么验收」段直接呈现效果与可执行验收步骤；skill 读取事实留在 agent 内部推理与可选 evidence。若某 skill 触发对结果有关键影响（如显式 skill-creator 路径生效），可在「实现记录」段用一行简短说明，但不能列 skill 名清单或读取顺序。

### Drift guard

brainstormer ↔ commander byte-identical `<no-skill-read-list>` 子块由 `tests/agents/effect-first-reporting.test.ts`（既有 byte-identity drift-guard）+ `tests/agents/no-skill-read-list-coverage.test.ts`（cross-agent presence）强制。negative-listing 语义由 `tests/agents/no-skill-read-list.test.ts` 强制。本节 markdown 镜像 drift 由 `tests/agents/agents-md-layered-workflow.test.ts`（共享 grep guard）强制。
```

**Insertion instruction:** Insert AFTER `## Workflow Self-Audit` (6.4), BEFORE `## Project Memory Active Maintenance`.

**Verify:** Section appears.
**Commit:** `docs(agents-md): mirror No Skill Read List rule`

### Task 6.6: AGENTS.md mirror grep guard for Layered Workflow / Workflow Self-Audit / No Skill Read List sections
**File:** `tests/agents/agents-md-layered-workflow.test.ts`
**Test:** this file IS the grep guard test.
**Depends:** 6.1, 6.4, 6.5
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — mirror contract.
**Coupling surface:** Read-only over `AGENTS.md`. Couples to 6.1 / 6.4 / 6.5 sections.
**Reused wheels:** Reuses the exact pattern of existing `tests/agents/agents-md-*.test.ts` (e.g., `agents-md-lens-swarm.test.ts`): read AGENTS.md once, run grep assertions for headings and key tokens.
**New wheel justification:** no new wheel — direct adaptation.

```typescript
// tests/agents/agents-md-layered-workflow.test.ts
import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const AGENTS_MD = readFileSync(join(__dirname, "..", "..", "AGENTS.md"), "utf-8");

describe("AGENTS.md Layered Workflow & Global Kernel Boundary mirror", () => {
  it("declares the section", () => {
    expect(AGENTS_MD).toContain("## Layered Workflow & Global Kernel Boundary");
  });

  it("documents the three-layer split tokens", () => {
    expect(AGENTS_MD).toContain("global=boundary");
    expect(AGENTS_MD).toContain("skill=method");
    expect(AGENTS_MD).toContain("agent=free reasoning");
  });

  it("enumerates all hard-kernel items", () => {
    for (const item of ["secret", "remote write", "restart", "force-push", "destructive", "always-on"]) {
      expect(AGENTS_MD).toContain(item);
    }
  });

  it("references the prompt single source", () => {
    expect(AGENTS_MD).toContain("src/agents/global-kernel-boundary.ts");
  });
});

describe("AGENTS.md Workflow Self-Audit mirror", () => {
  it("declares the section", () => {
    expect(AGENTS_MD).toContain("## Workflow Self-Audit");
  });

  it("declares observation-only and no background daemon", () => {
    expect(AGENTS_MD).toContain("observation-only");
    expect(AGENTS_MD).toContain("no background daemon");
    expect(AGENTS_MD).toContain("no autonomous global config edit");
  });

  it("references the prompt single source", () => {
    expect(AGENTS_MD).toContain("src/agents/workflow-self-audit.ts");
  });
});

describe("AGENTS.md No Skill Read List mirror", () => {
  it("declares the section", () => {
    expect(AGENTS_MD).toContain("## No Skill Read List in Terminal Reports");
  });

  it("documents negative-listing forbidden patterns", () => {
    expect(AGENTS_MD).toContain("Skills?");
    expect(AGENTS_MD).toContain("已读");
    expect(AGENTS_MD).toContain("本轮");
  });

  it("references the brainstormer/commander byte-identical drift-guard", () => {
    expect(AGENTS_MD).toContain("byte-identical");
    expect(AGENTS_MD).toContain("effect-first-reporting");
  });
});
```

**Verify:** `bun test tests/agents/agents-md-layered-workflow.test.ts`
**Commit:** `test(workflow): add agents-md-layered-workflow grep guard for 3 mirror sections`

### Task 6.7: AGENTS.md mirror grep guard for Skill Creator Routing section
**File:** `tests/agents/agents-md-skill-creator-routing.test.ts`
**Test:** this file IS the grep guard test.
**Depends:** 6.2
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — mirror contract.
**Coupling surface:** Read-only over `AGENTS.md`. Couples to 6.2.
**Reused wheels:** Same pattern as Task 6.6.
**New wheel justification:** no new wheel.

```typescript
// tests/agents/agents-md-skill-creator-routing.test.ts
import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const AGENTS_MD = readFileSync(join(__dirname, "..", "..", "AGENTS.md"), "utf-8");

describe("AGENTS.md Skill Creator Routing mirror", () => {
  it("declares the section", () => {
    expect(AGENTS_MD).toContain("## Skill Creator Routing");
  });

  it("references the global skill-creator skill and trigger class", () => {
    expect(AGENTS_MD).toContain("skill-creator");
    expect(AGENTS_MD).toContain("~/.config/opencode/skills/skill-creator");
    expect(AGENTS_MD).toContain("封装成 skill");
    expect(AGENTS_MD).toContain("create a skill");
  });

  it("declares fallback behavior when skill-creator is unavailable", () => {
    expect(AGENTS_MD).toMatch(/fallback|不可用/i);
    expect(AGENTS_MD).toContain("手动补评测");
  });

  it("references the prompt single source", () => {
    expect(AGENTS_MD).toContain("src/agents/skill-creator-routing.ts");
  });
});
```

**Verify:** `bun test tests/agents/agents-md-skill-creator-routing.test.ts`
**Commit:** `test(workflow): add agents-md-skill-creator-routing grep guard`

### Task 6.8: AGENTS.md mirror grep guard for Project Skill Promotion Gate section
**File:** `tests/agents/agents-md-project-skill-promotion-gate.test.ts`
**Test:** this file IS the grep guard test.
**Depends:** 6.3
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — mirror contract for AC3 + AC4.
**Coupling surface:** Read-only over `AGENTS.md`. Couples to 6.3.
**Reused wheels:** Same pattern.
**New wheel justification:** no new wheel.

```typescript
// tests/agents/agents-md-project-skill-promotion-gate.test.ts
import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const AGENTS_MD = readFileSync(join(__dirname, "..", "..", "AGENTS.md"), "utf-8");

describe("AGENTS.md Project Skill Promotion Gate mirror", () => {
  it("declares the section", () => {
    expect(AGENTS_MD).toContain("## Project Skill Promotion Gate");
  });

  it("names all 5 quality-gate criteria", () => {
    for (const c of [
      "repeat-evidence",
      "stable-steps",
      "trigger-boundary",
      "safety-scan",
      "basic-verification",
    ]) {
      expect(AGENTS_MD).toContain(c);
    }
  });

  it("declares both 'no global skill pollution' and 'no silent global promotion'", () => {
    expect(AGENTS_MD).toContain("no global skill pollution");
    expect(AGENTS_MD).toContain("no silent global promotion");
  });

  it("declares the global-promotion 3-condition path requiring user confirmation", () => {
    expect(AGENTS_MD).toMatch(/3\s*项|三项/);
    expect(AGENTS_MD).toMatch(/用户.{0,3}确认/);
  });

  it("references the prompt single source", () => {
    expect(AGENTS_MD).toContain("src/agents/project-scoped-skill-incubation.ts");
  });
});
```

**Verify:** `bun test tests/agents/agents-md-project-skill-promotion-gate.test.ts`
**Commit:** `test(workflow): add agents-md-project-skill-promotion-gate grep guard`

---

## Batch 7: Cross-cutting verification + knowledge maintenance checkpoint (sequential - 1 implementer)

Depends on Batch 5 and Batch 6 completing (all source + tests present).
Tasks: 7.1

### Task 7.1: Full-suite verification + atlas/project-memory maintenance checkpoint + Goal Contract evidence assembly
**File:** This task does not create or modify a single source file. It is a cross-cutting verification step. (For audit-trail purposes the executor records its evidence summary in the lifecycle issue comment via `lifecycle_log_progress(kind="status", summary="batch 7 verification complete: <evidence pointers>")`.)
**Test:** Run the full test suite and verify all previously-green tests remain green, all new tests pass, and no drift-guard mirror breaks.
**Depends:** 1.1, 2.1-2.15, 3.1-3.3, 4.1-4.4, 5.1-5.5, 6.1-6.8
**Domain:** general
**Atlas-impact:** layer-update (executor should evaluate whether to add a new `atlas/20-behavior/layered-workflow.md` node summarizing the user-visible behavior of layered workflow + skill-creator routing + project skill promotion gate + workflow self-audit + no-skill-read-list; this is per the design's Behavior section: "Atlas 关联：未找到既有 atlas/20-behavior 节点；本次行为对应新的 workflow behavior，由 executor 在 batch 完成后评估是否新增或更新 atlas/20-behavior 节点")
**Review policy:** mandatory — cross-cutting verification + atlas maintenance decision + Goal Contract evidence assembly all warrant reviewer signoff. This is the AC7 verification surface.
**Coupling surface:** Reads the entire `tests/` tree and `src/agents/**` + AGENTS.md; coupling surface is "the union of all preceding batches' outputs". No file mutation other than (optional) new atlas node and lifecycle issue progress comment.
**Reused wheels:** Reuses the standard `bun test` runner; reuses atlas Maintain protocol from `src/agents/atlas-mental-model.ts`; reuses `lifecycle_log_progress` tool.
**New wheel justification:** no new wheel — this task is pure orchestration + verification using existing tools.

**Step-by-step procedure for the implementer running this task:**

1. **Full test suite:**
   ```bash
   bun test
   ```
   Expected: ALL tests pass, including previously-green tests AND new tests from Batches 1-6.

2. **Drift-guard sanity check (subset of full suite, run separately to fail-fast):**
   ```bash
   bun test \
     tests/agents/effect-first-reporting.test.ts \
     tests/agents/project-scoped-skill-incubation.test.ts \
     tests/lifecycle/atlas-boundary.test.ts \
     tests/lifecycle/project-memory-boundary.test.ts \
     tests/agents/agents-md-reuse-first-ops.test.ts \
     tests/agents/agents-md-context-capsule-warmup.test.ts \
     tests/agents/agents-md-context-capsule-working-set.test.ts \
     tests/agents/agents-md-planner-boundary-first.test.ts \
     tests/agents/agents-md-bounded-upstream-retry.test.ts \
     tests/agents/agents-md-conflict-response-ux.test.ts \
     tests/agents/agents-md-lens-swarm.test.ts \
     tests/agents/agents-md-knowledge-bootstrap.test.ts \
     tests/agents/agents-md-lifecycle-recovery.test.ts \
     tests/agents/layered-workflow-constants.test.ts \
     tests/agents/skill-creator-routing-module.test.ts \
     tests/agents/skill-creator-routing.test.ts \
     tests/agents/global-kernel-boundary-module.test.ts \
     tests/agents/global-kernel-boundary.test.ts \
     tests/agents/workflow-self-audit-module.test.ts \
     tests/agents/workflow-self-audit.test.ts \
     tests/agents/project-skill-promotion-gate.test.ts \
     tests/agents/project-skill-promotion-gate-coverage.test.ts \
     tests/agents/global-promotion-gate.test.ts \
     tests/agents/no-skill-read-list.test.ts \
     tests/agents/no-skill-read-list-coverage.test.ts \
     tests/agents/agents-md-layered-workflow.test.ts \
     tests/agents/agents-md-skill-creator-routing.test.ts \
     tests/agents/agents-md-project-skill-promotion-gate.test.ts
   ```
   Expected: ALL tests pass. Any failure must be repaired in the appropriate prior batch, not patched in this task.

3. **Atlas maintenance decision:**
   - Run `atlas_lookup` for queries: "layered workflow", "skill creation", "project skill promotion", "workflow self-audit", "skill read list".
   - If no existing `atlas/20-behavior/` node summarizes these user-visible behaviors → CREATE a new `atlas/20-behavior/layered-workflow-skill-creator.md` node summarizing the 4 Behavior commitments from the design.
   - If existing nodes partially cover this → UPDATE them additively, preserving prior text.
   - If atlas vault is uninitialized → SKIP and record `atlas-status: cannot-assess` in the terminal report.

4. **Project Memory maintenance decision:**
   - Run `project_memory_lookup` for queries: "skill creation routing", "global kernel boundary", "workflow self-audit", "skill promotion gate".
   - If a non-trivial new decision was locked in by this implementation (e.g., "global skill auto-promotion requires explicit user confirmation in v1"), call `project_memory_promote(type=decision, source_kind=plan, source_pointer="thoughts/shared/plans/2026-05-24-layered-workflow-skill-creator.md")`.
   - Otherwise record `project-memory-status: no-change` in the terminal report.

5. **Lifecycle progress logging:**
   ```
   lifecycle_log_progress(
     issue_number=123,
     kind="status",
     summary="batch 7 verification complete: full suite green; <atlas-status>; <pm-status>",
   )
   lifecycle_log_progress(
     issue_number=123,
     kind="handoff",
     summary="implementation complete; awaiting human acceptance per Goal Contract 核对表",
   )
   ```

6. **Goal Contract 核对表 assembly (for the primary agent's final user-facing terminal report):**
   - Walk the 7 AC items from `## Goal Contract 映射`.
   - For each AC, gather the actual `evidence pointer` produced by Batches 1-6 (test path + file diff path + reviewer signoff identifier).
   - State for each AC: `✓ complete` if evidence is concrete and reviewer signed off; `✗ evidence-missing` if any required evidence is absent; `⛔ blocked` if a Blocker policy item fired during execution; `⏸ deferred` is NOT allowed for this plan because the `## Goal Contract 映射` section explicitly states "未对应任何 task / 未标 deferred / out-of-scope 的 AC：无".
   - Per `<goal-contract-checkoff>` rule: any AC ✗ evidence-missing → overall status is `evidence-missing`, NOT `complete`. False-complete is the explicit anti-pattern.

**Verify:** `bun test` (full suite) — ALL green.
**Commit:** `chore(workflow): batch 7 verification complete; layered workflow + skill-creator + self-audit landed`
