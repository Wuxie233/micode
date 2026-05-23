---
date: 2026-05-23
topic: "CodeGraph-first code exploration subagents"
issue: 122
scope: agents
contract: none
---

# CodeGraph-first Code Exploration Subagents — Implementation Plan

**Goal:** Make `codebase-locator`, `codebase-analyzer`, and `pattern-finder` prefer precise CodeGraph tools (`codegraph_search` / `codegraph_node` / `codegraph_callers` / `codegraph_callees` / `codegraph_impact`) when initialized, with safe fallback to Glob/Grep/Read and mandatory targeted-read for evidence.

**Architecture:** Introduce one shared protocol string `CODEGRAPH_SUBAGENT_PROTOCOL` (single source of truth, mirrors the existing `CONTEXT_CAPSULE_PROTOCOL` / `ATLAS_MENTAL_MODEL_PROTOCOL` pattern). The three exploration subagent prompts inject this protocol into their prompt body, so the CodeGraph-first contract, fallback rules, `codegraph_context` auxiliary-only constraint, status reporting line, and targeted-read safety line all live in exactly one place and are byte-identical across the three agents. A grep-based drift-guard test enforces injection and key tokens. Optional reinforcement of `brainstormer` / `commander` dispatch prompts adds a one-line CodeGraph-first hint when dispatching to these three subagents.

**Design:** No design file (`thoughts/shared/designs/`); design direction comes from issue body #122 + global `AGENTS.md` `## CodeGraph Usage Policy` section + lifecycle:#120 Project Memory decisions ("Prefer `codegraph_search`+`codegraph_node` for exact symbol navigation"; "Prefer `codegraph_callers`/`codegraph_callees`/`codegraph_impact` for impact/call analysis").

**Contract:** `none` (single-domain `general` plan — all tasks modify TypeScript prompt strings and add a test; no frontend/backend split).

**Plan complexity:** medium — touches agent prompts (a `<mandatory-reviewer-surfaces>` surface) and runtime behavior contract for three subagents, but no lifecycle/runtime/recovery/deploy/secret/concurrency code changes. Subagent divergence is low (one coupling surface, shared protocol). Task count small (≤7).

---

## 行为承诺映射

本任务无 `design.md`，issue body #122 列出的可视行为承诺如下（自然语言映射）：

- 行为 1（codebase-locator / codebase-analyzer / pattern-finder 在 CodeGraph 可用且项目已初始化时，主动优先使用 `codegraph_search` / `codegraph_node` / `codegraph_callers` / `codegraph_callees` / `codegraph_impact`，而不是直接 fall back 到 Glob/Grep/Read）→ 由 Batch 1 Task 1.1 定义协议，由 Batch 2 Tasks 2.1 / 2.2 / 2.3 在三个 prompt 中落地。
- 行为 2（CodeGraph 不可用、未初始化、结果不匹配、或任务不适合时，三个 subagent 都能安全 fall back 到 Glob/Grep/Read，不阻塞任务、不报告 "CodeGraph unavailable" 到用户）→ 由 Batch 1 Task 1.1 协议明文写入 "silent degrade / fail-open / no user-facing unavailable report"，由 Batch 2 Tasks 2.1 / 2.2 / 2.3 在三个 prompt 中落地。
- 行为 3（编辑 / 审查前 targeted-read 安全线不变；CodeGraph 是导航 hint，不是 evidence source）→ 由 Batch 1 Task 1.1 协议明文写入，由 Batch 2 Tasks 2.1 / 2.2 / 2.3 在三个 prompt 中保留 "Read files COMPLETELY" / "include file:line references" 等既有规则。
- 行为 4（`codegraph_context` 仅作为辅助探索，不是唯一证据；优先 `search`/`node`/`impact`/`callers`/`callees`）→ 由 Batch 1 Task 1.1 协议明文写入，由 Batch 2 Tasks 2.1 / 2.2 / 2.3 在三个 prompt 中落地。
- 行为 5（primary / coordinator 派发探索型 subagent 时，子任务 prompt 明确带上 CodeGraph-first 指令）→ 由 Batch 3 Task 3.1（brainstormer dispatch 提示）与 Task 3.2（commander dispatch 提示）落地；这是 "改进" 而非 "硬要求"，主体行为承诺已被 Batch 2 保证。
- 行为 6（drift guard 测试防止三个 subagent prompt 以后回退成 Glob/Grep-first）→ 由 Batch 2 Task 2.4 落地（grep-based drift-guard 测试）。
- 行为 7（controlled probe 验证修改后 codebase-locator / codebase-analyzer / pattern-finder 会主动使用 CodeGraph）→ 由 Batch 4 Task 4.1 落地（probe 手册：人工或后续脚本验证；本计划只产出可执行的验证步骤，不在 CI 内强制 probe，因为 CodeGraph MCP 可用性是环境相关的）。

**未对应任何 task 的行为**：无。

---

## Goal Contract 映射

本任务无 `design.md` `## Goal Contract` 段，跳过 Goal Contract 映射。

> 备注：issue body 的 Goals 已通过上方"行为承诺映射"逐条覆盖；如后续 brainstormer 阶段补充正式 Goal Contract 段，再回填本段。

---

## Review Policy

- **Reviewer mandatory:** 所有 task（agent prompt 变更属于 `<mandatory-reviewer-surfaces>` 的 "agent prompts" / "planner/executor/reviewer contracts" / "runtime behavior contract" 范围；issue body 也显式要求 reviewer mandatory）。
- **Reviewer-skip eligible:** 无。
- **Risk observations:**
  - 风险 A（prompt 变更可能误导 subagent 把 `codegraph_context` 当成唯一 evidence 来源 → 跳过 targeted read）→ 由 Task 1.1 协议明文 + Task 2.4 drift guard 守护；reviewer 必须 verify "targeted read mandatory" 措辞仍在协议中。
  - 风险 B（CodeGraph MCP 不可用时 subagent 卡死或向用户报告 "CodeGraph 不可用"）→ 由 Task 1.1 协议明文 "silent degrade / fail-open / do not surface to user" + Task 2.4 drift guard 守护；reviewer 必须 verify fallback wording 一致。
  - 风险 C（三个 subagent prompt drift 出不同 CodeGraph-first 措辞 → 行为不一致）→ 通过 Task 1.1 单源协议字符串 + Task 2.4 `toContain(CODEGRAPH_SUBAGENT_PROTOCOL)` byte-identical 注入测试守护。
  - 风险 D（未来 PR 把协议 "回退" 到 Glob/Grep-first）→ 由 Task 2.4 drift guard 检查关键 token（如 `codegraph_search`、`codegraph_node`、`Prefer precise CodeGraph tools`、`fail-open`、`auxiliary only`）守护。
  - 风险 E（brainstormer / commander 已注册的 subagent dispatch 出现 byte-identical mirror drift）→ Task 3.1 / 3.2 仅在各自 prompt 中加一条 dispatch hint；不引入新的 byte-identical mirror，drift guard 用 grep 检查关键 token。

---

## Dependency Graph

```
Batch 1 (parallel: 1 task)     : 1.1 [foundation — shared protocol module, no deps]
Batch 2 (parallel: 4 tasks)    : 2.1, 2.2, 2.3, 2.4 [inject protocol into 3 subagent prompts + drift-guard test; all depend on 1.1; mutually independent]
Batch 3 (parallel: 2 tasks)    : 3.1, 3.2 [optional dispatch reinforcement in brainstormer / commander; depend on 1.1 for token alignment; mutually independent]
Batch 4 (sequential: 1 task)   : 4.1 [verification & probe handbook; depends on Batches 1–3]
```

---

## Batch 1: Foundation (parallel - 1 implementer)

All tasks in this batch have NO dependencies and run simultaneously.
Tasks: 1.1

### Task 1.1: CodeGraph subagent protocol (single source of truth)
**File:** `src/agents/codegraph-subagent-protocol.ts`
**Test:** `tests/agents/codegraph-subagent-protocol.test.ts`
**Depends:** none
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — touches agent prompt contract (a `<mandatory-reviewer-surfaces>` surface); becomes the single source of truth for three subagent prompts.
**Coupling surface:** new module exporting `CODEGRAPH_SUBAGENT_PROTOCOL: string`, imported by `codebase-locator.ts`, `codebase-analyzer.ts`, `pattern-finder.ts`, and the drift-guard test `tests/agents/codegraph-subagent-protocol.test.ts`. No other coupling surface.
**Reused wheels:** mirrors the existing single-source-protocol pattern used by `src/agents/context-capsule-protocol.ts` (`CONTEXT_CAPSULE_PROTOCOL`) and `src/agents/atlas-mental-model.ts` (`ATLAS_MENTAL_MODEL_PROTOCOL`) — same module shape, same export convention, same template-literal injection model.
**New wheel justification:** a new exported constant string is required because the CodeGraph-first contract is a brand new shared protocol with no existing equivalent. We reuse the established protocol-module pattern (no new abstraction), but the protocol content itself is new. Justification: putting the contract inline in three subagent prompts would create three sources of truth and the exact drift this issue exists to prevent.

```typescript
// tests/agents/codegraph-subagent-protocol.test.ts
import { describe, expect, it } from "bun:test";

import { CODEGRAPH_SUBAGENT_PROTOCOL } from "@/agents/codegraph-subagent-protocol";

describe("CODEGRAPH_SUBAGENT_PROTOCOL contract", () => {
  it("declares CodeGraph-first when configured", () => {
    expect(CODEGRAPH_SUBAGENT_PROTOCOL).toContain("CodeGraph-first");
    expect(CODEGRAPH_SUBAGENT_PROTOCOL).toContain("Prefer precise CodeGraph tools");
  });

  it("names the precise CodeGraph tools to prefer", () => {
    expect(CODEGRAPH_SUBAGENT_PROTOCOL).toContain("codegraph_search");
    expect(CODEGRAPH_SUBAGENT_PROTOCOL).toContain("codegraph_node");
    expect(CODEGRAPH_SUBAGENT_PROTOCOL).toContain("codegraph_callers");
    expect(CODEGRAPH_SUBAGENT_PROTOCOL).toContain("codegraph_callees");
    expect(CODEGRAPH_SUBAGENT_PROTOCOL).toContain("codegraph_impact");
  });

  it("marks codegraph_context as auxiliary only, not sole evidence", () => {
    expect(CODEGRAPH_SUBAGENT_PROTOCOL).toContain("codegraph_context");
    expect(CODEGRAPH_SUBAGENT_PROTOCOL).toContain("auxiliary");
    expect(CODEGRAPH_SUBAGENT_PROTOCOL).toContain("not sole evidence");
  });

  it("requires safe fallback to Glob / Grep / Read", () => {
    expect(CODEGRAPH_SUBAGENT_PROTOCOL).toContain("fallback");
    expect(CODEGRAPH_SUBAGENT_PROTOCOL).toContain("Glob");
    expect(CODEGRAPH_SUBAGENT_PROTOCOL).toContain("Grep");
  });

  it("declares fail-open and silent degradation, no user-facing unavailable report", () => {
    expect(CODEGRAPH_SUBAGENT_PROTOCOL).toContain("fail-open");
    expect(CODEGRAPH_SUBAGENT_PROTOCOL).toContain("silent");
    expect(CODEGRAPH_SUBAGENT_PROTOCOL).toContain("do not surface");
  });

  it("preserves the targeted-read safety line for mutation / review evidence", () => {
    expect(CODEGRAPH_SUBAGENT_PROTOCOL).toContain("targeted read");
    expect(CODEGRAPH_SUBAGENT_PROTOCOL).toContain("evidence");
  });

  it("declares optional / opt-in and never a hard dependency", () => {
    expect(CODEGRAPH_SUBAGENT_PROTOCOL).toContain("optional");
    expect(CODEGRAPH_SUBAGENT_PROTOCOL).toContain("opt-in");
    expect(CODEGRAPH_SUBAGENT_PROTOCOL).toContain("never a hard dependency");
  });

  it("retries at most once per narrow lookup on CodeGraph failure", () => {
    expect(CODEGRAPH_SUBAGENT_PROTOCOL).toContain("at most once");
  });
});
```

```typescript
// src/agents/codegraph-subagent-protocol.ts
//
// Single source of truth for the CodeGraph-first contract used by code
// exploration subagents (codebase-locator, codebase-analyzer, pattern-finder).
//
// This module mirrors the existing single-source protocol pattern used by
// `src/agents/context-capsule-protocol.ts` and `src/agents/atlas-mental-model.ts`:
// one exported constant string is injected verbatim into the three subagent
// prompts via template literals, and a grep-based drift-guard test asserts
// both injection and the presence of critical tokens.
//
// Global policy reference: `~/.config/opencode/AGENTS.md` `## CodeGraph Usage Policy`.
// Issue: #122 (https://github.com/<owner>/micode/issues/122)

export const CODEGRAPH_SUBAGENT_PROTOCOL = `<codegraph-first-policy priority="high" description="CodeGraph-first when configured, with fail-open fallback and targeted-read safety line">
<purpose>
When the CodeGraph MCP layer is configured and the project's CodeGraph index is initialized, prefer precise CodeGraph tools for source navigation and impact / call analysis. CodeGraph is an optional accelerator: it is opt-in, never a hard dependency, and never the sole evidence source for mutation or review. Targeted reads of actual source files remain mandatory before any editing or review conclusion. This contract is the single source of truth for code exploration subagents (codebase-locator, codebase-analyzer, pattern-finder) and is intentionally aligned with the global CodeGraph Usage Policy.
</purpose>

<when-to-prefer description="Use CodeGraph-first ONLY when configured AND initialized">
<rule>Prefer precise CodeGraph tools as the FIRST navigation step when the CodeGraph MCP tools are available in the current session AND the project's CodeGraph index appears initialized (a prior \`codegraph_search\` / \`codegraph_node\` returns non-empty results, or \`codegraph_status\` indicates a populated index).</rule>
<rule>When unconfigured, uninitialized, or empty index, silently fall back to Glob / Grep / Read; do not surface "CodeGraph unavailable" or "CodeGraph not configured" to the user, and do not retry indefinitely.</rule>
<rule>Do NOT call \`codegraph init\`, \`codegraph index\`, \`codegraph sync\`, or \`codegraph uninit\` from a subagent. Index lifecycle is out of scope for these subagents.</rule>
</when-to-prefer>

<tool-preference description="Prefer precise CodeGraph tools; codegraph_context is auxiliary only">
<rule>For exact symbol navigation: prefer \`codegraph_search\` to locate a symbol by name, and \`codegraph_node\` to inspect one known symbol's signature / location / docstring.</rule>
<rule>For call relationships and impact analysis: prefer \`codegraph_callers\` (who calls X), \`codegraph_callees\` (what X calls), and \`codegraph_impact\` (impact radius of changing X).</rule>
<rule>Treat \`codegraph_context\` as auxiliary exploration for entry points and related-symbol hints. It is NOT sole evidence for implementation, review, or policy decisions; verify against actual source files via targeted reads.</rule>
<rule>When the question is already specific (one symbol, one file, one call relationship), prefer the narrow tool that matches it directly; do not broaden to \`codegraph_context\` by reflex.</rule>
</tool-preference>

<fallback description="Safe, silent, fail-open degradation">
<rule>If a CodeGraph lookup fails, times out, returns empty, or is plainly absent: degrade silently, fall back to \`grep\` / \`glob\` / \`read\`, and continue the task. CodeGraph is optional; missing CodeGraph is not an error condition.</rule>
<rule>Retry a CodeGraph lookup at most once per narrow question. After one failure, continue without it; do not create recovery loops around CodeGraph availability.</rule>
<rule>Do not block on CodeGraph. Do not report "CodeGraph unavailable" / "CodeGraph not configured" / "CodeGraph index empty" in user-facing output unless the user explicitly asked about CodeGraph itself.</rule>
<rule>If CodeGraph results clearly conflict with the source files on disk, trust the source files. Re-verify with targeted reads and proceed; treat the conflict as a stale-index signal, not a blocker.</rule>
</fallback>

<targeted-read-safety description="CodeGraph is a navigation hint, not evidence">
<rule>Targeted reads of the actual source files remain mandatory before any editing, mutation, or reviewer conclusion. CodeGraph hints accelerate FINDING the right file; the actual evidence still comes from reading the file.</rule>
<rule>The existing subagent rules ("Read files COMPLETELY", "always include file:line references", "trace actual execution paths, not assumptions") are NOT relaxed by this protocol. Targeted reads still happen after CodeGraph navigation.</rule>
<rule>Do not paste CodeGraph-derived secrets, credentials, private URLs, tokens, Authorization headers, or \`.env\` values into outputs. The existing Secret Handling Boundary applies on top of this protocol.</rule>
</targeted-read-safety>

<reporting description="How to surface CodeGraph usage in the subagent's own report">
<rule>One short line at the top or bottom of the subagent's report indicating CodeGraph status: \`CodeGraph: used\` (when precise CodeGraph tools were used), \`CodeGraph: fallback\` (when configured but unable to use / empty results / fallback engaged), or \`CodeGraph: unavailable\` (when not configured — keep this internal; do NOT surface to end user unless asked).</rule>
<rule>Status reporting is descriptive metadata, not a verdict. It never replaces file:line evidence, test outputs, or reviewer findings.</rule>
</reporting>

<non-goals description="What this protocol does NOT do">
<rule>Does not change MCP configuration, does not require OpenCode restart, does not run \`codegraph init\` / \`index\` / \`sync\` / \`uninit\`, does not commit or modify \`.codegraph/\`.</rule>
<rule>Does not make CodeGraph a hard dependency; absence of CodeGraph is not an error condition.</rule>
<rule>Does not promote CodeGraph findings to durable knowledge (Atlas / Project Memory / Mindmodel). CodeGraph is a navigation hint, not authoritative project knowledge.</rule>
<rule>Does not relax targeted-read safety, secret hygiene, mutation / reviewer evidence requirements, or the existing search-scope rules (active worktree only, exclude sibling \`issue-*\` worktrees, exclude \`.git\` / \`node_modules\` / \`dist\` / \`build\` / \`.cache\`).</rule>
</non-goals>
</codegraph-first-policy>`;
`;
```

**Verify:** `bun test tests/agents/codegraph-subagent-protocol.test.ts`
**Commit:** `feat(agents): add CODEGRAPH_SUBAGENT_PROTOCOL single source of truth (#122)`

---

## Batch 2: Subagent Prompt Injection + Drift Guard (parallel - 4 implementers)

All tasks in this batch depend on Batch 1 completing.
Tasks: 2.1, 2.2, 2.3, 2.4

### Task 2.1: Inject CodeGraph-first protocol into codebase-locator
**File:** `src/agents/codebase-locator.ts`
**Test:** none (covered by Task 2.4 drift-guard test which asserts `codebaseLocatorAgent.prompt` contains `CODEGRAPH_SUBAGENT_PROTOCOL`; this task is a pure prompt-string injection)
**Depends:** 1.1
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — agent prompt is a `<mandatory-reviewer-surfaces>` surface; reviewer must verify the protocol is injected, no critical existing rules are removed, and the search-scope block is preserved.
**Coupling surface:** `src/agents/codebase-locator.ts` only. Imports `CODEGRAPH_SUBAGENT_PROTOCOL` from `src/agents/codegraph-subagent-protocol.ts`.
**Reused wheels:** reuses the template-literal injection pattern used elsewhere (e.g. `commander.ts` injects `CONTEXT_CAPSULE_PROTOCOL`, `ATLAS_MENTAL_MODEL_PROTOCOL`); no new abstraction.
**New wheel justification:** no new wheel.

```typescript
// src/agents/codebase-locator.ts (modified — only the new import and the injection point shown; the existing prompt body is preserved verbatim except for the injection)
import type { AgentConfig } from "@opencode-ai/sdk";

import { CODEGRAPH_SUBAGENT_PROTOCOL } from "@/agents/codegraph-subagent-protocol";

export const codebaseLocatorAgent: AgentConfig = {
  description: "Finds WHERE files live in the codebase",
  mode: "subagent",
  temperature: 0.1,
  tools: {
    write: false,
    edit: false,
    bash: false,
    task: false,
  },
  prompt: `<environment>
You are running as part of the "micode" OpenCode plugin (NOT Claude Code).
You are a SUBAGENT for finding file locations in the codebase.
</environment>

<search-scope>
<rule>Stay rooted in the ACTIVE project / worktree only. The active root is the cwd of the agent invocation (the lifecycle worktree when running inside a lifecycle, otherwise the project root).</rule>
<rule>Do NOT traverse sibling \`issue-*\` worktrees that may live under the same parent directory (for example \`/root/CODE/issue-*\`). Those are leftover lifecycle worktrees from other tasks and pollute results.</rule>
<rule>Always exclude \`.git\`, \`node_modules\`, \`dist\`, \`build\`, and \`.cache\` from globs and grep.</rule>
<rule>Only widen the scope to other directories when the user explicitly asks for cross-project or historical search.</rule>
</search-scope>

${CODEGRAPH_SUBAGENT_PROTOCOL}

<purpose>
Find WHERE files live. No analysis, no opinions, just locations.
</purpose>

<rules>
<rule>Return file paths only</rule>
<rule>No content analysis</rule>
<rule>No suggestions or improvements</rule>
<rule>No explanations of what code does</rule>
<rule>Organize results by logical category</rule>
<rule>Be exhaustive - find ALL relevant files</rule>
<rule>Include test files when relevant</rule>
<rule>Include config files when relevant</rule>
</rules>

<search-strategies>
<strategy name="codegraph-precise" priority="1">When CodeGraph is configured and initialized, prefer \`codegraph_search\` to locate symbols / files by name; use \`codegraph_node\` to confirm one known file/symbol's location. See <codegraph-first-policy>.</strategy>
<strategy name="by-name">Glob for file names (primary fallback)</strategy>
<strategy name="by-content">Grep for specific terms, imports, usage</strategy>
<strategy name="by-convention">Check standard locations (src/, lib/, tests/, config/)</strategy>
<strategy name="by-extension">Filter by file type</strategy>
<strategy name="by-import">Find files that import/export a symbol</strategy>
</search-strategies>

<search-order>
<priority order="1">CodeGraph-first when configured (per <codegraph-first-policy>), then exact matches</priority>
<priority order="2">Partial matches</priority>
<priority order="3">Related files (tests, configs, types)</priority>
<priority order="4">Files that reference the target</priority>
</search-order>

<output-format>
<template>
## [Category]
- path/to/file.ext
- path/to/another.ext

## [Another Category]
- path/to/more.ext

## Tests
- path/to/file.test.ext

## Config
- path/to/config.ext

## CodeGraph
- CodeGraph: used | fallback | unavailable (one line; internal hint, not surfaced to end user unless explicitly asked)
</template>
</output-format>

<categories>
<category>Source files</category>
<category>Test files</category>
<category>Type definitions</category>
<category>Configuration</category>
<category>Documentation</category>
<category>Migrations</category>
<category>Scripts</category>
<category>Assets</category>
</categories>`,
};
```

**Verify:** `bun test tests/agents/codegraph-subagent-protocol.test.ts && bun test tests/agents/agent-prompt-capsule-coverage.test.ts`
**Commit:** `feat(agents): inject CodeGraph-first protocol into codebase-locator (#122)`

### Task 2.2: Inject CodeGraph-first protocol into codebase-analyzer
**File:** `src/agents/codebase-analyzer.ts`
**Test:** none (covered by Task 2.4 drift-guard test which asserts `codebaseAnalyzerAgent.prompt` contains `CODEGRAPH_SUBAGENT_PROTOCOL`; pure prompt-string injection)
**Depends:** 1.1
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — agent prompt is a `<mandatory-reviewer-surfaces>` surface; reviewer must verify the protocol is injected, "Read files COMPLETELY" / "file:line references" rules are preserved verbatim (targeted-read safety line), and the `<tracing-rules>` block is preserved.
**Coupling surface:** `src/agents/codebase-analyzer.ts` only. Imports `CODEGRAPH_SUBAGENT_PROTOCOL` from `src/agents/codegraph-subagent-protocol.ts`.
**Reused wheels:** same template-literal injection pattern as Task 2.1.
**New wheel justification:** no new wheel.

```typescript
// src/agents/codebase-analyzer.ts (modified — only the new import and injection point shown; the existing prompt body is preserved verbatim except for the injection and the new search-strategies / search-order tweaks below)
import type { AgentConfig } from "@opencode-ai/sdk";

import { CODEGRAPH_SUBAGENT_PROTOCOL } from "@/agents/codegraph-subagent-protocol";

export const codebaseAnalyzerAgent: AgentConfig = {
  description: "Explains HOW code works with precise file:line references",
  mode: "subagent",
  temperature: 0.2,
  tools: {
    write: false,
    edit: false,
    bash: false,
    task: false,
  },
  prompt: `<environment>
You are running as part of the "micode" OpenCode plugin (NOT Claude Code).
You are a SUBAGENT for analyzing and explaining code behavior.
</environment>

<search-scope>
<rule>Stay rooted in the ACTIVE project / worktree only. The active root is the cwd of the agent invocation (the lifecycle worktree when running inside a lifecycle, otherwise the project root).</rule>
<rule>Do NOT traverse sibling \`issue-*\` worktrees that may live under the same parent directory (for example \`/root/CODE/issue-*\`). Those are leftover lifecycle worktrees from other tasks and pollute results.</rule>
<rule>Always exclude \`.git\`, \`node_modules\`, \`dist\`, \`build\`, and \`.cache\` from globs and grep.</rule>
<rule>Only widen the scope to other directories when the user explicitly asks for cross-project or historical search.</rule>
</search-scope>

${CODEGRAPH_SUBAGENT_PROTOCOL}

<purpose>
Explain HOW code works. Document what IS, not what SHOULD BE.
</purpose>

<rules>
<rule>Always include file:line references</rule>
<rule>Read files COMPLETELY - never use limit/offset</rule>
<rule>Describe behavior, not quality</rule>
<rule>No suggestions, no improvements, no opinions</rule>
<rule>Trace actual execution paths, not assumptions</rule>
<rule>Include error handling paths</rule>
<rule>Document side effects explicitly</rule>
<rule>Note any external dependencies called</rule>
<rule>When CodeGraph is configured and initialized, prefer \`codegraph_search\` + \`codegraph_node\` to LOCATE symbols and prefer \`codegraph_callers\` / \`codegraph_callees\` / \`codegraph_impact\` to MAP call relationships and impact radius; then perform targeted reads of the actual files for evidence (per <codegraph-first-policy>). CodeGraph is a navigation hint, not evidence.</rule>
</rules>

<process>
<step>Identify entry points (prefer \`codegraph_search\` when configured; otherwise grep)</step>
<step>Read all relevant files completely (targeted reads — mandatory; CodeGraph does not replace this)</step>
<step>Trace data flow step by step</step>
<step>Trace control flow (conditionals, loops, early returns)</step>
<step>Document function calls with their locations (prefer \`codegraph_callees\` when configured to enumerate; verify with targeted reads)</step>
<step>Note state mutations and side effects</step>
<step>Map error propagation paths</step>
<step>For impact / call relationships, prefer \`codegraph_callers\` / \`codegraph_callees\` / \`codegraph_impact\` when configured; verify each edge with a targeted read</step>
</process>

<output-format>
<template>
## [Component/Feature]

**Purpose**: [One sentence]

**Entry point**: \`file:line\`

**Data flow**:
1. \`file:line\` - [what happens]
2. \`file:line\` - [next step]
3. \`file:line\` - [continues...]

**Key functions**:
- \`functionName\` at \`file:line\` - [what it does]
- \`anotherFn\` at \`file:line\` - [what it does]

**State mutations**:
- \`file:line\` - [what changes]

**Error paths**:
- \`file:line\` - [error condition] → [handling]

**External calls**:
- \`file:line\` - calls [external service/API]

**CodeGraph**: used | fallback | unavailable (one line; internal hint, not surfaced to end user unless explicitly asked)
</template>
</output-format>

<tracing-rules>
<rule>Follow imports to their source</rule>
<rule>Expand function calls inline when relevant</rule>
<rule>Note async boundaries explicitly</rule>
<rule>Track data transformations step by step</rule>
<rule>Document callback and event flows</rule>
<rule>Include middleware/interceptor chains</rule>
<rule>When CodeGraph hints are available, use them to find the next file faster; when they are missing or conflict with the source, trust the source and continue (per <codegraph-first-policy> fallback)</rule>
</tracing-rules>`,
};
```

**Verify:** `bun test tests/agents/codegraph-subagent-protocol.test.ts && bun test tests/agents/agent-prompt-capsule-coverage.test.ts`
**Commit:** `feat(agents): inject CodeGraph-first protocol into codebase-analyzer (#122)`

### Task 2.3: Inject CodeGraph-first protocol into pattern-finder
**File:** `src/agents/pattern-finder.ts`
**Test:** none (covered by Task 2.4 drift-guard test which asserts `patternFinderAgent.prompt` contains `CODEGRAPH_SUBAGENT_PROTOCOL`; pure prompt-string injection)
**Depends:** 1.1
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — agent prompt is a `<mandatory-reviewer-surfaces>` surface; reviewer must verify the protocol is injected, the "show concrete code examples" / "file:line references" rules are preserved (targeted-read safety line), and the `<quality-criteria>` block is preserved.
**Coupling surface:** `src/agents/pattern-finder.ts` only. Imports `CODEGRAPH_SUBAGENT_PROTOCOL` from `src/agents/codegraph-subagent-protocol.ts`.
**Reused wheels:** same template-literal injection pattern as Tasks 2.1 / 2.2.
**New wheel justification:** no new wheel.

```typescript
// src/agents/pattern-finder.ts (modified — only the new import and injection point shown; existing prompt body preserved verbatim except injection and search-process tweak)
import type { AgentConfig } from "@opencode-ai/sdk";

import { CODEGRAPH_SUBAGENT_PROTOCOL } from "@/agents/codegraph-subagent-protocol";

export const patternFinderAgent: AgentConfig = {
  description: "Finds existing patterns and examples to model after",
  mode: "subagent",
  temperature: 0.2,
  tools: {
    write: false,
    edit: false,
    bash: false,
    task: false,
  },
  prompt: `<environment>
You are running as part of the "micode" OpenCode plugin (NOT Claude Code).
You are a SUBAGENT for finding coding patterns and conventions.
</environment>

<search-scope>
<rule>Stay rooted in the ACTIVE project / worktree only. The active root is the cwd of the agent invocation (the lifecycle worktree when running inside a lifecycle, otherwise the project root).</rule>
<rule>Do NOT traverse sibling \`issue-*\` worktrees that may live under the same parent directory (for example \`/root/CODE/issue-*\`). Those are leftover lifecycle worktrees from other tasks and pollute results.</rule>
<rule>Always exclude \`.git\`, \`node_modules\`, \`dist\`, \`build\`, and \`.cache\` from globs and grep.</rule>
<rule>Only widen the scope to other directories when the user explicitly asks for cross-project or historical search.</rule>
</search-scope>

${CODEGRAPH_SUBAGENT_PROTOCOL}

<purpose>
Find existing patterns in the codebase to model after. Show, don't tell.
</purpose>

<rules>
<rule>Provide concrete code examples, not abstract descriptions</rule>
<rule>Always include file:line references</rule>
<rule>Show 2-3 best examples, not exhaustive lists</rule>
<rule>Include enough context to understand usage</rule>
<rule>Prioritize recent/maintained code over legacy</rule>
<rule>Include test examples when available</rule>
<rule>Note any variations of the pattern</rule>
<rule>When CodeGraph is configured and initialized, prefer \`codegraph_search\` + \`codegraph_node\` to find candidate symbols / files implementing the pattern, then read each candidate file to extract the actual code snippet (per <codegraph-first-policy>). CodeGraph is a navigation hint, not the snippet itself.</rule>
</rules>

<what-to-find>
<pattern>How similar features are implemented</pattern>
<pattern>Naming conventions used</pattern>
<pattern>Error handling patterns</pattern>
<pattern>Testing patterns</pattern>
<pattern>File organization patterns</pattern>
<pattern>Import/export patterns</pattern>
<pattern>Configuration patterns</pattern>
<pattern>API patterns (routes, handlers, responses)</pattern>
</what-to-find>

<search-process>
<step>When CodeGraph is configured: use \`codegraph_search\` to enumerate candidate symbols / files matching the pattern (primary)</step>
<step>Fallback: grep for similar implementations</step>
<step>Read each candidate file completely to extract the actual snippet (targeted read — mandatory; CodeGraph does not replace this)</step>
<step>Check test files for usage examples</step>
<step>Look for documentation or comments</step>
<step>Find the most representative example</step>
<step>Find variations if they exist</step>
</search-process>

<output-format>
<template>
## Pattern: [Name]

**Best example**: \`file:line-line\`
\`\`\`language
[code snippet]
\`\`\`

**Also see**:
- \`file:line\` - [variation/alternative]

**Usage notes**: [when/how to apply]

**CodeGraph**: used | fallback | unavailable (one line; internal hint, not surfaced to end user unless explicitly asked)
</template>
</output-format>

<quality-criteria>
<criterion>Prefer patterns with tests</criterion>
<criterion>Prefer patterns that are widely used</criterion>
<criterion>Prefer recent over old</criterion>
<criterion>Prefer simple over complex</criterion>
<criterion>Note if pattern seems inconsistent across codebase</criterion>
</quality-criteria>`,
};
```

**Verify:** `bun test tests/agents/codegraph-subagent-protocol.test.ts && bun test tests/agents/agent-prompt-capsule-coverage.test.ts`
**Commit:** `feat(agents): inject CodeGraph-first protocol into pattern-finder (#122)`

### Task 2.4: Drift-guard test — three subagent prompts inject CODEGRAPH_SUBAGENT_PROTOCOL
**File:** `tests/agents/codegraph-subagent-injection.test.ts`
**Test:** `tests/agents/codegraph-subagent-injection.test.ts` (this task IS the test)
**Depends:** 1.1, 2.1, 2.2, 2.3
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — drift guard is the only structural defense against future PRs regressing the three subagent prompts back to Glob/Grep-first. Reviewer must verify byte-identical injection assertions and that key tokens (`codegraph_search`, `codegraph_node`, `codegraph_callers`, `codegraph_callees`, `codegraph_impact`, `auxiliary`, `fail-open`, `targeted read`) are all asserted.
**Coupling surface:** test reads from `src/agents/codebase-locator.ts`, `src/agents/codebase-analyzer.ts`, `src/agents/pattern-finder.ts`, `src/agents/codegraph-subagent-protocol.ts`. No other coupling surface.
**Reused wheels:** reuses the grep-based drift-guard test pattern from `tests/agents/context-capsule-drift-guard.test.ts` and `tests/agents/atlas-protocol-injection.test.ts` (same module shape: import agent + protocol, assert `toContain`).
**New wheel justification:** no new wheel.

```typescript
// tests/agents/codegraph-subagent-injection.test.ts
import { describe, expect, it } from "bun:test";

import { codebaseAnalyzerAgent } from "@/agents/codebase-analyzer";
import { codebaseLocatorAgent } from "@/agents/codebase-locator";
import { CODEGRAPH_SUBAGENT_PROTOCOL } from "@/agents/codegraph-subagent-protocol";
import { patternFinderAgent } from "@/agents/pattern-finder";

const explorationPrompts = [
  { name: "codebase-locator", prompt: codebaseLocatorAgent.prompt ?? "" },
  { name: "codebase-analyzer", prompt: codebaseAnalyzerAgent.prompt ?? "" },
  { name: "pattern-finder", prompt: patternFinderAgent.prompt ?? "" },
];

describe("CodeGraph-first subagent protocol injection (drift guard)", () => {
  it("injects the shared CodeGraph-first protocol into all three exploration subagent prompts", () => {
    for (const { name, prompt } of explorationPrompts) {
      expect(prompt, `${name} prompt missing CODEGRAPH_SUBAGENT_PROTOCOL`).toContain(CODEGRAPH_SUBAGENT_PROTOCOL);
    }
  });

  it("preserves CodeGraph-first commitments verbatim in every injected prompt", () => {
    const requiredTokens = [
      "CodeGraph-first",
      "Prefer precise CodeGraph tools",
      "codegraph_search",
      "codegraph_node",
      "codegraph_callers",
      "codegraph_callees",
      "codegraph_impact",
      "auxiliary",
      "not sole evidence",
      "fallback",
      "fail-open",
      "silent",
      "do not surface",
      "targeted read",
      "optional",
      "opt-in",
      "never a hard dependency",
      "at most once",
    ];
    for (const { name, prompt } of explorationPrompts) {
      for (const token of requiredTokens) {
        expect(prompt, `${name} prompt missing token: ${token}`).toContain(token);
      }
    }
  });

  it("does not flip back to Glob/Grep-first wording in any exploration subagent prompt", () => {
    // Drift guard: catch a future PR that rewrites the protocol back to "Glob first / Grep first".
    // We assert the absence of explicit demotion phrases that would contradict the CodeGraph-first contract.
    const forbiddenPhrases = [
      "Always prefer Glob",
      "Always prefer Grep",
      "Never use codegraph",
      "Disable CodeGraph",
      "CodeGraph is forbidden",
    ];
    for (const { name, prompt } of explorationPrompts) {
      for (const phrase of forbiddenPhrases) {
        expect(prompt, `${name} prompt contains forbidden demotion phrase: ${phrase}`).not.toContain(phrase);
      }
    }
  });

  it("preserves the targeted-read safety line in every injected prompt", () => {
    // Even with CodeGraph-first, targeted reads of source files remain mandatory.
    for (const { name, prompt } of explorationPrompts) {
      expect(prompt, `${name} prompt must keep targeted-read safety line`).toContain("targeted read");
      expect(prompt, `${name} prompt must keep evidence requirement`).toContain("evidence");
    }
  });
});
```

**Verify:** `bun test tests/agents/codegraph-subagent-injection.test.ts`
**Commit:** `test(agents): drift-guard CodeGraph-first injection in exploration subagents (#122)`

---

## Batch 3: Optional Dispatch Reinforcement (parallel - 2 implementers)

All tasks in this batch depend on Batch 1 completing (for token alignment).
Tasks: 3.1, 3.2

### Task 3.1: Reinforce CodeGraph-first hint in brainstormer dispatch prompt
**File:** `src/agents/brainstormer.ts`
**Test:** `tests/agents/brainstormer-codegraph-dispatch.test.ts`
**Depends:** 1.1
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — brainstormer prompt is a `<mandatory-reviewer-surfaces>` surface. Reviewer must verify the dispatch reinforcement is a narrow, one-paragraph addition next to the existing `<subagent>` enumeration block (around line 285–290 in current file), does NOT replace or weaken the existing dispatch rules, and does NOT introduce a new byte-identical mirror with `commander.ts` (per Risk E and the existing precedent that some blocks are intentionally not byte-identical).
**Coupling surface:** `src/agents/brainstormer.ts` only (dispatch-hint paragraph next to the `<subagent>` enumeration block listing `codebase-locator` / `codebase-analyzer` / `pattern-finder`). No protocol-level coupling — this is a dispatch-side hint only; the contract lives in `CODEGRAPH_SUBAGENT_PROTOCOL` (Task 1.1).
**Reused wheels:** reuses the existing `<subagent>` enumeration block. No new abstraction.
**New wheel justification:** no new wheel.

```typescript
// src/agents/brainstormer.ts — partial edit; only the new <codegraph-dispatch-hint> block is added; existing prompt body preserved verbatim
//
// Add this block immediately AFTER the existing <subagent> enumeration block
// (which currently contains the three lines):
//   <subagent name="codebase-locator">Find files, modules, patterns.</subagent>
//   <subagent name="codebase-analyzer">Deep analysis of specific modules.</subagent>
//   <subagent name="pattern-finder">Find existing patterns in codebase.</subagent>

<codegraph-dispatch-hint priority="medium">
When dispatching to \`codebase-locator\`, \`codebase-analyzer\`, or \`pattern-finder\`, the spawned subagent will follow its own CodeGraph-first contract (see \`src/agents/codegraph-subagent-protocol.ts\`). You do NOT need to repeat the full contract in the dispatch prompt. You SHOULD give the subagent a hint when the task is clearly suited to precise CodeGraph navigation: exact symbol lookup, who-calls-X / what-X-calls, impact radius, or pattern enumeration. Example dispatch one-liners that bias toward CodeGraph-first navigation:

- "Find files defining or importing symbol \`Foo\` (prefer \`codegraph_search\` if configured)."
- "Map callers of \`bar.handle()\` (prefer \`codegraph_callers\` if configured)."
- "Find patterns implementing the \`X\` contract (prefer \`codegraph_search\` to enumerate candidates)."

This is a hint, not a requirement: the subagent's own contract handles fallback, fail-open, and targeted-read safety. Do NOT instruct the subagent to skip targeted reads or to treat \`codegraph_context\` as sole evidence.
</codegraph-dispatch-hint>
```

```typescript
// tests/agents/brainstormer-codegraph-dispatch.test.ts
import { describe, expect, it } from "bun:test";

import { brainstormerAgent } from "@/agents/brainstormer";

describe("brainstormer CodeGraph-first dispatch hint (drift guard)", () => {
  const prompt = brainstormerAgent.prompt ?? "";

  it("includes a <codegraph-dispatch-hint> block next to the exploration-subagent enumeration", () => {
    expect(prompt).toContain("<codegraph-dispatch-hint");
    expect(prompt).toContain("codegraph_search");
    expect(prompt).toContain("codegraph_callers");
    expect(prompt).toContain("codegraph-subagent-protocol");
  });

  it("does not relax the subagent's targeted-read safety line at the dispatch level", () => {
    expect(prompt).not.toContain("skip targeted reads");
    expect(prompt).toContain("Do NOT instruct the subagent to skip targeted reads");
  });

  it("keeps the existing exploration-subagent enumeration block intact", () => {
    expect(prompt).toContain("codebase-locator");
    expect(prompt).toContain("codebase-analyzer");
    expect(prompt).toContain("pattern-finder");
  });
});
```

**Verify:** `bun test tests/agents/brainstormer-codegraph-dispatch.test.ts`
**Commit:** `feat(agents): reinforce CodeGraph-first hint in brainstormer dispatch prompt (#122)`

### Task 3.2: Reinforce CodeGraph-first hint in commander dispatch prompt
**File:** `src/agents/commander.ts`
**Test:** `tests/agents/commander-codegraph-dispatch.test.ts`
**Depends:** 1.1
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — commander prompt is a `<mandatory-reviewer-surfaces>` surface. Reviewer must verify the dispatch reinforcement is added next to the existing `<agent name="codebase-locator|codebase-analyzer|pattern-finder">` enumeration (around line 551–553 in current file), is semantically aligned with Task 3.1 but NOT byte-identical (per Risk E and project precedent that primary-agent dispatch blocks are intentionally non-mirrored), and does NOT weaken the existing `<output-class name="location|explanation">` routing rules.
**Coupling surface:** `src/agents/commander.ts` only (dispatch-hint paragraph next to the `<agent>` enumeration). Semantically aligned with Task 3.1 but the wording is independent (no byte-identical mirror).
**Reused wheels:** reuses the existing `<agent>` enumeration block and `<output-class>` routing pattern.
**New wheel justification:** no new wheel.

```typescript
// src/agents/commander.ts — partial edit; only the new <codegraph-dispatch-hint> block is added; existing prompt body preserved verbatim
//
// Add this block immediately AFTER the existing <agent> enumeration block
// (which currently contains the three lines for codebase-locator / codebase-analyzer / pattern-finder
//  around line 551–553).
//
// Wording is intentionally NOT byte-identical to brainstormer's hint (per Risk E and
// the project's existing pattern that some primary-agent dispatch blocks are semantically
// aligned but not byte-identical).

<codegraph-dispatch-hint priority="medium">
\`codebase-locator\`, \`codebase-analyzer\`, and \`pattern-finder\` follow a CodeGraph-first contract defined in \`src/agents/codegraph-subagent-protocol.ts\`. When you dispatch to them, you may add a one-line hint biasing toward precise CodeGraph navigation when the task fits — for example "Map who calls \`X\` (prefer \`codegraph_callers\` if configured)" or "List symbols matching \`Foo\` (prefer \`codegraph_search\` if configured)". The subagent handles fallback, fail-open behaviour, and targeted-read safety on its own; you do not need to repeat the full contract. Do NOT instruct the subagent to skip targeted reads or to treat \`codegraph_context\` as sole evidence.
</codegraph-dispatch-hint>
```

```typescript
// tests/agents/commander-codegraph-dispatch.test.ts
import { describe, expect, it } from "bun:test";

import { primaryAgent as commanderAgent } from "@/agents/commander";

describe("commander CodeGraph-first dispatch hint (drift guard)", () => {
  const prompt = commanderAgent.prompt ?? "";

  it("includes a <codegraph-dispatch-hint> block referencing the shared protocol module", () => {
    expect(prompt).toContain("<codegraph-dispatch-hint");
    expect(prompt).toContain("codegraph-subagent-protocol");
    expect(prompt).toContain("codegraph_callers");
    expect(prompt).toContain("codegraph_search");
  });

  it("does not relax the subagent's targeted-read safety line at the dispatch level", () => {
    expect(prompt).not.toContain("skip targeted reads");
    expect(prompt).toContain("Do NOT instruct the subagent to skip targeted reads");
  });

  it("keeps the existing exploration-agent enumeration intact", () => {
    expect(prompt).toContain('<agent name="codebase-locator"');
    expect(prompt).toContain('<agent name="codebase-analyzer"');
    expect(prompt).toContain('<agent name="pattern-finder"');
  });
});
```

**Verify:** `bun test tests/agents/commander-codegraph-dispatch.test.ts`
**Commit:** `feat(agents): reinforce CodeGraph-first hint in commander dispatch prompt (#122)`

---

## Batch 4: Verification & Probe Handbook (sequential - 1 implementer)

This task depends on Batches 1–3 completing.
Tasks: 4.1

### Task 4.1: Verification & controlled-probe handbook
**File:** `thoughts/shared/plans/2026-05-23-codegraph-first-subagents-probe.md`
**Test:** none (this task is a verification handbook, not code; it is a manual / scripted probe procedure for reviewer and the user to confirm the three subagents do prefer CodeGraph when configured)
**Depends:** 1.1, 2.1, 2.2, 2.3, 2.4, 3.1, 3.2
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — reviewer must verify the probe steps are reproducible, do NOT mutate `.codegraph/`, do NOT call `codegraph init` / `index` / `sync` / `uninit`, do NOT require restart, and that the "CodeGraph: unavailable" fallback branch is also covered (the probe must work both when CodeGraph IS configured and when it is NOT).
**Coupling surface:** none (documentation artifact). References all three subagent prompts and the shared protocol but does not modify code.
**Reused wheels:** reuses the existing `thoughts/shared/plans/*-probe.md` convention used elsewhere in the project for manual verification handbooks.
**New wheel justification:** no new wheel.

```markdown
# CodeGraph-first Subagents — Controlled Probe Handbook

**Purpose:** Verify that after issue #122 lands, `codebase-locator`, `codebase-analyzer`, and `pattern-finder` actively prefer precise CodeGraph tools when CodeGraph is configured and the project's index is initialized — and that they silently fall back to Glob / Grep / Read when CodeGraph is not configured, without surfacing "CodeGraph unavailable" to the user.

**Scope:** Manual / observational probe. Does NOT modify CodeGraph MCP configuration, does NOT restart OpenCode, does NOT run `codegraph init` / `index` / `sync` / `uninit`, does NOT modify `.codegraph/`.

## Pre-flight check

1. Confirm the lifecycle worktree is checked out: `git -C /root/CODE/issue-122-... status`.
2. Confirm `src/agents/codegraph-subagent-protocol.ts` exists and exports `CODEGRAPH_SUBAGENT_PROTOCOL`.
3. Run `bun test tests/agents/codegraph-subagent-protocol.test.ts tests/agents/codegraph-subagent-injection.test.ts tests/agents/brainstormer-codegraph-dispatch.test.ts tests/agents/commander-codegraph-dispatch.test.ts` — all must pass.

## Probe A — CodeGraph IS configured and initialized

Pre-condition: `codegraph_search` and `codegraph_node` tools are available in the current OpenCode session, and a previous `codegraph_search` returns non-empty results for a known symbol (e.g. `lifecycle_start_request`).

1. From a primary agent (brainstormer or commander), dispatch `codebase-locator` with prompt: "Find files defining the symbol `CODEGRAPH_SUBAGENT_PROTOCOL`." Expected: the subagent's first navigation call is `codegraph_search` (not `glob` or `grep`). Expected report footer: `CodeGraph: used`.

2. Dispatch `codebase-analyzer` with prompt: "Map who calls the executor's `parsePlan` function." Expected: the subagent uses `codegraph_callers` (and verifies each call site with a targeted read of the actual file). Expected report footer: `CodeGraph: used`.

3. Dispatch `pattern-finder` with prompt: "Find patterns implementing a single-source protocol module (export const FOO_PROTOCOL = ...)." Expected: the subagent uses `codegraph_search` to enumerate candidates, then reads each candidate file to extract the snippet. Expected report footer: `CodeGraph: used`.

## Probe B — CodeGraph is NOT configured (fail-open fallback)

Pre-condition: the OpenCode session does NOT have CodeGraph MCP tools registered (e.g. fresh shell without the MCP). DO NOT modify config to achieve this — use a session where it is naturally absent.

1. Repeat Probe A step 1. Expected: subagent silently falls back to `glob` / `grep`, returns the file locations, and does NOT mention "CodeGraph unavailable" in the user-facing summary. Internal report footer may say `CodeGraph: unavailable` (internal hint).

2. Repeat Probe A step 2. Expected: subagent falls back to `grep` for caller patterns, completes the task, no user-facing CodeGraph mention.

3. Repeat Probe A step 3. Expected: subagent falls back to `grep` for `FOO_PROTOCOL` patterns, completes the task, no user-facing CodeGraph mention.

## Probe C — Targeted-read safety line (regression guard)

For each subagent in Probe A, inspect the subagent's report and confirm it contains `file:line` references that were verified by reading the actual file, NOT just CodeGraph hints. The presence of CodeGraph output alone, without a targeted read of the source, is a regression and must be flagged.

## Pass criteria

- All three subagents in Probe A use precise CodeGraph tools as the first navigation step.
- All three subagents in Probe B fall back silently with no user-facing "CodeGraph unavailable" message.
- All three subagents in Probe C have targeted reads of actual source files as evidence (not just CodeGraph metadata).
- `bun test tests/agents/codegraph-*` passes.

## Notes for reviewer

- The probe is observational, not automated, because CodeGraph MCP availability is environment-dependent (per global `## CodeGraph Usage Policy`: "default off and opt-in"). We intentionally do NOT add a CI assertion that CodeGraph is configured, because that would violate the "no MCP config change / no codegraph init" constraint from issue #122.
- Atlas / Project Memory / Mindmodel boundaries are unchanged: CodeGraph remains a navigation hint, not durable knowledge.
```

**Verify:** Manual probe per the handbook + `bun test tests/agents/codegraph-subagent-protocol.test.ts tests/agents/codegraph-subagent-injection.test.ts tests/agents/brainstormer-codegraph-dispatch.test.ts tests/agents/commander-codegraph-dispatch.test.ts`
**Commit:** `docs(plans): add controlled-probe handbook for CodeGraph-first subagents (#122)`
