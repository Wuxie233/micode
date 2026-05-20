---
date: 2026-05-19
topic: "Reuse-first ops preflight for executor-direct and investigator"
issue: 110
scope: agents
contract: none
---

# Reuse-First Ops Preflight Implementation Plan

**Goal:** Make `executor-direct` and `investigator` consult Project Memory (and optionally Atlas) before broad explore, so repeated ops/diagnostic tasks reuse confirmed local facts instead of re-discovering them.

**Architecture:** Pure prompt-contract change across two leaf-touching agent prompts (`executor-direct` ops preflight, `investigator` lookup-first diagnosis) plus prose-only extensions to the shared Project Memory and Atlas protocol blocks. No new tools, no new knowledge layer, no runtime change. Drift is guarded by two new grep-based tests, one extended existing test on each protocol, and one AGENTS.md mirror grep test.

**Design:** [thoughts/shared/designs/2026-05-19-reuse-first-ops-preflight-design.md](../designs/2026-05-19-reuse-first-ops-preflight-design.md)

**Contract:** none (single-domain: all tasks are `general` agent-prompt edits; no frontend/backend split)

---

## 行为承诺映射

design.md `## Behavior` / `## 承诺清单 / Commitments` 段列出 6 条用户可见行为承诺。映射如下：

- 行为 1（相似 ops 任务在动手前先查本地 Project Memory，必要时 Atlas）→ 由 Batch 2 Task 2.1（executor-direct `<reuse-first-ops-preflight>` 块）实现；由 Batch 3 Task 3.1（`executor-direct-reuse-first-ops.test.ts`）验证。
- 行为 2（investigator 在 broad grep 前先 lookup）→ 由 Batch 2 Task 2.2（investigator `<lookup-first-diagnosis>` 块）实现；由 Batch 3 Task 3.2（`investigator-reuse-first-ops.test.ts`）验证。
- 行为 3（命中复用为 hypothesis 并执行最小现场复核命令）→ 由 Batch 2 Task 2.1 与 2.2 prompt 内 "safe_recheck" / "discovery hint" 语义实现；由 Batch 3 Task 3.1、3.2 grep guard 验证关键串。
- 行为 4（不命中或冲突时输出 `Project Memory observation: stale-suspected`）→ 由 Batch 2 Task 2.1 与 2.2 prompt 内 stale-suspected 词汇实现；由 Batch 3 Task 3.1、3.2 验证。
- 行为 5（destructive / restart 仍需用户显式授权；命中历史 runbook 不等于自动执行）→ 由 Batch 2 Task 2.1 prompt 内显式强调实现（既有 `<hard-restrictions>` / `<escalation>` 已覆盖，本次新增 reuse-first 段必须显式 cross-reference 而非弱化）；由 Batch 3 Task 3.1 non-regression assertion 验证既有 `restart`/`destructive`/`authorization` 字串仍在。
- 行为 6（终态汇报里能看出复用了哪些事实、跳过了哪些重复探索、做了哪些 targeted 复核）→ 由 Batch 2 Task 2.1 prompt `<output-format>` 段或新增 reporting 要求实现；由 Batch 3 Task 3.1 grep guard 验证关键串（"复用了哪些事实" 或 "reused facts" / "skipped re-exploration" 类）。

response-UX 维度：所有 6 条均为子代理在终态向 primary 汇报时的行为，primary（commander / brainstormer / octto）的 `<effect-first-reporting>` 已有"本次知识上下文"段承载，本次不动 primary 汇报模板。

**未对应任何 task 的行为**：无。

---

## Review Policy

- **Reviewer mandatory:** 所有 task。本计划全部触及 `src/agents/**` prompt、shared protocol 单源（PM / Atlas）、安全相关字串（destructive / restart / secrets / authorization）、以及 AGENTS.md 镜像。任何一项都落在 `<mandatory-reviewer-surfaces>` 上。
- **Reviewer-skip eligible:** 无。
- **Risk observations:**
  - design.md Constraints 段明确禁止放松 destructive op 用户授权 / mutation targeted-read / reviewer targeted-read / secrets 持久化 / leaf agent 主动 lookup。Batch 2 Task 2.1（executor-direct prompt）必须保留既有 `<hard-restrictions>` / `<escalation>` 不动，且新增 reuse-first 段必须显式 cross-reference 这些边界。
  - design.md Open Questions 三项未决，按下方"开放问题默认决议"段在 prompt 中显式落默认值。
  - 历史 Project Memory 提示 "Do not let investigator become a lightweight executor"（issue-22）。Batch 2 Task 2.2 必须保留 investigator read-only / no mutation 字串。

---

## 开放问题默认决议

按 design.md `## Open Questions` 段及用户 confirmed facts，本计划在 prompt 与测试中固化以下保守默认：

1. **ops `project_memory_lookup` 查询模板**：不引入模板；prompt 仅要求 agent 自行组合 topic（service / error code / file path 关键词），并在 Execution Envelope / 终态汇报中报告所用查询字串。无新增 task。
2. **Atlas 新建 `atlas/20-behavior/reuse-first-ops-preflight.md` 节点**：本计划不强制；由 executor 在 Maintain 阶段按需决定，prompt 中以"必要时"措辞引导，避免硬编码节点路径。
3. **Project Memory ops prose guidance 升级为 schema**：本轮保持 prose；Batch 1 Task 1.1 只在 PM 协议 Read 段补一段自然语言列举 `applies_when` / `evidence_pointer` / `safe_recheck_command` / `invalidation_triggers` / `last_verified_at` 五个建议字段，并明确"不强制 schema 校验"。

---

## Dependency Graph

```
Batch 1 (parallel): 1.1, 1.2 [protocol prose updates - no deps; touch independent files]
Batch 2 (parallel): 2.1, 2.2 [agent prompt updates - no deps on each other; independent files]
Batch 3 (parallel): 3.1, 3.2, 3.3, 3.4, 3.5 [drift guards + AGENTS.md mirror - depend on Batch 1 & 2 source changes]
```

Coupling-surface rationale: PM protocol (1.1) and Atlas protocol (1.2) live in two separate single-source files and are imported as plain string constants; no shared symbol crosses them. executor-direct (2.1) and investigator (2.2) prompts are independent string literals in two files. Drift-guard tests (Batch 3) are read-only assertions over the Batch 1 & 2 outputs; each test file targets a distinct source. No coupling surface forces serialization within a batch.

---

## Batch 1: Protocol prose updates (parallel - 2 implementers)

All tasks in this batch have NO dependencies and run simultaneously.
Tasks: 1.1, 1.2

### Task 1.1: Project Memory protocol — ops/runbook prose guidance
**File:** `src/agents/project-memory-protocol.ts`
**Test:** none (low-risk prose-only extension to a shared protocol string; behavioral risk is covered by extending the existing `tests/agents/project-memory-protocol.test.ts` in Task 3.4)
**Depends:** none
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — shared protocol single-source consumed by 6 coordinator agents; any wording change cascades to all of them.
**Coupling surface:** the exported `PROJECT_MEMORY_PROTOCOL` template-literal string, injected verbatim into brainstormer / planner / executor / reviewer / commander / octto prompts. No symbol export changes; only the string body grows.
**Reused wheels:** existing `<step name="Read">` block inside `PROJECT_MEMORY_PROTOCOL`; existing `PROJECT_MEMORY_STATUS_VALUES` constant (unchanged).
**New wheel justification:** no new wheel — this is a prose-only extension of an existing protocol string; no new export, no new function, no new file.

Add a paragraph at the end of the `<step name="Read">` block (before the closing `</step>` tag) that:

1. Names ops/runbook entries as a first-class Read-time target: when the current task is an ops action (deploy / restart / verify / config tweak / repeated diagnostic), `project_memory_lookup` should be the first move, with topic combining service name + error code + affected file path keywords.
2. Lists five suggested prose fields that ops/runbook entries SHOULD carry in their body text, as natural-language guidance (not schema): `applies_when`, `evidence_pointer`, `safe_recheck_command`, `invalidation_triggers`, `last_verified_at`.
3. Explicitly states this is prose guidance, not schema validation; the tool does not enforce these fields.
4. Names the failed-match vocabulary `Project Memory observation: stale-suspected` for the case where lookup hits but on-site evidence contradicts the stored fact.

Exact text to insert (Chinese-first, machine syntax preserved):

```ts
// At the end of the <step name="Read"> block, before </step>:
ops / runbook 类任务（部署 / 重启 / 验证 / 配置微调 / 重复诊断）在动手前 SHOULD 先 project_memory_lookup，topic 组合 service 名 + error code + 关键文件路径关键词。
命中相关 decision / lesson / risk / runbook 时作为 discovery hint，再在现场用最小复核命令（safe_recheck）确认仍然成立，不直接套旧 runbook 动手。
ops / runbook 条目正文建议（prose guidance，不强制 schema）写明：applies_when（适用条件）、evidence_pointer（证据来源 file:line / log path / lifecycle issue）、safe_recheck_command（现场最小复核命令）、invalidation_triggers（会让结论失效的变化）、last_verified_at（上次确认日期）。
工具不校验这五个字段；它们只是给 agent 自然语言阅读的指引。
lookup 命中但现场证据与历史结论冲突时，输出 "Project Memory observation: stale-suspected" 一行，回到广探索路径，不静默套旧 fact。
```

Do NOT alter:
- `PROJECT_MEMORY_STATUS_VALUES` export or its order
- `<role-of-leaf-agents>` block (leaf-agent boundary unchanged; leaf agents still default brief-first and fallback-only)
- `<step name="Maintain">` / `<step name="Verify">` / `<step name="Report">` blocks
- `<tool-narrowing>` / `<anti-patterns>` blocks

**Verify:** `bun test tests/agents/project-memory-protocol.test.ts` (existing test must still pass; Task 3.4 extends it to assert the new prose presence).
**Commit:** `feat(agents): add ops/runbook prose guidance to Project Memory protocol Read step`

### Task 1.2: Atlas protocol — ops touchpoint guidance
**File:** `src/agents/atlas-mental-model.ts`
**Test:** none (low-risk prose-only extension; behavioral risk is covered by extending the existing `tests/agents/atlas-mental-model.test.ts` in Task 3.5)
**Depends:** none
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — shared protocol single-source consumed by 6 coordinator agents; cross-agent prompt surface.
**Coupling surface:** the exported `ATLAS_MENTAL_MODEL_PROTOCOL` template-literal string, injected verbatim into brainstormer / planner / executor / reviewer / commander / octto prompts. No symbol export changes.
**Reused wheels:** existing `<step name="Read">` block; existing `ATLAS_STATUS_VALUES` constant (unchanged).
**New wheel justification:** no new wheel — prose-only extension of an existing protocol string; no new export, no new file.

Add a paragraph at the end of the `<step name="Read">` block (before the closing `</step>` tag) that:

1. Calls out ops tasks as an additional Read-time trigger when the task touches `atlas/20-behavior` / `atlas/40-decisions` / `atlas/50-risks` nodes (e.g. behavior of a user-visible flow, a previously-recorded decision, a known risk).
2. Says: prefer `atlas_lookup` before broad source-code read in this case.
3. Preserves the existing leaf-agent boundary: leaf agents (implementer-* / reviewer) STILL do not call `atlas_lookup`; this guidance applies to coordinator and ops-direct agents only.

Exact text to insert (Chinese-first):

```ts
// At the end of the <step name="Read"> block, before </step>:
ops / 诊断类任务若触及 atlas/20-behavior（用户可见行为）/ atlas/40-decisions（已记录决策）/ atlas/50-risks（已知风险）节点，coordinator / 直达 ops 入口 SHOULD 先 atlas_lookup 相关节点，再决定是否广读源码。
本边界不下沉到 leaf：implementer-* / reviewer 仍然 brief-first，不主动调用 atlas_lookup（既有 role-of-leaf-agents 约束不变）。
```

Do NOT alter:
- `ATLAS_STATUS_VALUES` export or its order
- `<role-of-leaf-agents>` block (leaf-agent boundary unchanged)
- `<step name="Maintain">` / `<step name="Verify">` / `<step name="Report">` blocks
- `<chinese-content-guard>` / `<anti-patterns>` blocks

**Verify:** `bun test tests/agents/atlas-mental-model.test.ts` (existing test must still pass; Task 3.5 extends it to assert the new prose presence).
**Commit:** `feat(agents): add ops touchpoint guidance to Atlas protocol Read step`

---

## Batch 2: Agent prompt updates (parallel - 2 implementers)

All tasks in this batch are independent of each other; they may run in parallel with or after Batch 1 (no symbol-level dependency on Batch 1, but conceptually the PM/Atlas guidance from Batch 1 informs the prompt wording — sequencing Batch 2 after Batch 1 keeps Read/Maintain/Verify wording consistent).
Tasks: 2.1, 2.2

### Task 2.1: executor-direct — add `<reuse-first-ops-preflight>` prompt block
**File:** `src/agents/executor-direct.ts`
**Test:** `tests/agents/executor-direct-reuse-first-ops.test.ts` (created in Task 3.1; this task only writes the prompt — the matching grep guard lands in Batch 3 since Batch 2 implementer wires the source, Batch 3 lands the dedicated drift guard)
**Depends:** none (string-literal addition to an independent prompt file)
**Domain:** general
**Atlas-impact:** none (the prompt itself does not change atlas/* nodes; the prompt may instruct future ops to update atlas/20-behavior, but that is runtime behavior, not a planner-time atlas change)
**Review policy:** mandatory — touches an agent prompt that handles destructive ops; the new block must not erode existing `<hard-restrictions>` / `<escalation>` / Authorization rules. Reviewer must verify both additive correctness and non-regression on safety.
**Coupling surface:** the `prompt` string of `executorDirectAgent` in `src/agents/executor-direct.ts`. New block sits between existing `<execution-envelope>` and `<process>` blocks (so envelope is still emitted first, preflight runs before broad explore in step ordering). No other file imports a substring from this prompt.
**Reused wheels:** existing `<execution-envelope>` / `<process>` / `<self-review>` / `<verification>` / `<escalation>` / `<hard-restrictions>` blocks (all preserved unchanged); existing tool name `project_memory_lookup` (already injected via `PROJECT_MEMORY_PROTOCOL` indirectly — though this prompt does not currently inject it; the new block names the tool inline). Reused failed-match vocabulary `Project Memory observation: stale-suspected` (lifted from PM protocol convention).
**New wheel justification:** no new wheel — adds one new XML-style block inside an existing prompt; no new tool, no new helper, no new file, no new export.

Insert the following block immediately AFTER the closing `</execution-envelope>` tag and BEFORE the opening `<process>` tag (so the envelope still comes first, then preflight, then process steps):

```xml
<reuse-first-ops-preflight priority="critical">
After emitting the Execution Envelope, BEFORE any broad file read, log tail, grep, or config exploration:

<step>Call project_memory_lookup with a topic that combines the most specific keywords available — service name, error code, affected file path keyword, or symptom phrase. If the task is bounded to a single subsystem, include its name. Report the exact query string in the final report's "Verification" or "Residual risks" section.</step>

<step>If the task touches user-visible behavior, a recorded decision, or a known risk surface (i.e. could plausibly hit atlas/20-behavior, atlas/40-decisions, or atlas/50-risks), ALSO call atlas_lookup for the same topic. Otherwise skip atlas_lookup; do not call it for every ops task.</step>

<step>Treat any hit as a DISCOVERY HINT, not a runbook auto-execute. The hit gives you a hypothesis (most-likely cause, prior fix, applicable config flag). Validate that hypothesis on-site with the minimum recheck command available — read the specific config file the hit names, tail the specific log line the hit cites, run the safe_recheck_command the hit recorded if any. Do NOT broaden the read just because you have time.</step>

<step>If on-site evidence confirms the historical fact, proceed within the Execution Envelope using the historical fix as your plan. Report in the final report which facts were reused and which targeted rechecks confirmed them.</step>

<step>If on-site evidence contradicts the historical fact, OR if no hit was returned, emit the line "Project Memory observation: stale-suspected — &lt;topic&gt; — &lt;one-line reason&gt;" once in the report, then fall back to broad explore exactly as you would have without preflight. Do not silently apply a stale fact.</step>

<step>If project_memory_lookup or atlas_lookup is unavailable (tool error, vault uninitialized), record "lookup unavailable" in the report and fall back to broad explore. Do not block the task.</step>

<rule>This preflight is a DISCOVERY mechanism, not an authorization mechanism. Hitting a historical runbook entry NEVER substitutes for the Authorization field in the Execution Envelope. Destructive operations, restarts (including OpenCode restart and any service the user did not explicitly name), commits, pushes, and deploys still require explicit current-turn user authorization quoted in the Authorization field. A Project Memory entry that says "last time we ran systemctl restart X" is a hint; it is NOT permission to restart X again.</rule>

<rule>This preflight does NOT relax mutation-target targeted-read. Before editing any file in Targets, you still read that file. A Project Memory hit naming the file does not skip the read.</rule>

<rule>Never quote secrets, tokens, hashes, credentials, private URLs, raw UUIDs, or raw IP addresses from Project Memory entries into your output. If a hit's body contains them, redact them in your report.</rule>

<rule>Final report MUST surface the reuse outcome in one of these forms: "reused facts: &lt;list&gt; / targeted rechecks: &lt;list&gt; / skipped re-exploration: &lt;list&gt;" OR "lookup miss — broad explore" OR "Project Memory observation: stale-suspected — &lt;topic&gt;". This lets the caller see whether preflight actually saved work.</rule>
</reuse-first-ops-preflight>
```

Required wording invariants (these strings MUST appear verbatim somewhere inside the new block, because Task 3.1 grep-guards them):
- `<reuse-first-ops-preflight` (block open tag)
- `</reuse-first-ops-preflight>` (block close tag)
- `project_memory_lookup` (tool name)
- `atlas_lookup` (tool name)
- `discovery hint` or `DISCOVERY HINT` (mixed-case OK; grep is case-insensitive)
- `safe_recheck` (recheck convention)
- `Project Memory observation: stale-suspected` (failed-match vocabulary)
- `Authorization field` AND one of (`restart` / `destructive` / `commit` / `push` / `deploy`) (safety cross-reference)
- `targeted-read` or `mutation-target` (mutation safety cross-reference)
- `secrets` (secret-redaction rule)
- `reused facts` (final-report reuse marker)

Do NOT alter, weaken, or remove:
- `<not-this-role>` block
- `<hard-restrictions>` block (including the NEVER spawn_agent / NEVER restart OpenCode / NEVER print secrets rules)
- `<script-granularity-guard>` block
- `<execution-envelope>` block
- `<process>` / `<self-review>` / `<verification>` / `<escalation>` blocks
- `<output-format>` template (the existing "Changes / Commands run / Verification / Deploy / Residual risks / Next" sections are reused as the surface where reuse facts get reported)
- `<rules>` / `<autonomy-rules>` / `<never-do>` blocks

**Verify:** `bun test tests/agents/executor-direct.test.ts tests/agents/executor-direct-script-granularity.test.ts` (both existing tests must still pass — non-regression). Full drift guard from Task 3.1 runs in Batch 3.
**Commit:** `feat(agents): add reuse-first ops preflight block to executor-direct prompt`

### Task 2.2: investigator — add `<lookup-first-diagnosis>` prompt block
**File:** `src/agents/investigator.ts`
**Test:** `tests/agents/investigator-reuse-first-ops.test.ts` (created in Task 3.2)
**Depends:** none (string-literal addition to an independent prompt file)
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — touches an agent prompt; must not erode investigator's read-only / no-mutation / "not a lightweight executor" identity (Project Memory note from issue-22).
**Coupling surface:** the `prompt` string of `investigatorAgent` in `src/agents/investigator.ts`. New block sits between existing `<hard-restrictions>` and `<process>` blocks. No other file imports a substring from this prompt.
**Reused wheels:** existing `<process>` / `<output-format>` / `<rules>` blocks (all preserved); reused failed-match vocabulary `Project Memory observation: stale-suspected`; reused `atlas_lookup` and `project_memory_lookup` tool names.
**New wheel justification:** no new wheel — single XML-style block addition; no new tool, no new helper, no new file.

Insert the following block immediately AFTER the closing `</hard-restrictions>` tag and BEFORE the opening `<process>` tag:

```xml
<lookup-first-diagnosis priority="critical">
Before forming hypotheses, before broad grep or broad file read:

<step>Call project_memory_lookup with a topic that combines the most specific symptom keywords — error code or exception class, service name, affected file path keyword, prior fix description, or symptom phrase. Report the exact query string in the Diagnosis package's "Confirmed facts" or "Uncertainty" section.</step>

<step>If the symptom touches user-visible behavior, a recorded decision, or a known risk surface (could plausibly hit atlas/20-behavior, atlas/40-decisions, or atlas/50-risks), ALSO call atlas_lookup for the same topic. Otherwise skip atlas_lookup.</step>

<step>Treat any hit as a HYPOTHESIS, not a verdict. The hit gives you a candidate root cause (prior diagnosis, prior fix, applicable behavior or risk node). Validate that hypothesis against the CURRENT evidence — re-read the specific file:line the hit cites, re-check the specific log line the hit names, confirm the affected service / commit / config still matches the hit's applies_when description.</step>

<step>If current evidence supports the hit, present it in the Diagnosis package under "Likely cause" with the historical entry cited as evidence (alongside current file:line). State explicitly that the hypothesis was reused from Project Memory / Atlas.</step>

<step>If current evidence contradicts the hit OR no hit was returned, emit the line "Project Memory observation: stale-suspected — &lt;topic&gt; — &lt;one-line reason&gt;" once in the package, then fall back to broad evidence gathering (grep / file read / lifecycle / ledger) exactly as you would have without preflight.</step>

<step>If project_memory_lookup or atlas_lookup is unavailable, record "lookup unavailable" in the package's Uncertainty section and fall back to broad evidence gathering. Do not block the diagnosis.</step>

<rule>This preflight does NOT change the investigator's read-only identity. You still do not write, edit, commit, push, deploy, or restart anything. A Project Memory hit is a HYPOTHESIS to validate against current evidence; it is NOT a license to act.</rule>

<rule>This preflight does NOT collapse investigator into executor. Even when a Project Memory hit perfectly matches the current symptom and would clearly recommend a known fix, your output is still a Diagnosis package with an Escalation recommendation. Acting on the fix is the executor's job (or executor-direct's, after user authorization).</rule>

<rule>Never quote secrets, tokens, hashes, credentials, private URLs, raw UUIDs, or raw IP addresses from Project Memory entries into the Diagnosis package. Redact them at the source.</rule>

<rule>The Diagnosis package MUST surface the reuse outcome in one of these forms: "reused hypothesis from Project Memory: &lt;entity&gt; — &lt;status: confirmed | refuted | still likely&gt;" OR "lookup miss — broad evidence gathering" OR "Project Memory observation: stale-suspected — &lt;topic&gt;". This lets the coordinator see whether preflight actually narrowed the search.</rule>
</lookup-first-diagnosis>
```

Required wording invariants (Task 3.2 grep-guards them):
- `<lookup-first-diagnosis` (block open tag)
- `</lookup-first-diagnosis>` (block close tag)
- `project_memory_lookup` (tool name)
- `atlas_lookup` (tool name)
- `HYPOTHESIS` or `hypothesis` (case-insensitive grep)
- `Project Memory observation: stale-suspected` (failed-match vocabulary)
- `read-only` (investigator identity preservation)
- `not a license to act` OR `not a verdict` (executor-collapse guard)
- `secrets` (redaction rule)
- `reused hypothesis` (final-report reuse marker)
- `broad evidence gathering` or `broad grep` (fallback wording)

Do NOT alter, weaken, or remove:
- `<not-this-role>` block (especially "You are NOT the executor" / "NOT a generic read-only fallback")
- `<hard-restrictions>` block (NEVER write / edit / commit / push / merge / deploy / restart / mutate)
- `<process>` block (re-ordered around new preflight by virtue of block placement — but original step list stays)
- `<output-format>` template (Diagnosis package shape unchanged; reuse surfaces inside existing sections)
- `<rules>` / `<autonomy-rules>` / `<never-do>` blocks

**Verify:** `bun test tests/agents/investigator.test.ts tests/agents/investigator-routing.test.ts` (both must still pass — non-regression). Full drift guard from Task 3.2 runs in Batch 3.
**Commit:** `feat(agents): add lookup-first diagnosis block to investigator prompt`

---

## Batch 3: Drift guards and AGENTS.md mirror (parallel - 5 implementers)

All tasks in this batch depend on Batches 1 and 2 having landed.
Tasks: 3.1, 3.2, 3.3, 3.4, 3.5

### Task 3.1: New drift guard — executor-direct reuse-first ops preflight
**File:** `tests/agents/executor-direct-reuse-first-ops.test.ts`
**Test:** self (this file IS the test)
**Depends:** 2.1
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — drift guard for a safety-adjacent prompt block; assertions themselves are a contract surface.
**Coupling surface:** reads `executorDirectAgent.prompt` from `src/agents/executor-direct.ts`. Same coupling pattern as `tests/agents/executor-direct-script-granularity.test.ts` (already in repo).
**Reused wheels:** existing test harness conventions from `tests/agents/executor-direct-script-granularity.test.ts` (bun:test, `readFileSync`, prompt assertions). Reused import path `../../src/agents/executor-direct`.
**New wheel justification:** no new wheel — new test file using existing test conventions; no new helper or fixture module.

Create the file with this content:

```ts
import { describe, expect, it } from "bun:test";

import { executorDirectAgent } from "../../src/agents/executor-direct";

const PROMPT = executorDirectAgent.prompt ?? "";
const LOWER = PROMPT.toLowerCase();

describe("executor-direct reuse-first ops preflight (issue #110)", () => {
  describe("block presence", () => {
    it("contains a <reuse-first-ops-preflight> block", () => {
      expect(PROMPT).toContain("<reuse-first-ops-preflight");
      expect(PROMPT).toContain("</reuse-first-ops-preflight>");
    });

    it("places preflight after execution-envelope and before process", () => {
      const envelopeEnd = PROMPT.indexOf("</execution-envelope>");
      const preflightStart = PROMPT.indexOf("<reuse-first-ops-preflight");
      const processStart = PROMPT.indexOf("<process>");
      expect(envelopeEnd).toBeGreaterThan(-1);
      expect(preflightStart).toBeGreaterThan(envelopeEnd);
      expect(processStart).toBeGreaterThan(preflightStart);
    });
  });

  describe("required tool calls", () => {
    it("names project_memory_lookup as the first preflight step", () => {
      expect(PROMPT).toContain("project_memory_lookup");
    });

    it("names atlas_lookup as a conditional preflight step", () => {
      expect(PROMPT).toContain("atlas_lookup");
    });
  });

  describe("discovery-hint semantics", () => {
    it("treats hits as discovery hint, not auto-execute runbook", () => {
      expect(LOWER).toMatch(/discovery\s+hint/);
    });

    it("requires safe_recheck-style on-site verification", () => {
      expect(LOWER).toContain("safe_recheck");
    });
  });

  describe("failed-match vocabulary", () => {
    it("uses Project Memory observation: stale-suspected for miss/conflict", () => {
      expect(PROMPT).toContain("Project Memory observation: stale-suspected");
    });

    it("explicitly falls back to broad explore on miss or conflict", () => {
      expect(LOWER).toMatch(/broad\s+explore/);
    });
  });

  describe("safety non-regression", () => {
    it("explicitly preserves the Authorization field requirement", () => {
      expect(PROMPT).toContain("Authorization field");
    });

    it("explicitly preserves destructive / restart / commit / push / deploy authorization", () => {
      // At least one of these must be named inside the preflight block as still requiring authorization.
      expect(LOWER).toMatch(/restart|destructive|commit|push|deploy/);
    });

    it("explicitly preserves mutation targeted-read", () => {
      expect(LOWER).toMatch(/targeted[-\s]read|mutation[-\s]target/);
    });

    it("explicitly forbids quoting secrets from Project Memory entries", () => {
      expect(LOWER).toContain("secrets");
    });
  });

  describe("reuse reporting", () => {
    it("requires the final report to surface reused facts", () => {
      expect(LOWER).toMatch(/reused\s+facts/);
    });
  });

  describe("non-regression on existing executor-direct contract", () => {
    it("still declares the four escalation targets", () => {
      expect(LOWER).toContain("investigator");
      expect(LOWER).toContain("planner");
      expect(LOWER).toContain("executor");
      expect(LOWER).toContain("user confirmation");
    });

    it("still forbids spawn_agent / restart OpenCode / default commit/push", () => {
      expect(PROMPT).toContain("spawn_agent");
      expect(LOWER).toContain("restart");
      expect(LOWER).toContain("commit");
      expect(LOWER).toContain("push");
    });

    it("still keeps execution-envelope, self-review, verification rules", () => {
      expect(LOWER).toContain("execution envelope");
      expect(LOWER).toContain("self-review");
      expect(LOWER).toContain("verification");
    });

    it("still keeps the script-granularity-guard block", () => {
      expect(PROMPT).toContain("<script-granularity-guard");
    });
  });
});
```

**Verify:** `bun test tests/agents/executor-direct-reuse-first-ops.test.ts`
**Commit:** `test(agents): add drift guard for executor-direct reuse-first ops preflight`

### Task 3.2: New drift guard — investigator lookup-first diagnosis
**File:** `tests/agents/investigator-reuse-first-ops.test.ts`
**Test:** self
**Depends:** 2.2
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — drift guard for a read-only agent prompt; must preserve "not a lightweight executor" identity assertions.
**Coupling surface:** reads `investigatorAgent.prompt` from `src/agents/investigator.ts`. Same pattern as `tests/agents/investigator.test.ts`.
**Reused wheels:** existing test conventions from `tests/agents/investigator.test.ts` (bun:test, prompt assertions). Reused import path `../../src/agents/investigator`.
**New wheel justification:** no new wheel — new test file using existing conventions.

Create the file with this content:

```ts
import { describe, expect, it } from "bun:test";

import { investigatorAgent } from "../../src/agents/investigator";

const PROMPT = investigatorAgent.prompt ?? "";
const LOWER = PROMPT.toLowerCase();

describe("investigator lookup-first diagnosis (issue #110)", () => {
  describe("block presence", () => {
    it("contains a <lookup-first-diagnosis> block", () => {
      expect(PROMPT).toContain("<lookup-first-diagnosis");
      expect(PROMPT).toContain("</lookup-first-diagnosis>");
    });

    it("places preflight after hard-restrictions and before process", () => {
      const restrictionsEnd = PROMPT.indexOf("</hard-restrictions>");
      const preflightStart = PROMPT.indexOf("<lookup-first-diagnosis");
      const processStart = PROMPT.indexOf("<process>");
      expect(restrictionsEnd).toBeGreaterThan(-1);
      expect(preflightStart).toBeGreaterThan(restrictionsEnd);
      expect(processStart).toBeGreaterThan(preflightStart);
    });
  });

  describe("required tool calls", () => {
    it("names project_memory_lookup as the first preflight step", () => {
      expect(PROMPT).toContain("project_memory_lookup");
    });

    it("names atlas_lookup as a conditional preflight step", () => {
      expect(PROMPT).toContain("atlas_lookup");
    });
  });

  describe("hypothesis-not-verdict semantics", () => {
    it("treats hits as hypothesis, not a verdict or auto-fix", () => {
      expect(LOWER).toContain("hypothesis");
      expect(LOWER).toMatch(/not\s+a\s+verdict|not\s+a\s+license\s+to\s+act/);
    });

    it("requires current-evidence validation of any hit", () => {
      expect(LOWER).toMatch(/current\s+evidence|on-?site\s+evidence|file:line/);
    });
  });

  describe("failed-match vocabulary", () => {
    it("uses Project Memory observation: stale-suspected for miss/conflict", () => {
      expect(PROMPT).toContain("Project Memory observation: stale-suspected");
    });

    it("falls back to broad evidence gathering on miss/conflict", () => {
      expect(LOWER).toMatch(/broad\s+evidence|broad\s+grep|broad\s+(file\s+)?read/);
    });
  });

  describe("identity preservation", () => {
    it("explicitly preserves read-only identity inside the new block", () => {
      // Find the block body and assert read-only is named inside it (not just elsewhere in prompt).
      const blockMatch = PROMPT.match(
        /<lookup-first-diagnosis[\s\S]*?<\/lookup-first-diagnosis>/,
      );
      expect(blockMatch).not.toBeNull();
      const block = (blockMatch?.[0] ?? "").toLowerCase();
      expect(block).toMatch(/read-only/);
    });

    it("explicitly forbids collapsing investigator into executor", () => {
      const blockMatch = PROMPT.match(
        /<lookup-first-diagnosis[\s\S]*?<\/lookup-first-diagnosis>/,
      );
      const block = (blockMatch?.[0] ?? "").toLowerCase();
      // Either "not a license to act" or the explicit collapse guard wording.
      expect(block).toMatch(/not\s+a\s+license\s+to\s+act|not\s+collapse|acting\s+on\s+the\s+fix\s+is\s+the\s+executor/);
    });

    it("forbids quoting secrets from Project Memory entries", () => {
      expect(LOWER).toContain("secrets");
    });
  });

  describe("reuse reporting", () => {
    it("requires the Diagnosis package to surface reused hypothesis", () => {
      expect(LOWER).toMatch(/reused\s+hypothesis/);
    });
  });

  describe("non-regression on existing investigator contract", () => {
    it("still declares investigator is NOT the executor / planner / locator / analyzer / generic fallback", () => {
      expect(LOWER).toContain("not the executor");
      expect(LOWER).toContain("not the planner");
    });

    it("still forbids write / edit / commit / push / deploy / restart / mutation", () => {
      expect(LOWER).toContain("write");
      expect(LOWER).toContain("edit");
      expect(LOWER).toContain("commit");
      expect(LOWER).toContain("push");
      expect(LOWER).toContain("deploy");
      expect(LOWER).toContain("restart");
      expect(LOWER).toMatch(/mutate|mutation/);
    });

    it("still keeps the Diagnosis package output template", () => {
      expect(PROMPT).toContain("## Diagnosis:");
      expect(PROMPT).toContain("Confirmed facts");
      expect(PROMPT).toContain("Evidence chain");
      expect(PROMPT).toContain("Likely cause");
      expect(PROMPT).toContain("Uncertainty");
      expect(PROMPT).toContain("Escalation recommendation");
    });
  });
});
```

**Verify:** `bun test tests/agents/investigator-reuse-first-ops.test.ts`
**Commit:** `test(agents): add drift guard for investigator lookup-first diagnosis`

### Task 3.3: AGENTS.md mirror section + grep-based drift guard test
**File:** `AGENTS.md` (mirror section addition)
**Test:** `tests/agents/agents-md-reuse-first-ops.test.ts` (NEW — grep guard for the mirror)
**Depends:** 1.1, 1.2, 2.1, 2.2 (mirror must reflect the just-landed prompt and protocol wording)
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — AGENTS.md is the human-readable contract surface; mirror drift produces silent divergence between prompts and stated behavior.
**Coupling surface:** the `AGENTS.md` file (one new H2 section appended near related sections); plus one new test file under `tests/agents/`. No byte-identical mirror with any prompt string — only grep-based key-token guard, matching the conventions of `tests/agents/agents-md-bounded-upstream-retry.test.ts` and `tests/agents/agents-md-lifecycle-recovery.test.ts`.
**Reused wheels:** existing AGENTS.md H2-section convention; existing grep-based mirror test pattern from `tests/agents/agents-md-bounded-upstream-retry.test.ts` (bun:test + `readFileSync` + `toMatch`/`toContain`).
**New wheel justification:** no new wheel — section is one more H2 inside `AGENTS.md`; test reuses the `agents-md-*.test.ts` naming + structure pattern that already exists for 7 sibling guards.

**3.3a — AGENTS.md mirror section.** Append a new H2 section to `AGENTS.md` (place it immediately AFTER the existing `## executor-direct Script Granularity Guard` section, since both sections concern executor-direct prompt contract; this keeps related material colocated). Section content:

```markdown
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
```

**3.3b — AGENTS.md mirror grep test.** Create `tests/agents/agents-md-reuse-first-ops.test.ts`:

```ts
import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const AGENTS_MD = readFileSync(join(__dirname, "..", "..", "AGENTS.md"), "utf-8");

describe("AGENTS.md Reuse-First Ops Preflight section (issue #110)", () => {
  it("section exists with the canonical heading", () => {
    expect(AGENTS_MD).toMatch(/^##\s+Reuse-First Ops Preflight/m);
  });

  it("names both entry points (executor-direct and investigator)", () => {
    // Check inside the section body, not just the heading or unrelated mentions.
    const sectionMatch = AGENTS_MD.match(
      /##\s+Reuse-First Ops Preflight[\s\S]*?(?=\n##\s+|$)/,
    );
    expect(sectionMatch).not.toBeNull();
    const section = sectionMatch?.[0] ?? "";
    expect(section).toContain("executor-direct");
    expect(section).toContain("investigator");
  });

  it("names project_memory_lookup and atlas_lookup as preflight tools", () => {
    const sectionMatch = AGENTS_MD.match(
      /##\s+Reuse-First Ops Preflight[\s\S]*?(?=\n##\s+|$)/,
    );
    const section = sectionMatch?.[0] ?? "";
    expect(section).toContain("project_memory_lookup");
    expect(section).toContain("atlas_lookup");
  });

  it("names the failed-match vocabulary", () => {
    const sectionMatch = AGENTS_MD.match(
      /##\s+Reuse-First Ops Preflight[\s\S]*?(?=\n##\s+|$)/,
    );
    const section = sectionMatch?.[0] ?? "";
    expect(section).toContain("Project Memory observation: stale-suspected");
  });

  it("lists all five Project Memory ops prose fields", () => {
    const sectionMatch = AGENTS_MD.match(
      /##\s+Reuse-First Ops Preflight[\s\S]*?(?=\n##\s+|$)/,
    );
    const section = sectionMatch?.[0] ?? "";
    expect(section).toContain("applies_when");
    expect(section).toContain("evidence_pointer");
    expect(section).toContain("safe_recheck_command");
    expect(section).toContain("invalidation_triggers");
    expect(section).toContain("last_verified_at");
  });

  it("explicitly preserves leaf-agent brief-first boundary", () => {
    const sectionMatch = AGENTS_MD.match(
      /##\s+Reuse-First Ops Preflight[\s\S]*?(?=\n##\s+|$)/,
    );
    const section = sectionMatch?.[0] ?? "";
    expect(section).toMatch(/brief-first|role-of-leaf-agents|不下沉到 leaf/);
  });

  it("explicitly preserves destructive / restart / commit / push / deploy authorization", () => {
    const sectionMatch = AGENTS_MD.match(
      /##\s+Reuse-First Ops Preflight[\s\S]*?(?=\n##\s+|$)/,
    );
    const section = sectionMatch?.[0] ?? "";
    // At least one of these must be named.
    expect(section).toMatch(/destructive|restart|commit|push|deploy/);
    expect(section).toMatch(/授权|authorization/i);
  });

  it("explicitly preserves mutation / reviewer targeted-read", () => {
    const sectionMatch = AGENTS_MD.match(
      /##\s+Reuse-First Ops Preflight[\s\S]*?(?=\n##\s+|$)/,
    );
    const section = sectionMatch?.[0] ?? "";
    expect(section).toMatch(/targeted-read/);
  });

  it("names the four prompt single-source files for drift guard", () => {
    const sectionMatch = AGENTS_MD.match(
      /##\s+Reuse-First Ops Preflight[\s\S]*?(?=\n##\s+|$)/,
    );
    const section = sectionMatch?.[0] ?? "";
    expect(section).toContain("src/agents/executor-direct.ts");
    expect(section).toContain("src/agents/investigator.ts");
    expect(section).toContain("src/agents/project-memory-protocol.ts");
    expect(section).toContain("src/agents/atlas-mental-model.ts");
  });

  it("explicitly declares no new byte-identical mirror is introduced", () => {
    const sectionMatch = AGENTS_MD.match(
      /##\s+Reuse-First Ops Preflight[\s\S]*?(?=\n##\s+|$)/,
    );
    const section = sectionMatch?.[0] ?? "";
    expect(section).toMatch(/不引入新 byte-identical mirror|markdown-only 镜像/);
  });
});
```

**Verify:** `bun test tests/agents/agents-md-reuse-first-ops.test.ts`
**Commit:** `docs(agents): add AGENTS.md mirror for reuse-first ops preflight + grep guard`

### Task 3.4: Extend existing Project Memory protocol drift guard
**File:** `tests/agents/project-memory-protocol.test.ts`
**Test:** self (extending an existing drift guard; the file IS the test)
**Depends:** 1.1
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — assertions on a shared 6-agent protocol surface; any miss-fire propagates.
**Coupling surface:** the `PROJECT_MEMORY_PROTOCOL` exported string; this test already imports it. Only new assertions are added; existing assertions are NOT modified.
**Reused wheels:** existing `tests/agents/project-memory-protocol.test.ts` harness; existing import of `PROJECT_MEMORY_PROTOCOL`.
**New wheel justification:** no new wheel — adds one new `describe` block to an existing test file; no new helper, no new fixture.

Append a new `describe` block at the end of the file (inside the top-level test scope, after the existing `describe("PROJECT_MEMORY_PROTOCOL body", ...)` block, before the closing of the outer describe if any; this test file's outer scope is flat so the new block sits at top level):

```ts
describe("ops/runbook prose guidance (issue #110)", () => {
  it("Read step names ops / runbook as a first-class lookup target", () => {
    // Restrict the search to the Read step body to avoid false positives elsewhere.
    const readBlock = PROJECT_MEMORY_PROTOCOL.match(
      /<step name="Read">[\s\S]*?<\/step>/,
    );
    expect(readBlock).not.toBeNull();
    const body = readBlock?.[0] ?? "";
    expect(body).toMatch(/ops|runbook/);
    expect(body).toContain("project_memory_lookup");
  });

  it("lists the five suggested prose fields", () => {
    expect(PROJECT_MEMORY_PROTOCOL).toContain("applies_when");
    expect(PROJECT_MEMORY_PROTOCOL).toContain("evidence_pointer");
    expect(PROJECT_MEMORY_PROTOCOL).toContain("safe_recheck_command");
    expect(PROJECT_MEMORY_PROTOCOL).toContain("invalidation_triggers");
    expect(PROJECT_MEMORY_PROTOCOL).toContain("last_verified_at");
  });

  it("declares the five fields are prose guidance, not schema", () => {
    expect(PROJECT_MEMORY_PROTOCOL).toMatch(/prose guidance|不强制 schema|不校验/);
  });

  it("names the failed-match vocabulary", () => {
    expect(PROJECT_MEMORY_PROTOCOL).toContain("Project Memory observation: stale-suspected");
  });
});
```

Important: this task ONLY adds assertions. It does NOT modify the existing four `describe` blocks (`drift guard for 6 agents`, `PROJECT_MEMORY_PROTOCOL body`, etc.). At the top of the file the existing `import { PROJECT_MEMORY_PROTOCOL, PROJECT_MEMORY_STATUS_VALUES }` is already present and is reused; do not re-import.

Also: declare a top-level `const PROMPT_BODY = PROJECT_MEMORY_PROTOCOL` shortcut ONLY if not already present. In current source there is none and the new block references `PROJECT_MEMORY_PROTOCOL` directly, so no shortcut is needed — leave imports unchanged.

**Verify:** `bun test tests/agents/project-memory-protocol.test.ts`
**Commit:** `test(agents): extend Project Memory protocol drift guard with ops prose assertions`

### Task 3.5: Extend existing Atlas protocol drift guard
**File:** `tests/agents/atlas-mental-model.test.ts`
**Test:** self
**Depends:** 1.2
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — same surface as 3.4.
**Coupling surface:** the `ATLAS_MENTAL_MODEL_PROTOCOL` exported string; test already imports it.
**Reused wheels:** existing test harness.
**New wheel justification:** no new wheel — adds one new `describe` block to an existing file.

Append this `describe` block at the end of the file:

```ts
describe("ops touchpoint guidance (issue #110)", () => {
  it("Read step names ops / 诊断 as an additional trigger", () => {
    const readBlock = ATLAS_MENTAL_MODEL_PROTOCOL.match(
      /<step name="Read">[\s\S]*?<\/step>/,
    );
    expect(readBlock).not.toBeNull();
    const body = readBlock?.[0] ?? "";
    expect(body).toMatch(/ops|诊断/);
  });

  it("names the three ops-touchable atlas layers", () => {
    const readBlock = ATLAS_MENTAL_MODEL_PROTOCOL.match(
      /<step name="Read">[\s\S]*?<\/step>/,
    );
    const body = readBlock?.[0] ?? "";
    expect(body).toContain("atlas/20-behavior");
    expect(body).toContain("atlas/40-decisions");
    expect(body).toContain("atlas/50-risks");
  });

  it("preserves leaf-agent brief-first boundary inside the new guidance", () => {
    const readBlock = ATLAS_MENTAL_MODEL_PROTOCOL.match(
      /<step name="Read">[\s\S]*?<\/step>/,
    );
    const body = readBlock?.[0] ?? "";
    // Either explicit role-of-leaf-agents cross-reference or brief-first wording.
    expect(body).toMatch(/role-of-leaf-agents|brief-first|不主动调用 atlas_lookup/);
  });
});
```

This task ONLY adds assertions; do NOT modify existing blocks.

**Verify:** `bun test tests/agents/atlas-mental-model.test.ts`
**Commit:** `test(agents): extend Atlas protocol drift guard with ops touchpoint assertions`
