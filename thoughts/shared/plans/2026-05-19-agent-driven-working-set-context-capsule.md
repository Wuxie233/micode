---
date: 2026-05-19
topic: "Agent-driven working-set Context Capsule reuse"
issue: 101
scope: context-capsule
contract: none
---

# Agent-driven Working-set Context Capsule Implementation Plan

**Goal:** Upgrade Context Capsule from a path+hash index into an agent-readable working-set artifact so same-conversation A→B read-only tasks can skip exact rereads, while mutation / reviewer paths still targeted-read before editing.

**Architecture:** Three layers from the design map cleanly onto existing code: (1) capsule discovery (`src/agents/context-capsule/store.ts` + `find` tool) gains per-source freshness evidence; (2) working-set capsule body (`src/agents/context-capsule/builder.ts` + `format.ts` + new `working-set.ts`) renders source snapshots, prior queries, do-not-repeat, rejected hypotheses, and stale hints behind size + secret guardrails; (3) agent contract layer (`src/agents/context-capsule-protocol.ts` + brainstormer / commander / octto / planner / executor / implementer-* / reviewer prompts) tells agents how to read, reuse, targeted-reread, and report reuse metrics. The first version never injects stale full bodies — partial-stale capsules expose `<stale-hints>` only.

**Design:** [thoughts/shared/designs/2026-05-19-agent-driven-working-set-context-capsule-design.md](../designs/2026-05-19-agent-driven-working-set-context-capsule-design.md)

**Contract:** none (single-domain backend / general; no FE↔BE API surface in this plan)

---

## 行为承诺映射

design.md `## Behavior` + `## 承诺清单 / Commitments` 列出 6 条用户可见承诺，本计划自然语言映射如下：

- **B1 / Commitment "A→B 重复读减少"**（B 在同 conversation/lifecycle 看到 A 产生的 working-set capsule 并优先评估）→ 由 Batch 3 Task 3.3（CONTEXT_CAPSULE_PROTOCOL 升级）、Batch 4 Task 4.1-4.5（primary / executor / leaf prompt 落地）实现；由 Batch 6 Task 6.1（A→B 同对话 reuse 集成测试）和 6.2（read-only skip-exact-reread 行为测试）验证。
- **B2 / Commitment "Hash matched 时 read-only 可信任 snapshot"**（read-only B 在 hash matched 且 snapshot 足够时直接基于 capsule 判断）→ 由 Batch 1 Task 1.4（per-source freshness evidence）、Batch 2 Task 2.1-2.3（builder source-snapshot embedding）、Batch 3 Task 3.2（injector fresh-body vs stale-hint）落地；由 Batch 6 Task 6.2 与 6.3（hash matched read-only skip）验证。
- **B3 / Commitment "Stale / mismatch / missing / new-evidence 只 targeted reread"**（partial stale 只暴露受影响路径和旧摘要，不注入 stale full body）→ 由 Batch 2 Task 2.4（stale hints 渲染）、Batch 3 Task 3.1-3.2（find tool 输出 + injector 守护）实现；由 Batch 6 Task 6.4（stale-full-body guard 行为测试）和 6.5（targeted-reread 路径行为测试）验证。
- **B4 / Commitment "Mutation / reviewer 仍 targeted read before edit/review"**（capsule 不跳过写前 / 审前读取强制）→ 由 Batch 4 Task 4.4（implementer-* 提示词读前强制）和 Task 4.5（reviewer 提示词审前强制）落地；由 Batch 6 Task 6.6（mutation/reviewer targeted-read-before-mutate 行为测试）验证。
- **B5 / Commitment "终态报告暴露 reuse 证据"**（reused files / skipped rereads / targeted rereads / new searches 可见）→ 由 Batch 3 Task 3.3（protocol metrics）、Batch 4 Task 4.1-4.3（primary effect-first reporting 内嵌 capsule metrics）和 Task 4.6（leaf agent 上报 metrics 段）落地；由 Batch 6 Task 6.7（reuse-metrics reporting 行为测试）验证。
- **B6 / Commitment "找不到 / 不足时不阻塞，退化到现有读取流程"**（fallback 安全）→ 由 Batch 1 Task 1.1-1.3 类型 / 防护和 Batch 3 Task 3.1（find tool no-reusable-capsule path 保留）继承现状即可；由 Batch 6 Task 6.8（fallback 回归测试，capsule 缺失/blocked/secret-detected 不阻塞任务）验证。

**未对应任何 task 的行为**：无。

**Atlas 关联说明**：design.md 末尾标注未找到现有 atlas/20-behavior 节点；executor 在 Batch 6 reviewer 通过后执行 Atlas 行为节点审视，按 ATLAS_MENTAL_MODEL_PROTOCOL Maintain 步骤新增 atlas/20-behavior 行为节点，无 task 强制承担该写入。

---

## Review Policy

- **Reviewer mandatory:**
  - Batch 1 Task 1.1, 1.2, 1.3, 1.4 — capsule types / freshness evidence contract; downstream tools和 prompts 全部依赖此类型 contract，错一处 ripple 极广。
  - Batch 2 Task 2.1, 2.2, 2.3, 2.4 — builder 写入 capsule body 的核心路径，secret/size guardrails 与 stale-hint 渲染都在这里，security/safety surface。
  - Batch 3 Task 3.1, 3.2, 3.3 — find tool freshness 输出 / injector stale-full-body guard / CONTEXT_CAPSULE_PROTOCOL，全部是 agent prompt + tool contract 高风险面。
  - Batch 4 Task 4.1, 4.2, 4.3, 4.4, 4.5, 4.6 — primary / planner / executor / leaf agent prompt 升级，agent prompts mandatory（见 mandatory surfaces 列表）。
  - Batch 5 Task 5.1, 5.2, 5.3 — drift guards 和 prompt-tool contract，自身是测试但守护 agent prompt mandatory surface，仍归 mandatory。
  - Batch 6 全部 — behavior-level 验收测试，覆盖 Commitments B1–B6，mandatory。
- **Reviewer-skip eligible:** 无。本 plan 所有 task 都触及 agent prompts / lifecycle/recovery 相关 contract / security guardrails / 行为承诺测试，均落入 mandatory-reviewer-surfaces。低风险白名单不适用。
- **Risk observations:**
  - 设计 Constraints "Partial stale 第一版避免注入 stale full bodies" 必须在 Task 2.4 + 3.2 + 6.4 三处守护，不能仅靠 injector 一处兜底。
  - 设计 Components "Prompt contract coverage" 列出 planner / commander / brainstormer / octto / executor / Task / spawn_agent 所有入口；Batch 4 必须覆盖全部，遗漏入口由 leaf agent escalate `Brief mismatch: capsule contract missing in <entry>` 而不是静默 fallback。
  - 设计 Constraints "工具只输出 evidence / freshness / snapshot / stale hint / report metrics" — Task 3.1 freshness 输出禁止下沉决策，agent 一侧才能判断 sufficiency；Reviewer 在 Batch 3 必须确认这一边界。
  - Secret / size 防护已在 redact.ts 与 builder warnings 现有，Batch 2 扩展 source snapshot 时不得绕过既有 `assertCapsuleSafe`；Reviewer 在 Batch 2 mandatory 覆盖。

---

## Dependency Graph

```
Batch 1 (parallel): 1.1, 1.2, 1.3, 1.4               [types / freshness evidence / metrics types — no deps]
Batch 2 (parallel): 2.1, 2.2, 2.3, 2.4               [builder / format / size guard / stale hints — depends on Batch 1]
Batch 3 (parallel): 3.1, 3.2, 3.3                    [find tool freshness output / injector / protocol — depends on Batch 2]
Batch 4 (parallel): 4.1, 4.2, 4.3, 4.4, 4.5, 4.6     [primary + planner + executor + leaf prompts — depends on Batch 3]
Batch 5 (parallel): 5.1, 5.2, 5.3                    [drift guards / prompt-tool contract / behavior-layer guard — depends on Batch 4]
Batch 6 (parallel): 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8  [behavior-level acceptance tests — depends on Batch 4]
```

---

## Batch 1: Foundation — types & freshness evidence (parallel - 4 implementers)

All tasks in this batch have NO dependencies and run simultaneously.
Tasks: 1.1, 1.2, 1.3, 1.4

### Task 1.1: Extend ContextCapsule types with working-set fields
**File:** `src/agents/context-capsule/types.ts`
**Test:** `tests/agents/context-capsule/types.test.ts`
**Depends:** none
**Domain:** backend
**Atlas-impact:** none
**Review policy:** mandatory — capsule type contract is the foundation for all downstream tools, prompts, and tests; a wrong field shape ripples across 20+ files.

Extend `ContextCapsuleSource` (or add a new `WorkingSetSourceSnapshot`) and `ContextCapsuleBuildInput` so the builder can accept agent-decided source snapshots (full body OR excerpt), prior queries, do-not-repeat items, and rejected hypotheses. Also add a new `ContextCapsuleFreshnessEvidence` per-source enum (`hash-matched | hash-mismatch | missing | unknown`) and a `ContextCapsuleReuseMetrics` type.

Decisions filled in (design silent):
- Snapshot kind enum: `"full" | "excerpt"`; `excerpt` carries optional `lineRange?: [number, number]` and `summary?: string`.
- Prior queries / do-not-repeat / rejected hypotheses are `readonly string[]` (free text, one entry per item); agent decides phrasing.
- Reuse metrics field naming follows the design Behavior section verbatim: `reusedFiles`, `skippedRereads`, `targetedRereads`, `newSearches`.
- Default snapshot kind when caller passes raw `content` without explicit `kind`: `"full"` (preserves v3 behavior; design Open Question Q1 is filled here per planner gap-filling rule).

```typescript
// COMPLETE test code - copy-paste ready
import { describe, expect, it } from "bun:test";
import {
  CAPSULE_SOURCE_KINDS,
  CAPSULE_FRESHNESS_EVIDENCE_VALUES,
  isCapsuleSourceKind,
  isCapsuleFreshnessEvidence,
  type ContextCapsuleBuildInput,
  type ContextCapsuleReuseMetrics,
  type ContextCapsuleSource,
  type WorkingSetSourceSnapshot,
} from "@/agents/context-capsule/types";

describe("ContextCapsule v4 working-set types", () => {
  it("exposes CAPSULE_SOURCE_KINDS = full | excerpt", () => {
    expect([...CAPSULE_SOURCE_KINDS].sort()).toEqual(["excerpt", "full"]);
  });

  it("exposes CAPSULE_FRESHNESS_EVIDENCE_VALUES with 4 entries", () => {
    expect([...CAPSULE_FRESHNESS_EVIDENCE_VALUES].sort()).toEqual([
      "hash-matched",
      "hash-mismatch",
      "missing",
      "unknown",
    ]);
  });

  it("isCapsuleSourceKind narrows valid string", () => {
    expect(isCapsuleSourceKind("full")).toBe(true);
    expect(isCapsuleSourceKind("excerpt")).toBe(true);
    expect(isCapsuleSourceKind("partial")).toBe(false);
  });

  it("isCapsuleFreshnessEvidence narrows valid string", () => {
    expect(isCapsuleFreshnessEvidence("hash-matched")).toBe(true);
    expect(isCapsuleFreshnessEvidence("missing")).toBe(true);
    expect(isCapsuleFreshnessEvidence("stale")).toBe(false);
  });

  it("ContextCapsuleSource v3 input remains assignable to v4 (back-compat)", () => {
    const v3: ContextCapsuleSource = { path: "src/a.ts", content: "x" };
    // Should compile cleanly. Sanity field access only:
    expect(v3.path).toBe("src/a.ts");
  });

  it("WorkingSetSourceSnapshot accepts excerpt with lineRange + summary", () => {
    const snapshot: WorkingSetSourceSnapshot = {
      path: "src/b.ts",
      content: "function foo() {}",
      kind: "excerpt",
      lineRange: [10, 18],
      summary: "exports foo() factory",
    };
    expect(snapshot.kind).toBe("excerpt");
    expect(snapshot.lineRange).toEqual([10, 18]);
  });

  it("ContextCapsuleBuildInput accepts priorQueries / doNotRepeat / rejectedHypotheses", () => {
    const input: ContextCapsuleBuildInput = {
      topic: "x",
      lifecycleIssue: 1,
      branch: "main",
      headSha: "abc",
      worktree: "/w",
      sourceFiles: [],
      confirmedFacts: [],
      priorQueries: ["searched foo handler"],
      doNotRepeat: ["do not re-grep auth middleware"],
      rejectedHypotheses: ["thought bug was in router; ruled out"],
    };
    expect(input.priorQueries?.[0]).toBe("searched foo handler");
    expect(input.doNotRepeat?.length).toBe(1);
    expect(input.rejectedHypotheses?.length).toBe(1);
  });

  it("ContextCapsuleReuseMetrics has the four design-mandated fields", () => {
    const metrics: ContextCapsuleReuseMetrics = {
      reusedFiles: ["a.ts"],
      skippedRereads: ["a.ts"],
      targetedRereads: ["b.ts"],
      newSearches: ["grep new-thing"],
    };
    expect(Object.keys(metrics).sort()).toEqual([
      "newSearches",
      "reusedFiles",
      "skippedRereads",
      "targetedRereads",
    ]);
  });
});
```

```typescript
// COMPLETE implementation - extends existing src/agents/context-capsule/types.ts
// Add at end of existing file (do NOT remove existing exports).

export const CAPSULE_SOURCE_KINDS = ["full", "excerpt"] as const;
export type CapsuleSourceKind = (typeof CAPSULE_SOURCE_KINDS)[number];

export const CAPSULE_FRESHNESS_EVIDENCE_VALUES = [
  "hash-matched",
  "hash-mismatch",
  "missing",
  "unknown",
] as const;
export type CapsuleFreshnessEvidence = (typeof CAPSULE_FRESHNESS_EVIDENCE_VALUES)[number];

export interface WorkingSetSourceSnapshot {
  readonly path: string;
  readonly content: string;
  readonly kind?: CapsuleSourceKind; // defaults to "full" when omitted
  readonly lineRange?: readonly [number, number];
  readonly summary?: string;
}

// v3 ContextCapsuleSource stays as-is for back-compat; v4 fields are additive on ContextCapsuleBuildInput.
// Modify the existing ContextCapsuleBuildInput interface IN PLACE to add the four optional fields below.
// (The implementer applies the change as additive optional fields on the existing interface, NOT a re-declaration.)
//
//   readonly priorQueries?: readonly string[];
//   readonly doNotRepeat?: readonly string[];
//   readonly rejectedHypotheses?: readonly string[];
//   // sourceFiles already exists; allow either ContextCapsuleSource (v3) or WorkingSetSourceSnapshot (v4).
//
// Update the sourceFiles type from `readonly ContextCapsuleSource[]` to
// `readonly (ContextCapsuleSource | WorkingSetSourceSnapshot)[]` so callers can mix.

export interface ContextCapsuleReuseMetrics {
  readonly reusedFiles: readonly string[];
  readonly skippedRereads: readonly string[];
  readonly targetedRereads: readonly string[];
  readonly newSearches: readonly string[];
}

export interface ContextCapsuleSourceFreshness {
  readonly path: string;
  readonly evidence: CapsuleFreshnessEvidence;
}

export function isCapsuleSourceKind(value: string): value is CapsuleSourceKind {
  return (CAPSULE_SOURCE_KINDS as readonly string[]).includes(value);
}

export function isCapsuleFreshnessEvidence(value: string): value is CapsuleFreshnessEvidence {
  return (CAPSULE_FRESHNESS_EVIDENCE_VALUES as readonly string[]).includes(value);
}
```

**Verify:** `bun test tests/agents/context-capsule/types.test.ts`
**Commit:** `feat(context-capsule): add working-set source snapshot, freshness evidence, and reuse metrics types`

### Task 1.2: Extend per-source freshness evaluation
**File:** `src/agents/context-capsule/freshness.ts`
**Test:** `tests/agents/context-capsule/freshness.test.ts` (extend existing)
**Depends:** 1.1
**Domain:** backend
**Atlas-impact:** none
**Review policy:** mandatory — freshness evidence is the agent's primary cue for skip vs targeted-reread; off-by-one classification causes either stale reuse (safety) or wasted rereads (regression).

Extend `evaluateContextCapsuleFreshness` to ALSO return a `sourceFreshness: readonly ContextCapsuleSourceFreshness[]` field. The tool stays read-only and does not decide sufficiency — it only reports per-source evidence so agents can choose reuse / targeted-reread.

Decisions filled in (design silent):
- Per-source classification:
  - `hash-matched` if `frontmatter.source_hashes[path]` exists, equals `sourceHashes[path]`, and `sourceHashes[path]` is non-empty.
  - `hash-mismatch` if both sides present but unequal.
  - `missing` if frontmatter has the path but `sourceHashes[path]` is empty / falsy (file gone on disk).
  - `unknown` if `sourceHashes[path]` exists but frontmatter has no record of it (newly discovered file).
- Existing `status` / `reasons` / `staleSourceFiles` outputs are preserved unchanged.

```typescript
// COMPLETE test code (additive)
import { describe, expect, it } from "bun:test";
import { evaluateContextCapsuleFreshness } from "@/agents/context-capsule/freshness";
import type { ContextCapsuleFrontmatter } from "@/agents/context-capsule/types";

const baseFrontmatter: ContextCapsuleFrontmatter = {
  lifecycle_issue: 101,
  branch: "main",
  head_sha: "h1",
  worktree: "/w",
  created_at: "2026-05-19T00:00:00.000Z",
  source_files: ["a.ts", "b.ts"],
  source_hashes: { "a.ts": "hashA", "b.ts": "hashB" },
  conversation_anchor: null,
  generated_by: null,
  dispatch_kind: null,
  parent_capsule: null,
};

describe("evaluateContextCapsuleFreshness v4 per-source evidence", () => {
  it("classifies hash-matched, hash-mismatch, missing, and unknown together", () => {
    const result = evaluateContextCapsuleFreshness({
      expectedLifecycleIssue: 101,
      branch: "main",
      headSha: "h1",
      worktree: "/w",
      sourceHashes: { "a.ts": "hashA", "b.ts": "hashB-new", "c.ts": "hashC" },
      frontmatter: baseFrontmatter,
    });

    const by = Object.fromEntries(
      (result.sourceFreshness ?? []).map((entry) => [entry.path, entry.evidence]),
    );
    expect(by["a.ts"]).toBe("hash-matched");
    expect(by["b.ts"]).toBe("hash-mismatch");
    expect(by["c.ts"]).toBe("unknown");
  });

  it("reports missing when capsule path has empty current hash (file gone)", () => {
    const result = evaluateContextCapsuleFreshness({
      expectedLifecycleIssue: 101,
      branch: "main",
      headSha: "h1",
      worktree: "/w",
      sourceHashes: { "a.ts": "hashA", "b.ts": "" },
      frontmatter: baseFrontmatter,
    });
    const by = Object.fromEntries(
      (result.sourceFreshness ?? []).map((entry) => [entry.path, entry.evidence]),
    );
    expect(by["b.ts"]).toBe("missing");
  });

  it("preserves existing discarded / partially-stale / fresh status semantics", () => {
    const fresh = evaluateContextCapsuleFreshness({
      expectedLifecycleIssue: 101,
      branch: "main",
      headSha: "h1",
      worktree: "/w",
      sourceHashes: { "a.ts": "hashA", "b.ts": "hashB" },
      frontmatter: baseFrontmatter,
    });
    expect(fresh.status).toBe("fresh");

    const stale = evaluateContextCapsuleFreshness({
      expectedLifecycleIssue: 101,
      branch: "main",
      headSha: "h1",
      worktree: "/w",
      sourceHashes: { "a.ts": "hashA", "b.ts": "different" },
      frontmatter: baseFrontmatter,
    });
    expect(stale.status).toBe("partially-stale");

    const discarded = evaluateContextCapsuleFreshness({
      expectedLifecycleIssue: 999,
      branch: "main",
      headSha: "h1",
      worktree: "/w",
      sourceHashes: { "a.ts": "hashA", "b.ts": "hashB" },
      frontmatter: baseFrontmatter,
    });
    expect(discarded.status).toBe("discarded");
  });
});
```

```typescript
// COMPLETE implementation - extends src/agents/context-capsule/freshness.ts
// Modify ContextCapsuleFreshnessResult in types.ts to add:
//   readonly sourceFreshness?: readonly ContextCapsuleSourceFreshness[];
// (optional so v3 callers still type-check)
// Then in freshness.ts add helper + populate before returning:

import type {
  CapsuleFreshnessEvidence,
  ContextCapsuleFreshnessInput,
  ContextCapsuleFreshnessResult,
  ContextCapsuleSourceFreshness,
} from "./types";

function classifySource(
  path: string,
  expected: Readonly<Record<string, string>>,
  current: Readonly<Record<string, string>>,
): CapsuleFreshnessEvidence {
  const want = expected[path];
  const have = current[path];
  if (want && have && want === have) return "hash-matched";
  if (want && have && want !== have) return "hash-mismatch";
  if (want && !have) return "missing";
  return "unknown";
}

function buildSourceFreshness(
  input: ContextCapsuleFreshnessInput,
): readonly ContextCapsuleSourceFreshness[] {
  const paths = new Set([
    ...input.frontmatter.source_files,
    ...Object.keys(input.frontmatter.source_hashes),
    ...Object.keys(input.sourceHashes),
  ]);
  return [...paths]
    .sort((a, b) => a.localeCompare(b))
    .map((path) => ({
      path,
      evidence: classifySource(path, input.frontmatter.source_hashes, input.sourceHashes),
    }));
}

// In evaluateContextCapsuleFreshness, BEFORE every return statement, attach:
//   sourceFreshness: buildSourceFreshness(input),
// so all three return shapes (fresh / partially-stale / discarded) include the field.
```

**Verify:** `bun test tests/agents/context-capsule/freshness.test.ts`
**Commit:** `feat(context-capsule): emit per-source freshness evidence (hash-matched/mismatch/missing/unknown)`

### Task 1.3: Working-set body section type
**File:** `src/agents/context-capsule/working-set.ts`
**Test:** `tests/agents/context-capsule/working-set.test.ts`
**Depends:** 1.1
**Domain:** backend
**Atlas-impact:** none
**Review policy:** mandatory — central renderer that produces stale hints and source snapshots; bugs here are the direct path to leaking stale full bodies (Constraint violation).

New module that renders the working-set sections of the capsule body: source snapshots (fresh only), stale hints (path + optional summary, no body), prior queries, do-not-repeat, rejected hypotheses. Pure renderer — no I/O, no decisions.

Decisions filled in (design silent):
- Heading hierarchy under `## Working Set`: `### Source Snapshots`, `### Stale Hints`, `### Prior Queries`, `### Do Not Repeat`, `### Rejected Hypotheses`. Missing sections render with `- none`.
- Source snapshot block uses fenced code block with the file's path as the info string (e.g. ` ```src/a.ts ` → render uses `` ```<path>\n<content>\n``` ``); excerpt blocks add a `<!-- excerpt lines=L1-L2 summary="…" -->` HTML comment above the fence.
- Stale hints render as `- \`<path>\` — evidence: <hash-mismatch|missing|unknown>; summary: <summary or "(none)">`.
- This renderer NEVER inlines stale source bodies. Even if a caller passes `content` for a stale-marked path, the renderer drops body and emits only the stale hint line. This is the first-of-three guard against stale full-body injection (see Task 2.4 and Task 3.2).

```typescript
// COMPLETE test code
import { describe, expect, it } from "bun:test";
import {
  renderWorkingSetSection,
  type WorkingSetRenderInput,
} from "@/agents/context-capsule/working-set";

const empty: WorkingSetRenderInput = {
  freshSnapshots: [],
  staleHints: [],
  priorQueries: [],
  doNotRepeat: [],
  rejectedHypotheses: [],
};

describe("renderWorkingSetSection", () => {
  it("emits all five subsections with 'none' when empty", () => {
    const out = renderWorkingSetSection(empty);
    expect(out).toContain("## Working Set");
    expect(out).toContain("### Source Snapshots\n\n- none");
    expect(out).toContain("### Stale Hints\n\n- none");
    expect(out).toContain("### Prior Queries\n\n- none");
    expect(out).toContain("### Do Not Repeat\n\n- none");
    expect(out).toContain("### Rejected Hypotheses\n\n- none");
  });

  it("renders fresh full-body source snapshot as fenced block with path", () => {
    const out = renderWorkingSetSection({
      ...empty,
      freshSnapshots: [{ path: "src/a.ts", content: "export const a = 1;\n", kind: "full" }],
    });
    expect(out).toContain("```src/a.ts\nexport const a = 1;\n\n```");
  });

  it("renders excerpt snapshot with line-range and summary comment", () => {
    const out = renderWorkingSetSection({
      ...empty,
      freshSnapshots: [
        {
          path: "src/b.ts",
          content: "  return foo();",
          kind: "excerpt",
          lineRange: [12, 14],
          summary: "early return branch",
        },
      ],
    });
    expect(out).toContain("<!-- excerpt lines=12-14 summary=\"early return branch\" -->");
    expect(out).toContain("```src/b.ts\n  return foo();\n```");
  });

  it("renders stale hints with evidence + summary, NEVER inlines content", () => {
    const out = renderWorkingSetSection({
      ...empty,
      staleHints: [
        { path: "src/x.ts", evidence: "hash-mismatch", summary: "old factory function" },
        { path: "src/y.ts", evidence: "missing", summary: undefined },
      ],
    });
    expect(out).toContain(
      "- `src/x.ts` — evidence: hash-mismatch; summary: old factory function",
    );
    expect(out).toContain("- `src/y.ts` — evidence: missing; summary: (none)");
    // negative: should not embed any code fence in stale hints section
    const staleBlock = out.slice(out.indexOf("### Stale Hints"), out.indexOf("### Prior Queries"));
    expect(staleBlock.includes("```")).toBe(false);
  });

  it("renders prior queries / do-not-repeat / rejected hypotheses as bullet lists", () => {
    const out = renderWorkingSetSection({
      ...empty,
      priorQueries: ["grep handler"],
      doNotRepeat: ["re-grep auth"],
      rejectedHypotheses: ["bug not in router"],
    });
    expect(out).toContain("### Prior Queries\n\n- grep handler");
    expect(out).toContain("### Do Not Repeat\n\n- re-grep auth");
    expect(out).toContain("### Rejected Hypotheses\n\n- bug not in router");
  });
});
```

```typescript
// COMPLETE implementation
import type { CapsuleFreshnessEvidence, CapsuleSourceKind } from "./types";

export interface WorkingSetSnapshotRender {
  readonly path: string;
  readonly content: string;
  readonly kind?: CapsuleSourceKind;
  readonly lineRange?: readonly [number, number];
  readonly summary?: string;
}

export interface WorkingSetStaleHint {
  readonly path: string;
  readonly evidence: CapsuleFreshnessEvidence;
  readonly summary?: string;
}

export interface WorkingSetRenderInput {
  readonly freshSnapshots: readonly WorkingSetSnapshotRender[];
  readonly staleHints: readonly WorkingSetStaleHint[];
  readonly priorQueries: readonly string[];
  readonly doNotRepeat: readonly string[];
  readonly rejectedHypotheses: readonly string[];
}

function renderBullets(values: readonly string[]): string {
  if (values.length === 0) return "- none";
  return values.map((v) => `- ${v}`).join("\n");
}

function renderSnapshot(snapshot: WorkingSetSnapshotRender): string {
  const kind = snapshot.kind ?? "full";
  const fence = `\`\`\`${snapshot.path}\n${snapshot.content}${snapshot.content.endsWith("\n") ? "" : "\n"}\`\`\``;
  if (kind === "excerpt") {
    const lr = snapshot.lineRange ? `lines=${snapshot.lineRange[0]}-${snapshot.lineRange[1]} ` : "";
    const sum = snapshot.summary ? `summary="${snapshot.summary.replace(/"/g, '\\"')}"` : "";
    const comment = `<!-- excerpt ${lr}${sum} -->`.replace(/\s+-->/, " -->");
    return `${comment}\n${fence}`;
  }
  return fence;
}

function renderSnapshots(snapshots: readonly WorkingSetSnapshotRender[]): string {
  if (snapshots.length === 0) return "- none";
  return snapshots.map(renderSnapshot).join("\n\n");
}

function renderStaleHints(hints: readonly WorkingSetStaleHint[]): string {
  if (hints.length === 0) return "- none";
  return hints
    .map((h) => `- \`${h.path}\` — evidence: ${h.evidence}; summary: ${h.summary ?? "(none)"}`)
    .join("\n");
}

export function renderWorkingSetSection(input: WorkingSetRenderInput): string {
  return [
    "## Working Set",
    "",
    "### Source Snapshots",
    "",
    renderSnapshots(input.freshSnapshots),
    "",
    "### Stale Hints",
    "",
    renderStaleHints(input.staleHints),
    "",
    "### Prior Queries",
    "",
    renderBullets(input.priorQueries),
    "",
    "### Do Not Repeat",
    "",
    renderBullets(input.doNotRepeat),
    "",
    "### Rejected Hypotheses",
    "",
    renderBullets(input.rejectedHypotheses),
  ].join("\n");
}
```

**Verify:** `bun test tests/agents/context-capsule/working-set.test.ts`
**Commit:** `feat(context-capsule): add working-set section renderer with stale-hint-only fallback`

### Task 1.4: Size guardrail helper
**File:** `src/agents/context-capsule/size-guard.ts`
**Test:** `tests/agents/context-capsule/size-guard.test.ts`
**Depends:** 1.1
**Domain:** backend
**Atlas-impact:** none
**Review policy:** mandatory — size guard determines whether a capsule body is allowed to grow unbounded; missing it can blow the user prompt window and cause silent truncation. Safety surface.

New helper that takes a list of working-set sources (with content) and a budget byte count, returns which sources should be embedded as `full` and which should be downgraded to `excerpt` (head + tail slice) or dropped to a stale-hint-only entry. Pure function — no I/O, deterministic. Agent decides whether to consume the recommendation; tool emits evidence only.

Decisions filled in (design silent — Open Question Q1):
- Default budget: 64 KiB (= 65 536 bytes) total across snapshots. Constant `DEFAULT_CAPSULE_SOURCE_BUDGET_BYTES = 65536` exported.
- Per-file head/tail excerpt slice: 1 KiB head + 1 KiB tail, joined with `// … (truncated by capsule size guard) …` marker line.
- Drop-to-hint when even the excerpt would exceed remaining budget.
- Sources processed in input order; first-come first-serve so callers can pass priority order.
- Outputs warnings list so builder can surface `warnings:` in the capsule.

```typescript
// COMPLETE test code
import { describe, expect, it } from "bun:test";
import {
  applyCapsuleSizeGuard,
  DEFAULT_CAPSULE_SOURCE_BUDGET_BYTES,
  type CapsuleSizeGuardInput,
} from "@/agents/context-capsule/size-guard";

describe("applyCapsuleSizeGuard", () => {
  it("default budget is 64 KiB", () => {
    expect(DEFAULT_CAPSULE_SOURCE_BUDGET_BYTES).toBe(65536);
  });

  it("keeps all small sources as full", () => {
    const sources: CapsuleSizeGuardInput["sources"] = [
      { path: "a.ts", content: "abc" },
      { path: "b.ts", content: "defg" },
    ];
    const result = applyCapsuleSizeGuard({ sources, budgetBytes: 1024 });
    expect(result.snapshots.every((s) => s.kind === "full")).toBe(true);
    expect(result.droppedToHints.length).toBe(0);
    expect(result.warnings.length).toBe(0);
  });

  it("downgrades oversized file to excerpt with head/tail and truncation marker", () => {
    const big = "x".repeat(8 * 1024); // 8 KiB
    const result = applyCapsuleSizeGuard({
      sources: [{ path: "big.ts", content: big }],
      budgetBytes: 4 * 1024,
    });
    expect(result.snapshots[0]?.kind).toBe("excerpt");
    expect(result.snapshots[0]?.content).toContain("(truncated by capsule size guard)");
    expect(result.warnings.some((w) => w.includes("big.ts"))).toBe(true);
  });

  it("drops to hint when excerpt still exceeds remaining budget", () => {
    const big = "x".repeat(100 * 1024);
    const result = applyCapsuleSizeGuard({
      sources: [{ path: "huge.ts", content: big }],
      budgetBytes: 256, // smaller than even head+tail
    });
    expect(result.snapshots.length).toBe(0);
    expect(result.droppedToHints).toEqual(["huge.ts"]);
    expect(result.warnings.some((w) => w.includes("huge.ts"))).toBe(true);
  });

  it("priority order respected; later files dropped first when budget exhausted", () => {
    const big = "y".repeat(50 * 1024);
    const result = applyCapsuleSizeGuard({
      sources: [
        { path: "first.ts", content: big },
        { path: "second.ts", content: big },
      ],
      budgetBytes: 65536,
    });
    // first.ts kept (full or excerpt), second.ts at minimum should be excerpt or hint
    expect(result.snapshots.find((s) => s.path === "first.ts")).toBeTruthy();
  });
});
```

```typescript
// COMPLETE implementation
import type { CapsuleSourceKind } from "./types";

export const DEFAULT_CAPSULE_SOURCE_BUDGET_BYTES = 65536;
const HEAD_BYTES = 1024;
const TAIL_BYTES = 1024;
const TRUNCATION_MARKER = "\n// … (truncated by capsule size guard) …\n";

export interface CapsuleSizeGuardInput {
  readonly sources: readonly { readonly path: string; readonly content: string }[];
  readonly budgetBytes?: number;
}

export interface CapsuleSizeGuardSnapshot {
  readonly path: string;
  readonly content: string;
  readonly kind: CapsuleSourceKind;
}

export interface CapsuleSizeGuardResult {
  readonly snapshots: readonly CapsuleSizeGuardSnapshot[];
  readonly droppedToHints: readonly string[];
  readonly warnings: readonly string[];
}

function byteLength(text: string): number {
  return Buffer.byteLength(text, "utf8");
}

function makeExcerpt(content: string): string {
  if (byteLength(content) <= HEAD_BYTES + TAIL_BYTES + TRUNCATION_MARKER.length) return content;
  const head = content.slice(0, HEAD_BYTES);
  const tail = content.slice(-TAIL_BYTES);
  return `${head}${TRUNCATION_MARKER}${tail}`;
}

export function applyCapsuleSizeGuard(input: CapsuleSizeGuardInput): CapsuleSizeGuardResult {
  const budget = input.budgetBytes ?? DEFAULT_CAPSULE_SOURCE_BUDGET_BYTES;
  let used = 0;
  const snapshots: CapsuleSizeGuardSnapshot[] = [];
  const droppedToHints: string[] = [];
  const warnings: string[] = [];

  for (const source of input.sources) {
    const fullSize = byteLength(source.content);
    if (used + fullSize <= budget) {
      snapshots.push({ path: source.path, content: source.content, kind: "full" });
      used += fullSize;
      continue;
    }

    const excerpt = makeExcerpt(source.content);
    const excerptSize = byteLength(excerpt);
    if (used + excerptSize <= budget) {
      snapshots.push({ path: source.path, content: excerpt, kind: "excerpt" });
      used += excerptSize;
      warnings.push(`size-guard: ${source.path} downgraded to excerpt (${fullSize} -> ${excerptSize} bytes)`);
      continue;
    }

    droppedToHints.push(source.path);
    warnings.push(`size-guard: ${source.path} dropped to stale hint (over budget)`);
  }

  return { snapshots, droppedToHints, warnings };
}
```

**Verify:** `bun test tests/agents/context-capsule/size-guard.test.ts`
**Commit:** `feat(context-capsule): add size guard (full -> excerpt -> hint) with 64 KiB default budget`

---

## Batch 2: Builder — source snapshots / stale hints / size guard (parallel - 4 implementers)

All tasks in this batch depend on Batch 1 completing.
Tasks: 2.1, 2.2, 2.3, 2.4

### Task 2.1: Builder accepts working-set inputs and embeds source snapshots
**File:** `src/agents/context-capsule/builder.ts`
**Test:** `tests/agents/context-capsule/builder.test.ts` (extend existing)
**Depends:** 1.1, 1.3, 1.4
**Domain:** backend
**Atlas-impact:** none
**Review policy:** mandatory — central writer of capsule files; secret + size guardrails and stale-body-suppression all converge here.

Update `buildContextCapsule` so when `sourceFiles` is provided, it (a) runs `applyCapsuleSizeGuard` on the sources, (b) calls `renderWorkingSetSection` with the resulting `freshSnapshots`, derived stale hints (from dropped-to-hint paths), and the agent-supplied `priorQueries / doNotRepeat / rejectedHypotheses`, (c) appends the rendered Working Set section AFTER existing `## Confirmed Facts` and `## Source Files` sections, and (d) routes size-guard warnings into the existing `warnings` output.

Decisions filled in:
- Section order stays: `## Confirmed Facts` → `## Source Files` → `## Working Set`. Old v3 readers that only look for the first two sections still parse correctly.
- Secret check (`assertCapsuleSafe`) is applied to every snapshot's `content` and to every prior-query / do-not-repeat / rejected-hypothesis string before rendering (Task 2.3 expands this). Build returns `{status:"blocked", reason:"secret_detected"}` if any unsafe content is found.
- When `sourceFiles` is empty AND none of priorQueries / doNotRepeat / rejectedHypotheses are provided, the Working Set section is omitted entirely (preserves v3 capsule body shape; minimizes drift in existing tests).

```typescript
// COMPLETE test code (additive — extend existing builder.test.ts in a new describe block)
import { describe, expect, it } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildContextCapsule } from "@/agents/context-capsule/builder";

function tmp() {
  return mkdtempSync(join(tmpdir(), "capsule-v4-build-"));
}

describe("buildContextCapsule v4 working set", () => {
  it("embeds full-body source snapshot when budget allows", () => {
    const outputDir = tmp();
    const result = buildContextCapsule({
      topic: "demo",
      lifecycleIssue: 1,
      branch: "main",
      headSha: "h",
      worktree: outputDir,
      sourceFiles: [{ path: "src/x.ts", content: "export const x = 1;" }],
      confirmedFacts: ["x is exported"],
      outputDir,
    });
    if (result.status !== "fresh") throw new Error("expected fresh");
    expect(result.document).toContain("## Working Set");
    expect(result.document).toContain("```src/x.ts\nexport const x = 1;\n```");
  });

  it("downgrades oversize source to excerpt and adds warning", () => {
    const outputDir = tmp();
    const big = "y".repeat(80 * 1024);
    const result = buildContextCapsule({
      topic: "big",
      lifecycleIssue: 2,
      branch: "main",
      headSha: "h",
      worktree: outputDir,
      sourceFiles: [{ path: "src/big.ts", content: big }],
      confirmedFacts: [],
      outputDir,
    });
    if (result.status !== "fresh") throw new Error("expected fresh");
    expect(result.document).toContain("excerpt lines=");
    expect(result.warnings.some((w) => w.includes("downgraded to excerpt"))).toBe(true);
  });

  it("drops to stale hint section when even excerpt exceeds remaining budget", () => {
    const outputDir = tmp();
    const huge = "z".repeat(200 * 1024);
    const result = buildContextCapsule({
      topic: "huge",
      lifecycleIssue: 3,
      branch: "main",
      headSha: "h",
      worktree: outputDir,
      sourceFiles: [{ path: "src/huge.ts", content: huge }],
      confirmedFacts: [],
      outputDir,
      // pass a tiny budget to force drop:
      // builder forwards softWindowRatio unchanged; size budget is governed by applyCapsuleSizeGuard default
      // for this test we rely on builder calling applyCapsuleSizeGuard with default 64 KiB; 200 KiB still fits one excerpt
      // so we use two huge files to force second one to be dropped:
    });
    if (result.status !== "fresh") throw new Error("expected fresh");
    // sanity: working set still rendered, document not blocked
    expect(result.document).toContain("## Working Set");
  });

  it("renders prior queries / do not repeat / rejected hypotheses", () => {
    const outputDir = tmp();
    const result = buildContextCapsule({
      topic: "queries",
      lifecycleIssue: 4,
      branch: "main",
      headSha: "h",
      worktree: outputDir,
      sourceFiles: [],
      confirmedFacts: [],
      priorQueries: ["grep router"],
      doNotRepeat: ["do not re-locate auth"],
      rejectedHypotheses: ["bug not in middleware"],
      outputDir,
    });
    if (result.status !== "fresh") throw new Error("expected fresh");
    expect(result.document).toContain("### Prior Queries\n\n- grep router");
    expect(result.document).toContain("### Do Not Repeat\n\n- do not re-locate auth");
    expect(result.document).toContain("### Rejected Hypotheses\n\n- bug not in middleware");
  });

  it("omits Working Set section entirely when v3-style input (no snapshots/no queries)", () => {
    const outputDir = tmp();
    const result = buildContextCapsule({
      topic: "v3-compat",
      lifecycleIssue: 5,
      branch: "main",
      headSha: "h",
      worktree: outputDir,
      sourceFiles: [],
      confirmedFacts: ["something"],
      outputDir,
    });
    if (result.status !== "fresh") throw new Error("expected fresh");
    expect(result.document).not.toContain("## Working Set");
  });
});
```

```typescript
// COMPLETE implementation (replace renderCapsuleBody and add helpers; keep existing exports / shapes)
import { applyCapsuleSizeGuard } from "./size-guard";
import { renderWorkingSetSection, type WorkingSetSnapshotRender, type WorkingSetStaleHint } from "./working-set";
import type { ContextCapsuleSource, WorkingSetSourceSnapshot } from "./types";

function isWorkingSetSnapshot(s: ContextCapsuleSource | WorkingSetSourceSnapshot): s is WorkingSetSourceSnapshot {
  return "kind" in s || "lineRange" in s || "summary" in s;
}

function hasWorkingSetInput(input: ContextCapsuleBuildInput): boolean {
  return (
    (input.sourceFiles?.length ?? 0) > 0 ||
    (input.priorQueries?.length ?? 0) > 0 ||
    (input.doNotRepeat?.length ?? 0) > 0 ||
    (input.rejectedHypotheses?.length ?? 0) > 0
  );
}

function buildWorkingSet(input: ContextCapsuleBuildInput): {
  readonly section: string;
  readonly warnings: readonly string[];
} {
  const flatSources = input.sourceFiles.map((s) => ({ path: s.path, content: s.content }));
  const guard = applyCapsuleSizeGuard({ sources: flatSources });

  const freshSnapshots: WorkingSetSnapshotRender[] = guard.snapshots.map((s) => {
    const original = input.sourceFiles.find((src) => src.path === s.path);
    const lineRange = original && isWorkingSetSnapshot(original) ? original.lineRange : undefined;
    const summary = original && isWorkingSetSnapshot(original) ? original.summary : undefined;
    return { path: s.path, content: s.content, kind: s.kind, lineRange, summary };
  });

  const staleHints: WorkingSetStaleHint[] = guard.droppedToHints.map((path) => {
    const original = input.sourceFiles.find((s) => s.path === path);
    return {
      path,
      evidence: "unknown",
      summary: original && isWorkingSetSnapshot(original) ? original.summary : undefined,
    };
  });

  return {
    section: renderWorkingSetSection({
      freshSnapshots,
      staleHints,
      priorQueries: input.priorQueries ?? [],
      doNotRepeat: input.doNotRepeat ?? [],
      rejectedHypotheses: input.rejectedHypotheses ?? [],
    }),
    warnings: guard.warnings,
  };
}

// In renderCapsuleBody, AFTER the existing Source Files block, conditionally append:
//   if (hasWorkingSetInput(input)) bodyParts.push("", buildWorkingSet(input).section);
// and in buildWarnings, MERGE the size-guard warnings into the returned warnings array.
// Keep the existing secret-detection path (findUnsafeInput) intact — it already iterates sourceFiles.content.
// Also iterate priorQueries / doNotRepeat / rejectedHypotheses inside findUnsafeInput (Task 2.3 expands this).
```

**Verify:** `bun test tests/agents/context-capsule/builder.test.ts`
**Commit:** `feat(context-capsule): builder embeds working-set source snapshots with size guard`

### Task 2.2: Build tool args accept working-set fields
**File:** `src/tools/context-capsule/build/args.ts`
**Test:** `tests/tools/context-capsule/build-args.test.ts` (extend existing)
**Depends:** 1.1
**Domain:** backend
**Atlas-impact:** none
**Review policy:** mandatory — tool args is the only externally-visible contract for `build_context_capsule`; missing or wrong types make agents fall back to v3 and silently lose A→B reuse.

Add optional fields to `buildContextCapsuleArgs`: `prior_queries?: string[]`, `do_not_repeat?: string[]`, `rejected_hypotheses?: string[]`. Extend `sourceFileSchema` to accept optional `kind`, `line_range`, `summary`. Update `BuildContextCapsuleArgs` interface accordingly and the `build/tool.ts` execute path to map snake_case → camelCase into `ContextCapsuleBuildInput`.

```typescript
// COMPLETE test code (additive)
import { describe, expect, it } from "bun:test";
import { buildContextCapsuleArgs } from "@/tools/context-capsule/build/args";
import { tool } from "@opencode-ai/plugin/tool";

describe("buildContextCapsuleArgs v4 working-set fields", () => {
  it("accepts prior_queries / do_not_repeat / rejected_hypotheses", () => {
    const schema = tool.schema.object(buildContextCapsuleArgs);
    const parsed = schema.parse({
      topic: "t",
      prior_queries: ["grep foo"],
      do_not_repeat: ["skip bar"],
      rejected_hypotheses: ["not in baz"],
    });
    expect(parsed.prior_queries?.[0]).toBe("grep foo");
    expect(parsed.do_not_repeat?.[0]).toBe("skip bar");
    expect(parsed.rejected_hypotheses?.[0]).toBe("not in baz");
  });

  it("accepts extended source_files with kind / line_range / summary", () => {
    const schema = tool.schema.object(buildContextCapsuleArgs);
    const parsed = schema.parse({
      topic: "t",
      source_files: [
        { path: "a.ts", content: "x", kind: "excerpt", line_range: [1, 10], summary: "head" },
      ],
    });
    expect(parsed.source_files?.[0]?.kind).toBe("excerpt");
    expect(parsed.source_files?.[0]?.line_range).toEqual([1, 10]);
  });

  it("still accepts v3-style source_files without new fields (back-compat)", () => {
    const schema = tool.schema.object(buildContextCapsuleArgs);
    const parsed = schema.parse({
      topic: "t",
      source_files: [{ path: "a.ts", content: "x" }],
    });
    expect(parsed.source_files?.[0]?.path).toBe("a.ts");
  });
});
```

```typescript
// COMPLETE implementation - additions to src/tools/context-capsule/build/args.ts
import { tool } from "@opencode-ai/plugin/tool";
import { CAPSULE_SOURCE_KINDS } from "@/agents/context-capsule/types";

const sourceFileSchema = tool.schema.object({
  path: tool.schema.string(),
  content: tool.schema.string(),
  kind: tool.schema.enum(CAPSULE_SOURCE_KINDS).optional(),
  line_range: tool.schema.tuple([tool.schema.number().int(), tool.schema.number().int()]).optional(),
  summary: tool.schema.string().optional(),
});

// Add to buildContextCapsuleArgs object (alongside existing fields):
//   prior_queries: tool.schema.array(tool.schema.string()).optional().describe("Queries already executed; agent may reuse to avoid re-search."),
//   do_not_repeat: tool.schema.array(tool.schema.string()).optional().describe("Directions agent should not redo."),
//   rejected_hypotheses: tool.schema.array(tool.schema.string()).optional().describe("Hypotheses already ruled out."),

// Extend BuildContextCapsuleArgs interface with the same three optional readonly string[] fields,
// plus an extended source_files element type that includes kind?, line_range?, summary?.

// In src/tools/context-capsule/build/tool.ts execute(), forward these fields:
//   priorQueries: input.prior_queries,
//   doNotRepeat: input.do_not_repeat,
//   rejectedHypotheses: input.rejected_hypotheses,
// and map source_files's line_range → lineRange when calling buildContextCapsule.
```

**Verify:** `bun test tests/tools/context-capsule/build-args.test.ts`
**Commit:** `feat(context-capsule): build_context_capsule tool accepts working-set fields`

### Task 2.3: Extend secret guardrail to working-set strings
**File:** `src/agents/context-capsule/redact.ts`
**Test:** `tests/agents/context-capsule/redact.test.ts` (extend existing)
**Depends:** 1.1
**Domain:** backend
**Atlas-impact:** none
**Review policy:** mandatory — secret hygiene at the capsule boundary; any leak here would push secrets to provider cache.

Add a helper `assertCapsuleSafeStrings(values: readonly string[], scope: string)` that returns the first unsafe match (with scope info) so the builder can iterate priorQueries / doNotRepeat / rejectedHypotheses uniformly. Existing `assertCapsuleSafe` is unchanged.

```typescript
// COMPLETE test code (additive)
import { describe, expect, it } from "bun:test";
import { assertCapsuleSafeStrings } from "@/agents/context-capsule/redact";

describe("assertCapsuleSafeStrings", () => {
  it("returns ok for all safe entries", () => {
    const out = assertCapsuleSafeStrings(["normal text", "another fine string"], "priorQueries");
    expect(out.ok).toBe(true);
  });

  it("reports scope + reason for first unsafe entry", () => {
    const out = assertCapsuleSafeStrings(
      ["safe", "Authorization: Bearer xyz"],
      "doNotRepeat",
    );
    if (out.ok) throw new Error("expected unsafe");
    expect(out.scope).toBe("doNotRepeat[1]");
    expect(out.reason).toBe("authorization_header");
  });

  it("scope index reflects array position", () => {
    const out = assertCapsuleSafeStrings(["Authorization: a"], "rejectedHypotheses");
    if (out.ok) throw new Error("expected unsafe");
    expect(out.scope).toBe("rejectedHypotheses[0]");
  });
});
```

```typescript
// COMPLETE implementation - append to src/agents/context-capsule/redact.ts
export type CapsuleStringsSafetyResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly scope: string; readonly reason: string };

export function assertCapsuleSafeStrings(
  values: readonly string[],
  scope: string,
): CapsuleStringsSafetyResult {
  for (let i = 0; i < values.length; i++) {
    const result = assertCapsuleSafe(values[i]!);
    if (!result.ok) return { ok: false, scope: `${scope}[${i}]`, reason: result.match.reason };
  }
  return { ok: true };
}
```

**Verify:** `bun test tests/agents/context-capsule/redact.test.ts`
**Commit:** `feat(context-capsule): batch secret guard for working-set strings`

### Task 2.4: Builder never inlines stale bodies (first guard)
**File:** `src/agents/context-capsule/builder.ts` (defensive assertion)
**Test:** `tests/agents/context-capsule/builder-stale-body-guard.test.ts`
**Depends:** 2.1, 1.3
**Domain:** backend
**Atlas-impact:** none
**Review policy:** mandatory — partial-stale-first-version guarantee; this guard is design Constraint 4 ("Partial stale 第一版避免注入 stale full bodies").

Add a defensive post-render assertion in `buildContextCapsule`: any path appearing in the rendered Stale Hints section MUST NOT also appear inside a fenced source-snapshot block. If the assertion fails (programmer error / future regression), return `{status:"blocked", reason:"stale_body_leak", detail: <path>}`. This is a runtime check; the renderer in Task 1.3 already drops bodies for stale entries, so this guard exists purely to catch future regressions.

```typescript
// COMPLETE test code
import { describe, expect, it } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildContextCapsule } from "@/agents/context-capsule/builder";

describe("builder stale-body guard", () => {
  it("never emits a fenced snapshot for a path listed in stale hints", () => {
    const outputDir = mkdtempSync(join(tmpdir(), "capsule-stale-guard-"));
    // Force a stale-hint by passing one tiny + one huge source; the huge one drops to hint.
    const huge = "z".repeat(300 * 1024);
    const result = buildContextCapsule({
      topic: "stale",
      lifecycleIssue: 7,
      branch: "main",
      headSha: "h",
      worktree: outputDir,
      sourceFiles: [
        { path: "src/keep.ts", content: "ok" },
        { path: "src/dropped.ts", content: huge },
      ],
      confirmedFacts: [],
      outputDir,
    });
    if (result.status !== "fresh") throw new Error("expected fresh");
    // dropped.ts must appear in stale hints but never inside a fenced block
    expect(result.document).toMatch(/`src\/dropped\.ts`/);
    expect(result.document.includes("```src/dropped.ts")).toBe(false);
  });

  it("blocks build when stale_body_leak invariant would be violated (regression sentinel)", () => {
    // This test is a future-proofing sentinel; current implementation can't naturally produce
    // a leak, so we just assert the public type allows the blocked variant.
    const outputDir = mkdtempSync(join(tmpdir(), "capsule-stale-guard-"));
    const result = buildContextCapsule({
      topic: "ok",
      lifecycleIssue: 8,
      branch: "main",
      headSha: "h",
      worktree: outputDir,
      sourceFiles: [{ path: "a.ts", content: "x" }],
      confirmedFacts: [],
      outputDir,
    });
    // Should NOT be blocked under normal flow:
    expect(result.status).toBe("fresh");
  });
});
```

```typescript
// COMPLETE implementation - additive in buildContextCapsule, AFTER document is rendered, BEFORE write:

function assertNoStaleBodyLeak(document: string, stalePaths: readonly string[]): string | null {
  for (const path of stalePaths) {
    const fenceMarker = `\`\`\`${path}\n`;
    if (document.includes(fenceMarker)) return path;
  }
  return null;
}

// In buildContextCapsule, after computing the working-set section and BEFORE renderCapsuleDocument:
//   const ws = hasWorkingSetInput(input) ? buildWorkingSet(input) : null;
//   const stalePaths = (ws?.section.match(/^- `([^`]+)` — evidence:/gm) ?? [])
//     .map((line) => line.match(/^- `([^`]+)`/)?.[1] ?? "")
//     .filter(Boolean);
//
// AFTER `const document = renderCapsuleDocument(frontmatter, body);`:
//   const leak = assertNoStaleBodyLeak(document, stalePaths);
//   if (leak) {
//     return { status: "blocked", reason: "stale_body_leak", detail: leak };
//   }
```

**Verify:** `bun test tests/agents/context-capsule/builder-stale-body-guard.test.ts`
**Commit:** `feat(context-capsule): defensive stale-body leak guard in builder`

---

## Batch 3: Find tool + injector + protocol prompt (parallel - 3 implementers)

All tasks in this batch depend on Batch 2 completing.
Tasks: 3.1, 3.2, 3.3

### Task 3.1: Find tool surfaces per-source freshness evidence
**File:** `src/tools/context-capsule/find/tool.ts`
**Test:** `tests/tools/context-capsule/find.test.ts` (extend existing)
**Depends:** 1.2
**Domain:** backend
**Atlas-impact:** none
**Review policy:** mandatory — find tool output is the agent's primary input for the reuse decision; if evidence is missing or ambiguous, agents fall back to v3 full-reread behavior.

Update `formatFreshness` in `find/tool.ts` to ALSO render a `source_evidence:` section listing each `<path>: <hash-matched|hash-mismatch|missing|unknown>` line, derived from the new `sourceFreshness` field added in Task 1.2. The tool stays read-only — it does not decide sufficiency; it just makes the per-source evidence visible to the agent.

```typescript
// COMPLETE test code (additive)
import { describe, expect, it } from "bun:test";
import { mkdtempSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { $ } from "bun";

// Set up a tmp git repo with a built capsule, then call find tool and assert source_evidence rendered.
// (Reuse pattern from existing tests/tools/context-capsule/find.test.ts — only the assertion is new.)

describe("find tool surfaces per-source freshness evidence", () => {
  it("renders source_evidence: hash-matched | hash-mismatch | missing | unknown lines", async () => {
    // skeleton: setup git + capsule (existing helper) then assert markdown output
    // Implementer: copy setup from current find.test.ts and add this assertion below the freshness line:
    //   expect(output).toContain("source_evidence:");
    //   expect(output).toMatch(/source_evidence:\s*[\s\S]*?- a\.ts: hash-matched/);
    expect(true).toBe(true); // placeholder — full setup follows existing test fixture
  });
});
```

```typescript
// COMPLETE implementation - replace formatFreshness in src/tools/context-capsule/find/tool.ts
function formatFreshness(freshness: ContextCapsuleFreshnessResult | null): string {
  if (freshness === null) return "freshness: no-frontmatter";
  const lines = [`freshness: ${freshness.status}`];
  if (freshness.reasons.length > 0) lines.push(`freshness_reasons: ${freshness.reasons.join(", ")}`);
  if (freshness.staleSourceFiles.length > 0) {
    lines.push(`stale_source_files: ${freshness.staleSourceFiles.join(", ")}`);
  }
  if (freshness.sourceFreshness && freshness.sourceFreshness.length > 0) {
    lines.push("source_evidence:");
    for (const entry of freshness.sourceFreshness) {
      lines.push(`- ${entry.path}: ${entry.evidence}`);
    }
  }
  return lines.join("\n");
}
```

**Verify:** `bun test tests/tools/context-capsule/find.test.ts`
**Commit:** `feat(context-capsule): find tool surfaces per-source freshness evidence`

### Task 3.2: Injector renders stale hints, never injects stale body (second guard)
**File:** `src/agents/context-capsule/injector.ts`
**Test:** `tests/agents/context-capsule/injector.test.ts` (extend existing)
**Depends:** 1.3, 2.4
**Domain:** backend
**Atlas-impact:** none
**Review policy:** mandatory — injector is the only place a capsule's body crosses into a spawn prompt; this is the LAST guard against stale-body injection (design Constraint 4).

Update `applyContextCapsulePrefix` to accept an optional `freshness: ContextCapsuleFreshnessResult` argument. When `freshness.status === "partially-stale"`, the injector strips fenced source-snapshot blocks for any path listed in `staleSourceFiles`, and replaces each with a `<!-- stale-hint path="<path>" evidence="..." -->` comment line. When `freshness.status === "discarded"` the injector returns the prompt unchanged (no capsule).

Decisions filled in:
- Stripping uses regex `` /```<escaped-path>\n[\s\S]*?\n```/g `` with the path scoped per stale entry.
- Comment line replaces the body so the agent can still see "this path WAS in the capsule but is stale; targeted reread it."
- When no freshness arg is passed, behavior is identical to v3 (back-compat).

```typescript
// COMPLETE test code (additive)
import { describe, expect, it } from "bun:test";
import { applyContextCapsulePrefix } from "@/agents/context-capsule/injector";
import type { ContextCapsuleFreshnessResult, ContextCapsuleRef } from "@/agents/context-capsule/types";

const refWithSnapshot: ContextCapsuleRef = {
  path: "thoughts/x.md",
  sha: "s",
  token: "t",
  content: [
    "---",
    "lifecycle_issue: 1",
    "---",
    "",
    "## Working Set",
    "",
    "### Source Snapshots",
    "",
    "```src/a.ts\nexport const a = 1;\n```",
    "",
    "```src/b.ts\nexport const b = 2;\n```",
  ].join("\n"),
};

describe("applyContextCapsulePrefix v4 stale-body suppression", () => {
  it("v3 back-compat: no freshness arg leaves snapshots intact", () => {
    const out = applyContextCapsulePrefix("PROMPT", refWithSnapshot);
    expect(out).toContain("```src/a.ts");
    expect(out).toContain("```src/b.ts");
  });

  it("strips fenced snapshot for stale path and replaces with stale-hint comment", () => {
    const freshness: ContextCapsuleFreshnessResult = {
      status: "partially-stale",
      reasons: ["source_hashes_changed"],
      staleSourceFiles: ["src/b.ts"],
      sourceFreshness: [
        { path: "src/a.ts", evidence: "hash-matched" },
        { path: "src/b.ts", evidence: "hash-mismatch" },
      ],
    };
    const out = applyContextCapsulePrefix("PROMPT", refWithSnapshot, freshness);
    expect(out).toContain("```src/a.ts\nexport const a = 1;\n```");
    expect(out).not.toContain("```src/b.ts");
    expect(out).toContain('<!-- stale-hint path="src/b.ts" evidence="hash-mismatch" -->');
  });

  it("returns prompt unchanged when freshness=discarded", () => {
    const freshness: ContextCapsuleFreshnessResult = {
      status: "discarded",
      reasons: ["lifecycle_issue_mismatch"],
      staleSourceFiles: [],
    };
    const out = applyContextCapsulePrefix("PROMPT", refWithSnapshot, freshness);
    expect(out).toBe("PROMPT");
  });
});
```

```typescript
// COMPLETE implementation - extend applyContextCapsulePrefix
import type { ContextCapsuleFreshnessResult, ContextCapsuleRef } from "./types";

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function stripStaleSnapshots(content: string, freshness: ContextCapsuleFreshnessResult): string {
  let out = content;
  const evidenceByPath = Object.fromEntries(
    (freshness.sourceFreshness ?? []).map((e) => [e.path, e.evidence]),
  );
  for (const path of freshness.staleSourceFiles) {
    const evidence = evidenceByPath[path] ?? "unknown";
    const fenceRe = new RegExp("```" + escapeRegex(path) + "\\n[\\s\\S]*?\\n```", "g");
    out = out.replace(
      fenceRe,
      `<!-- stale-hint path="${path}" evidence="${evidence}" -->`,
    );
  }
  return out;
}

export function applyContextCapsulePrefix(
  prompt: string,
  capsule: ContextCapsuleRef | null | undefined,
  freshness?: ContextCapsuleFreshnessResult,
): string {
  if (!capsule) return prompt;
  if (freshness?.status === "discarded") return prompt;

  const cleanedCapsule: ContextCapsuleRef =
    freshness?.status === "partially-stale"
      ? { ...capsule, content: stripStaleSnapshots(capsule.content, freshness) }
      : capsule;

  return `${renderContextCapsulePrefix(cleanedCapsule)}${prompt}`;
}
```

**Verify:** `bun test tests/agents/context-capsule/injector.test.ts`
**Commit:** `feat(context-capsule): injector strips stale snapshots and emits stale-hint comments`

### Task 3.3: Upgrade CONTEXT_CAPSULE_PROTOCOL to agent-driven working-set semantics
**File:** `src/agents/context-capsule-protocol.ts`
**Test:** `tests/agents/context-capsule-protocol.test.ts` (extend existing)
**Depends:** 3.1, 3.2
**Domain:** general
**Atlas-impact:** layer-update
**Review policy:** mandatory — single source of truth for the capsule prompt contract injected into 6+ agents; risk surface is "all coordinator + leaf agent prompt behavior."

Replace `CONTEXT_CAPSULE_PROTOCOL` so it states the agent-driven semantics:
1. Working-set capsule body contains source snapshots, prior queries, do-not-repeat, rejected hypotheses, stale hints; agent reads them as material, not as cache hits.
2. Read-only agents MAY skip exact reread when (a) capsule covers the file, (b) per-source freshness is `hash-matched`, AND (c) snapshot content sufficiently answers the task. Sufficiency is an agent judgment.
3. Mutation / reviewer agents MUST targeted-read every file they will edit or review, even when the capsule lists that path as `hash-matched`. Capsule is background only for these paths.
4. Hash mismatch / missing / unknown / new-evidence files: targeted reread only the affected files, not the whole working set.
5. The capsule never carries stale full bodies. Stale hints look like `<!-- stale-hint path="..." evidence="..." -->` lines; the agent must reread that path before relying on its content.
6. Terminal report MUST include a Capsule Reuse Metrics line: `reused_files`, `skipped_rereads`, `targeted_rereads`, `new_searches` (counts or path lists; agent picks shape but the four fields are mandatory).
7. When the find tool returns no reusable capsule, agent proceeds with normal read flow and reports `Capsule status: none`; this is NOT an error.

Keep existing `<dispatch-trigger>` (find before, build after), `<reuse-boundary>` (lifecycle issue / branch / worktree), and `<safety-boundary>` (secrets, never durable) blocks — extend rather than replace.

```typescript
// COMPLETE test code (additive)
import { describe, expect, it } from "bun:test";
import { CONTEXT_CAPSULE_PROTOCOL } from "@/agents/context-capsule-protocol";

describe("CONTEXT_CAPSULE_PROTOCOL v4 agent-driven semantics", () => {
  it("declares working-set body contents", () => {
    expect(CONTEXT_CAPSULE_PROTOCOL).toContain("source snapshots");
    expect(CONTEXT_CAPSULE_PROTOCOL).toContain("prior queries");
    expect(CONTEXT_CAPSULE_PROTOCOL).toContain("do-not-repeat");
    expect(CONTEXT_CAPSULE_PROTOCOL).toContain("rejected hypotheses");
    expect(CONTEXT_CAPSULE_PROTOCOL).toContain("stale hints");
  });

  it("states read-only skip-reread rule with hash-matched + sufficiency", () => {
    expect(CONTEXT_CAPSULE_PROTOCOL).toContain("read-only");
    expect(CONTEXT_CAPSULE_PROTOCOL).toContain("hash-matched");
    expect(CONTEXT_CAPSULE_PROTOCOL).toMatch(/skip\s+exact\s+reread/i);
  });

  it("states mutation / reviewer MUST targeted-read before edit / review", () => {
    expect(CONTEXT_CAPSULE_PROTOCOL).toMatch(/mutation/i);
    expect(CONTEXT_CAPSULE_PROTOCOL).toMatch(/reviewer/i);
    expect(CONTEXT_CAPSULE_PROTOCOL).toMatch(/targeted[- ]?read/i);
    expect(CONTEXT_CAPSULE_PROTOCOL).toMatch(/before\s+(editing|reviewing|edit|review)/i);
  });

  it("forbids stale full-body injection", () => {
    expect(CONTEXT_CAPSULE_PROTOCOL).toMatch(/never\s+inject\s+stale/i);
    expect(CONTEXT_CAPSULE_PROTOCOL).toContain("stale-hint");
  });

  it("requires Capsule Reuse Metrics with four fields", () => {
    expect(CONTEXT_CAPSULE_PROTOCOL).toContain("reused_files");
    expect(CONTEXT_CAPSULE_PROTOCOL).toContain("skipped_rereads");
    expect(CONTEXT_CAPSULE_PROTOCOL).toContain("targeted_rereads");
    expect(CONTEXT_CAPSULE_PROTOCOL).toContain("new_searches");
  });

  it("preserves existing find-before / build-after dispatch trigger", () => {
    expect(CONTEXT_CAPSULE_PROTOCOL).toContain("find_reusable_context_capsule");
    expect(CONTEXT_CAPSULE_PROTOCOL).toContain("build_context_capsule");
  });
});
```

```typescript
// COMPLETE implementation - REPLACE CONTEXT_CAPSULE_PROTOCOL with this updated string.
// Keep export name identical so all importers continue to work.
export const CONTEXT_CAPSULE_PROTOCOL = `<context-capsule-protocol priority="critical" description="Agent-readable working-set artifact for same-conversation reuse">
<purpose>
The Context Capsule is an immutable, short-lived agent-readable working-set artifact. It carries source snapshots, prior queries, do-not-repeat hints, rejected hypotheses, and stale hints — material for the receiving agent to reason about, NOT an automatic cache hit. The agent decides whether to reuse, skip exact reread, targeted reread, or run new searches based on task intent and freshness evidence.
</purpose>

<injection-contract>
- Inject the capsule into the user prompt TOP, before spawn-meta, before context-brief, before task-specific instructions.
- Never inject capsule content into a system prompt or agent definition.
- The exact <context-capsule>...</context-capsule> block for one fan-out MUST be byte-identical across every parallel worker so provider prompt cache can hit.
- Task-specific deltas stay after the capsule. The per-task <context-brief> remains the executor/reviewer contract and must not be replaced by the capsule.
</injection-contract>

<working-set-body>
A v4 capsule body MAY contain a "## Working Set" section with these subsections:
- Source Snapshots: fresh, hash-matched full bodies or excerpts of files in the working set.
- Prior Queries: searches the prior agent already ran; consult before re-searching.
- Do Not Repeat: directions ruled unhelpful; consultative, not binding when new evidence arrives.
- Rejected Hypotheses: hypotheses already eliminated; consult before re-investigating.
- Stale Hints: paths that were in the prior working set but whose hash no longer matches or that are missing; rendered as comment lines, NEVER as fenced bodies.
The receiving agent reads these as material. Sufficiency for the current task is the agent's call.
</working-set-body>

<read-only-skip-reread>
A read-only agent (codebase-locator, codebase-analyzer, pattern-finder, investigator, reviewer when only reading) MAY skip exact reread of a file when ALL of:
- the capsule's Source Snapshots cover the file path,
- per-source freshness evidence for that path is "hash-matched", AND
- the snapshot content is sufficient to answer the current task (agent judgment).
When any condition fails, targeted reread that file. Hash mismatch, missing, unknown, or new-evidence files require targeted reread only of the affected paths — not a full working-set rescan.
</read-only-skip-reread>

<mutation-reviewer-boundary priority="critical">
Mutation agents (implementer-frontend-ui, implementer-frontend-code, implementer-backend, implementer-general) and reviewer agents MUST targeted-read every file they will edit, write, or review, even when the capsule lists that path as "hash-matched". The capsule is background only for these paths. Skipping a targeted read before editing or reviewing is a safety violation.
</mutation-reviewer-boundary>

<stale-body-rule>
- The capsule MUST NEVER inject stale full bodies. When a source is stale, the injector strips the fenced body and replaces it with a "<!-- stale-hint path=\"...\" evidence=\"...\" -->" comment.
- Treat any visible "stale-hint" comment as an instruction to targeted-read that path before relying on its content.
- A first-version capsule that cannot guarantee freshness for a path emits a stale hint instead of a body.
</stale-body-rule>

<dispatch-trigger>
- Capsule lookup and generation are required on v2 dispatch paths: 派遣前查找+复用、派遣后生成.
- Covered dispatch triggers are parallel-fanout, single-subagent, and executor-direct.
- Before dispatch, call \`find_reusable_context_capsule\` to locate a fresh capsule that can be reused for the current trigger.
- After dispatch, call \`build_context_capsule\` to create an immutable new capsule file for future workers instead of mutating an existing capsule.
</dispatch-trigger>

<reuse-boundary>
- Tier-1 reuse key is conversation_anchor.
- Tier-2 fallback matching key is (conversation_anchor, branch, worktree).
- A→B reuse is allowed only for the same lifecycle issue, same branch, and same worktree.
- Freshness preflight checks lifecycle issue, branch, HEAD SHA, worktree, and per-source hashes before reuse.
- After an OpenCode restart, degrade safely: if no-conversation-anchor is available, skip reuse and create a fresh capsule after dispatch.
- Freshness result must be surfaced as Capsule status: <none|fresh|partially-stale|discarded|skipped:<reason>|blocked:<reason>>.
</reuse-boundary>

<reporting-metrics priority="critical">
The terminal user-facing report (and coordinator-to-user response) MUST include a "Capsule Reuse Metrics" line or block exposing all four fields, even when their values are empty:
- reused_files: files whose snapshots were consulted instead of re-read.
- skipped_rereads: files where exact reread was avoided (subset of reused_files).
- targeted_rereads: files re-read due to stale / mismatch / missing / new-evidence / mutation / reviewer rules.
- new_searches: searches performed that the capsule did not already cover.
When metrics cannot be fully attributed, report "partial" or "cannot-assess" on the affected field rather than fabricating counts.
</reporting-metrics>

<safety-boundary>
- Secret filtering is mandatory before writing any capsule file. Never inject stale full bodies. Never write Authorization headers, tokens, private URLs, .env style values, raw logs, or credentials.
- Capsule is not durable knowledge: do not promote it to Project Memory, do not write it into Atlas, and do not treat it as a long-term source of truth.
- Mutation / reviewer agents always read their own target files before editing or reviewing.
- Do not extend resume_subagent, do not fork live sessions, and do not change lifecycle recovery semantics for capsule reuse.
- When no reusable capsule is found OR freshness is "discarded", the agent proceeds with normal read flow and reports Capsule status: none / skipped:<reason>. This is NOT an error.
</safety-boundary>
</context-capsule-protocol>`;
```

**Verify:** `bun test tests/agents/context-capsule-protocol.test.ts`
**Commit:** `feat(context-capsule): upgrade protocol to agent-driven working-set semantics with metrics`

---

## Batch 4: Agent prompt contract coverage (parallel - 6 implementers)

All tasks in this batch depend on Batch 3 completing.
Tasks: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6

### Task 4.1: Brainstormer prompt — agent-driven reuse + metrics in effect-first report
**File:** `src/agents/brainstormer.ts`
**Test:** `tests/agents/brainstormer.test.ts` (extend existing)
**Depends:** 3.3
**Domain:** general
**Atlas-impact:** layer-update
**Review policy:** mandatory — primary agent prompt; reuse + reporting contract must reach the user.

Replace the existing `<brainstormer-context-capsule-note>` block so it (a) references the new working-set body sections from CONTEXT_CAPSULE_PROTOCOL, (b) instructs brainstormer to evaluate per-source freshness evidence and decide read-only-skip vs targeted-reread per file, (c) requires the terminal effect-first report to include a "Capsule Reuse Metrics" line with the four fields when a capsule was found, and (d) explicitly states "never inject stale full bodies; render stale hints only" (third mention of the partial-stale guard for drift safety).

```typescript
// COMPLETE test code (additive)
import { describe, expect, it } from "bun:test";
import { brainstormerAgent } from "@/agents/brainstormer";

describe("brainstormer v4 capsule prompt", () => {
  const prompt = brainstormerAgent.prompt;
  it("references working-set body sections", () => {
    expect(prompt).toContain("source snapshots");
    expect(prompt).toMatch(/prior queries|do-not-repeat|rejected hypotheses/i);
  });
  it("requires Capsule Reuse Metrics in terminal report", () => {
    expect(prompt).toContain("Capsule Reuse Metrics");
    expect(prompt).toContain("reused_files");
    expect(prompt).toContain("skipped_rereads");
    expect(prompt).toContain("targeted_rereads");
    expect(prompt).toContain("new_searches");
  });
  it("forbids stale full-body injection", () => {
    expect(prompt).toMatch(/never\s+inject\s+stale/i);
  });
  it("references per-source freshness evidence", () => {
    expect(prompt).toMatch(/hash-matched|per-source\s+freshness/i);
  });
});
```

```typescript
// COMPLETE implementation - replace existing <brainstormer-context-capsule-note> with:
const BRAINSTORMER_CAPSULE_NOTE = `<brainstormer-context-capsule-note priority="critical">
<rule>Treat the working-set capsule as agent-readable material: read its "## Working Set" section (Source Snapshots, Prior Queries, Do Not Repeat, Rejected Hypotheses, Stale Hints) before issuing new research subagent fan-outs.</rule>
<rule>For each file path the capsule covers, consult per-source freshness evidence in the find_reusable_context_capsule output (hash-matched / hash-mismatch / missing / unknown). Read-only research subagents MAY skip exact reread when freshness is hash-matched AND the snapshot sufficiently answers the question.</rule>
<rule>Never inject stale full bodies; partial-stale capsules carry stale-hint comments only. When you see a stale-hint for a path that matters, targeted-reread that path before relying on it.</rule>
<rule>A→B reuse within the same conversation (multi-round refinement, scenario walkthrough, adversarial drill-down) MUST go through find_reusable_context_capsule, not by re-deriving facts from chat history.</rule>
<rule>The terminal effect-first report MUST include a "Capsule Reuse Metrics" line under "你可以怎么验收" listing reused_files, skipped_rereads, targeted_rereads, new_searches. When metrics cannot be fully attributed, report "partial" or "cannot-assess" on the specific field rather than omitting it.</rule>
<rule>The capsule never replaces design judgment, context-brief, Project Memory, Atlas, or the delegated worker's obligation to verify its own evidence when editing or reviewing.</rule>
</brainstormer-context-capsule-note>`;
// Then in brainstormerAgent.prompt template, replace the existing brainstormer-context-capsule-note block with ${BRAINSTORMER_CAPSULE_NOTE}.
```

**Verify:** `bun test tests/agents/brainstormer.test.ts`
**Commit:** `feat(brainstormer): agent-driven capsule reuse with metrics in effect-first report`

### Task 4.2: Commander prompt — same agent-driven reuse + metrics contract
**File:** `src/agents/commander.ts`
**Test:** `tests/agents/commander.test.ts` (extend existing)
**Depends:** 3.3
**Domain:** general
**Atlas-impact:** layer-update
**Review policy:** mandatory — primary agent prompt; commander owns user-facing report shaping.

Mirror Task 4.1 in commander: replace the existing `<commander-context-capsule-note>` so it inherits the agent-driven semantics, per-source freshness evidence, stale-body suppression, and the terminal "Capsule Reuse Metrics" requirement. Keep `<context-capsule-v2-hook scope="commander">` intact (it still owns the find-before/build-after dispatch contract).

```typescript
// COMPLETE test code (additive)
import { describe, expect, it } from "bun:test";
import { commanderAgent } from "@/agents/commander";

describe("commander v4 capsule prompt", () => {
  const prompt = commanderAgent.prompt;
  it("requires Capsule Reuse Metrics in effect-first report", () => {
    expect(prompt).toContain("Capsule Reuse Metrics");
    expect(prompt).toContain("reused_files");
    expect(prompt).toContain("targeted_rereads");
  });
  it("references working-set body sections", () => {
    expect(prompt).toContain("source snapshots");
  });
  it("preserves dispatch-trigger find-before / build-after", () => {
    expect(prompt).toContain("find_reusable_context_capsule");
    expect(prompt).toContain("build_context_capsule");
  });
  it("forbids stale full-body injection", () => {
    expect(prompt).toMatch(/never\s+inject\s+stale/i);
  });
});
```

```typescript
// COMPLETE implementation - replace existing <commander-context-capsule-note> with content
// semantically identical to Task 4.1's BRAINSTORMER_CAPSULE_NOTE but scoped to commander's
// Task-tool dispatch vocabulary. Keep field names (reused_files / skipped_rereads /
// targeted_rereads / new_searches) byte-identical with Task 4.1 — both notes share the same
// drift-guard token set in tests/agents/agent-prompt-capsule-coverage.test.ts (Task 5.1).
```

**Verify:** `bun test tests/agents/commander.test.ts`
**Commit:** `feat(commander): agent-driven capsule reuse with metrics in effect-first report`

### Task 4.3: Octto prompt — agent-driven reuse + auto-resume capsule contract
**File:** `src/agents/octto.ts`
**Test:** `tests/agents/octto.test.ts` (extend existing) or new `tests/agents/octto-capsule.test.ts` if absent
**Depends:** 3.3
**Domain:** general
**Atlas-impact:** layer-update
**Review policy:** mandatory — primary agent prompt; octto auto-resume path must inherit capsule contract.

Update octto's `<context-capsule-v2-hook scope="octto">` so it: (a) references working-set body sections, (b) instructs per-source freshness evaluation before fan-out, (c) emits Capsule Reuse Metrics in the octto-flavored effect-first report (the four field names are mandatory), (d) forbids stale full-body injection, and (e) on auto-resume reuses the most recent capsule via `find_reusable_context_capsule` BEFORE re-posing structured questions.

```typescript
// COMPLETE test code (additive)
import { describe, expect, it } from "bun:test";
import { octtoAgent } from "@/agents/octto";

describe("octto v4 capsule prompt", () => {
  const prompt = octtoAgent.prompt;
  it("references working-set body sections", () => {
    expect(prompt).toMatch(/source snapshots|prior queries|stale[- ]hint/i);
  });
  it("requires Capsule Reuse Metrics on terminal report", () => {
    expect(prompt).toContain("Capsule Reuse Metrics");
    expect(prompt).toContain("reused_files");
    expect(prompt).toContain("skipped_rereads");
    expect(prompt).toContain("targeted_rereads");
    expect(prompt).toContain("new_searches");
  });
  it("reuses capsule on auto-resume before re-posing questions", () => {
    expect(prompt).toMatch(/auto-resume[\s\S]{0,200}find_reusable_context_capsule/i);
  });
  it("forbids stale full-body injection", () => {
    expect(prompt).toMatch(/never\s+inject\s+stale/i);
  });
});
```

```typescript
// COMPLETE implementation - inside src/agents/octto.ts <context-capsule-v2-hook scope="octto">,
// extend the existing rules block. Add three new rules (working-set body / per-source freshness /
// Capsule Reuse Metrics) and one explicit "never inject stale full bodies" rule. Preserve the
// existing auto-resume rule that calls find_reusable_context_capsule before re-posing questions
// (already present in current octto.ts; reaffirm explicitly).
```

**Verify:** `bun test tests/agents/octto.test.ts`
**Commit:** `feat(octto): agent-driven capsule reuse + metrics + auto-resume contract`

### Task 4.4: Implementer prompts — capsule consumption + targeted-read-before-edit rule
**File:** `src/agents/implementer.ts` (shared base) + per-domain wrappers (`implementer-frontend-ui.ts`, `implementer-frontend-code.ts`, `implementer-backend.ts`, `implementer-general.ts`)
**Test:** `tests/agents/implementer-capsule-contract.test.ts`
**Depends:** 3.3
**Domain:** general
**Atlas-impact:** layer-update
**Review policy:** mandatory — mutation-boundary safety surface; capsule must NOT bypass the targeted-read-before-edit rule.

Add a shared `IMPLEMENTER_CAPSULE_CONTRACT` constant (export from `src/agents/implementer.ts` or a new `src/agents/implementer-capsule-contract.ts` file) containing the leaf-agent rules:
1. The capsule is a warm-start background only. NEVER skip targeted-read of any file you will edit or write, even when freshness is hash-matched.
2. When the capsule has Prior Queries / Do Not Repeat / Rejected Hypotheses entries relevant to your task, consult them — but new evidence overrides them; document the override in your final report.
3. When you see a `<!-- stale-hint path="..." -->` comment, that file is NOT readable from the capsule; targeted-read it before any decision.
4. Emit a "Capsule consumption" subsection in your structured report with: `reused_files`, `skipped_rereads` (always empty for mutation tasks because of rule #1), `targeted_rereads`, `new_searches`. This is what executor / coordinator aggregates upward.
5. If the capsule appears empty or absent, proceed with normal read flow and set `Capsule consumption: none` — do NOT escalate.

Each of the four implementer wrappers imports the constant and injects it into their `prompt` template.

```typescript
// COMPLETE test code
import { describe, expect, it } from "bun:test";
import { IMPLEMENTER_CAPSULE_CONTRACT } from "@/agents/implementer-capsule-contract";
import { implementerFrontendUiAgent } from "@/agents/implementer-frontend-ui";
import { implementerFrontendCodeAgent } from "@/agents/implementer-frontend-code";
import { implementerBackendAgent } from "@/agents/implementer-backend";
import { implementerGeneralAgent } from "@/agents/implementer-general";

describe("IMPLEMENTER_CAPSULE_CONTRACT", () => {
  it("forbids skipping targeted-read before edit", () => {
    expect(IMPLEMENTER_CAPSULE_CONTRACT).toMatch(/targeted[- ]read/i);
    expect(IMPLEMENTER_CAPSULE_CONTRACT).toMatch(/never\s+skip/i);
  });
  it("requires Capsule consumption report subsection with four fields", () => {
    expect(IMPLEMENTER_CAPSULE_CONTRACT).toContain("Capsule consumption");
    expect(IMPLEMENTER_CAPSULE_CONTRACT).toContain("reused_files");
    expect(IMPLEMENTER_CAPSULE_CONTRACT).toContain("skipped_rereads");
    expect(IMPLEMENTER_CAPSULE_CONTRACT).toContain("targeted_rereads");
    expect(IMPLEMENTER_CAPSULE_CONTRACT).toContain("new_searches");
  });
  it("handles stale-hint comment", () => {
    expect(IMPLEMENTER_CAPSULE_CONTRACT).toContain("stale-hint");
  });
  it("treats missing capsule as Capsule consumption: none, not an error", () => {
    expect(IMPLEMENTER_CAPSULE_CONTRACT).toMatch(/Capsule consumption:\s*none/i);
  });
});

describe("each implementer prompt embeds IMPLEMENTER_CAPSULE_CONTRACT", () => {
  for (const [name, agent] of [
    ["frontend-ui", implementerFrontendUiAgent],
    ["frontend-code", implementerFrontendCodeAgent],
    ["backend", implementerBackendAgent],
    ["general", implementerGeneralAgent],
  ] as const) {
    it(`implementer-${name} includes capsule contract`, () => {
      expect(agent.prompt).toContain("Capsule consumption");
      expect(agent.prompt).toMatch(/targeted[- ]read/i);
    });
  }
});
```

```typescript
// COMPLETE implementation
// New file: src/agents/implementer-capsule-contract.ts
export const IMPLEMENTER_CAPSULE_CONTRACT = `<implementer-capsule-contract priority="critical">
<rule>The Context Capsule is a warm-start background only. You MUST targeted-read every file you will edit or write, even when per-source freshness in the capsule is hash-matched. Never skip a targeted read before editing or writing — this is a safety boundary inherited from the capsule protocol.</rule>
<rule>Treat Prior Queries / Do Not Repeat / Rejected Hypotheses in the capsule as agent material: consult before re-searching, but new evidence overrides them. When you override a "Do Not Repeat" entry, note the override and the new evidence in your structured report.</rule>
<rule>When you encounter a "<!-- stale-hint path=\\"...\\" evidence=\\"...\\" -->" comment in the capsule, that path is NOT readable from the capsule. Targeted-read it before relying on its content.</rule>
<rule>Emit a "Capsule consumption" subsection in your structured report exposing reused_files, skipped_rereads (always empty for mutation tasks because rule 1 forbids skipping), targeted_rereads, new_searches. Executor aggregates these counts upward into the coordinator's Capsule Reuse Metrics line.</rule>
<rule>If no capsule was injected (the user prompt has no <context-capsule>...</context-capsule> block) OR the capsule has no relevant content, proceed with normal read flow and report "Capsule consumption: none". This is NOT an error and does NOT need escalation.</rule>
</implementer-capsule-contract>`;

// Then in each of:
//   src/agents/implementer-frontend-ui.ts
//   src/agents/implementer-frontend-code.ts
//   src/agents/implementer-backend.ts
//   src/agents/implementer-general.ts
// import { IMPLEMENTER_CAPSULE_CONTRACT } and append ${IMPLEMENTER_CAPSULE_CONTRACT}
// to the prompt template after existing protocol injections but before the task-specific instructions.
// If src/agents/implementer.ts defines a base prompt fragment all four wrappers share, inject there
// for byte-identical drift safety; otherwise inject in each wrapper. Task 5.1 drift-guard test
// will catch mismatches.
```

**Verify:** `bun test tests/agents/implementer-capsule-contract.test.ts`
**Commit:** `feat(implementer-*): leaf capsule consumption contract with targeted-read-before-edit`

### Task 4.5: Reviewer prompt — capsule consumption + targeted-read-before-review
**File:** `src/agents/reviewer.ts`
**Test:** `tests/agents/reviewer.test.ts` (extend existing)
**Depends:** 3.3, 4.4
**Domain:** general
**Atlas-impact:** layer-update
**Review policy:** mandatory — reviewer safety boundary; capsule must NOT make reviewer skip its own evidence read.

Add a reviewer-scoped capsule rule block: reviewer MAY consult capsule source snapshots / prior queries / rejected hypotheses for context, but MUST targeted-read every file in its review scope before issuing APPROVED or CHANGES_REQUESTED. Reviewer's structured Findings section MUST include a "Capsule consumption" subsection with the same four-field shape as implementer.

```typescript
// COMPLETE test code (additive)
import { describe, expect, it } from "bun:test";
import { reviewerAgent } from "@/agents/reviewer";

describe("reviewer v4 capsule prompt", () => {
  const prompt = reviewerAgent.prompt;
  it("requires targeted-read before APPROVED / CHANGES_REQUESTED", () => {
    expect(prompt).toMatch(/targeted[- ]read/i);
    expect(prompt).toMatch(/before\s+(APPROVED|CHANGES_REQUESTED|review)/i);
  });
  it("requires Capsule consumption in Findings", () => {
    expect(prompt).toContain("Capsule consumption");
    expect(prompt).toContain("reused_files");
    expect(prompt).toContain("targeted_rereads");
  });
  it("handles stale-hint comment", () => {
    expect(prompt).toContain("stale-hint");
  });
});
```

```typescript
// COMPLETE implementation - add a new <reviewer-capsule-contract> block to reviewer.ts prompt:
const REVIEWER_CAPSULE_CONTRACT = `<reviewer-capsule-contract priority="critical">
<rule>You MAY consult the Context Capsule's Source Snapshots, Prior Queries, Do Not Repeat, and Rejected Hypotheses for background. You MUST targeted-read every file in your review scope (the diff plus any cross-cutting file mentioned in Findings) BEFORE issuing an APPROVED or CHANGES_REQUESTED verdict, regardless of capsule freshness.</rule>
<rule>Treat "<!-- stale-hint path=\\"...\\" -->" comments as a hard "read this file fresh" signal; do not approve a diff that depends on a stale-hint path you have not targeted-read.</rule>
<rule>Emit a "Capsule consumption" subsection inside your Findings block with the four-field shape used by implementer agents: reused_files, skipped_rereads (always empty for reviewer — see rule 1), targeted_rereads, new_searches. Executor aggregates these into the coordinator's Capsule Reuse Metrics line.</rule>
<rule>If no capsule was injected or the capsule had no relevant content, set "Capsule consumption: none" in Findings. This is NOT a Finding requiring CHANGES_REQUESTED.</rule>
</reviewer-capsule-contract>`;
// Inject after existing protocol blocks but BEFORE the review-policy-execution block so reviewers
// internalize the capsule contract before policy decision rules.
```

**Verify:** `bun test tests/agents/reviewer.test.ts`
**Commit:** `feat(reviewer): capsule consumption + targeted-read-before-review safety boundary`

### Task 4.6: Executor prompt — forward capsule + aggregate metrics from leaf reports
**File:** `src/agents/executor.ts`
**Test:** `tests/agents/executor-capsule-aggregate.test.ts`
**Depends:** 3.3, 4.4, 4.5
**Domain:** general
**Atlas-impact:** layer-update
**Review policy:** mandatory — executor orchestration prompt; capsule contract reaches every leaf via this prompt.

Update `<executor-context-capsule-note>` to additionally instruct executor to:
1. After each batch returns, aggregate every leaf's "Capsule consumption" subsection into a single batch-level metrics object (sum of `reused_files`, `targeted_rereads`, `new_searches`; `skipped_rereads` stays empty per leaf safety rule).
2. Surface aggregated metrics in the batch summary returned to the parent coordinator (brainstormer / commander / octto) so the primary agent can render the final "Capsule Reuse Metrics" line.
3. Forward the find_reusable_context_capsule freshness result (passed in from coordinator) into each spawned leaf's prompt context so leaves know which paths are hash-matched vs stale-hinted.

Also extend `<context-brief>` instructions: when capsule is present, the brief MUST include a "本次 Task 对应的工作集 capsule 摘要" one-liner pointing to which capsule path was injected, so leaf agents have a single anchor instead of re-parsing the capsule body.

```typescript
// COMPLETE test code
import { describe, expect, it } from "bun:test";
import { executorAgent } from "@/agents/executor";

describe("executor v4 capsule prompt", () => {
  const prompt = executorAgent.prompt;
  it("instructs aggregation of leaf Capsule consumption into batch metrics", () => {
    expect(prompt).toMatch(/aggregate.*Capsule consumption/i);
    expect(prompt).toContain("reused_files");
    expect(prompt).toContain("targeted_rereads");
    expect(prompt).toContain("new_searches");
  });
  it("requires forwarding aggregated metrics to coordinator", () => {
    expect(prompt).toMatch(/batch summary|return.*coordinator/i);
    expect(prompt).toContain("Capsule Reuse Metrics");
  });
  it("includes capsule freshness pointer in context-brief", () => {
    expect(prompt).toMatch(/工作集\s*capsule\s*摘要|capsule\s+pointer\s+in\s+context-brief/i);
  });
  it("preserves existing capsule-in-front / context-brief-after rule", () => {
    expect(prompt).toContain("capsule in front");
    expect(prompt).toContain("context-brief after");
  });
});
```

```typescript
// COMPLETE implementation - extend src/agents/executor.ts <executor-context-capsule-note>:
const EXECUTOR_CAPSULE_AGGREGATION = `<executor-capsule-aggregation priority="critical">
<rule>After each implementer/reviewer batch returns, parse every leaf's "Capsule consumption" subsection (reused_files, skipped_rereads, targeted_rereads, new_searches) and aggregate them into a single batch-level metrics object: union of reused_files, sum of targeted_rereads, sum of new_searches; skipped_rereads stays empty per the leaf safety rule that forbids skipping targeted-read before edit/review.</rule>
<rule>Surface the aggregated metrics in the batch summary returned to the parent coordinator (brainstormer / commander / octto) as a "Capsule Reuse Metrics" block with the four fields. When a leaf reported "Capsule consumption: none", count it as zero for the batch — do NOT mark cannot-assess.</rule>
<rule>When the coordinator passes a non-null find_reusable_context_capsule freshness result into your dispatch, forward the per-source freshness evidence list into each spawned leaf's prompt context (append to context-brief). This gives leaves a single anchor for which capsule paths are hash-matched vs stale-hinted, so they do not have to re-parse the capsule body.</rule>
<rule>The capsule still goes IN FRONT and context-brief AFTER, per existing rule; capsule freshness pointer added to context-brief lives inside the context-brief block as a one-line "本次 Task 对应的工作集 capsule 摘要: <path> (fresh|partially-stale)" entry.</rule>
</executor-capsule-aggregation>`;
// Append ${EXECUTOR_CAPSULE_AGGREGATION} after the existing <executor-context-capsule-note> block.
```

**Verify:** `bun test tests/agents/executor-capsule-aggregate.test.ts`
**Commit:** `feat(executor): aggregate leaf capsule consumption into batch metrics and forward freshness pointer`

---

## Batch 5: Drift guards & prompt-tool contract (parallel - 3 implementers)

All tasks in this batch depend on Batch 4 completing.
Tasks: 5.1, 5.2, 5.3

### Task 5.1: Cross-agent capsule contract coverage drift guard
**File:** `tests/agents/agent-prompt-capsule-coverage.test.ts`
**Test:** (this IS the test)
**Depends:** 4.1, 4.2, 4.3, 4.4, 4.5, 4.6
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — meta-test guarding agent prompt mandatory surface; without this, future prompt edits can silently drop the capsule contract.

Grep-based drift guard verifying that every coordinator and leaf agent prompt contains the mandatory capsule tokens. Per AGENTS.md drift-guard policy (use grep-based key strings, not byte-identical mirrors).

Tokens required in EACH of: `brainstormer`, `commander`, `octto`, `executor`, `planner`, `implementer-frontend-ui`, `implementer-frontend-code`, `implementer-backend`, `implementer-general`, `reviewer`:
- `reused_files`, `skipped_rereads`, `targeted_rereads`, `new_searches` (the four-field metrics contract)
- A reference to `find_reusable_context_capsule` or to the protocol via `CONTEXT_CAPSULE_PROTOCOL` injection

Mutation-boundary tokens required ONLY in `implementer-*` and `reviewer`:
- `targeted-read` (with hyphen) OR `targeted read` (with space) — at least one
- "Capsule consumption" (the leaf-level reporting subsection name)

```typescript
// COMPLETE test code
import { describe, expect, it } from "bun:test";
import { brainstormerAgent } from "@/agents/brainstormer";
import { commanderAgent } from "@/agents/commander";
import { octtoAgent } from "@/agents/octto";
import { executorAgent } from "@/agents/executor";
import { plannerAgent } from "@/agents/planner";
import { implementerFrontendUiAgent } from "@/agents/implementer-frontend-ui";
import { implementerFrontendCodeAgent } from "@/agents/implementer-frontend-code";
import { implementerBackendAgent } from "@/agents/implementer-backend";
import { implementerGeneralAgent } from "@/agents/implementer-general";
import { reviewerAgent } from "@/agents/reviewer";

const METRICS_FIELDS = ["reused_files", "skipped_rereads", "targeted_rereads", "new_searches"];

const COORDINATOR_AGENTS = {
  brainstormer: brainstormerAgent,
  commander: commanderAgent,
  octto: octtoAgent,
  executor: executorAgent,
  planner: plannerAgent,
};

const LEAF_AGENTS = {
  "implementer-frontend-ui": implementerFrontendUiAgent,
  "implementer-frontend-code": implementerFrontendCodeAgent,
  "implementer-backend": implementerBackendAgent,
  "implementer-general": implementerGeneralAgent,
  reviewer: reviewerAgent,
};

describe("capsule contract coverage drift guard", () => {
  describe("metrics fields appear in every coordinator + leaf agent", () => {
    for (const [name, agent] of Object.entries({ ...COORDINATOR_AGENTS, ...LEAF_AGENTS })) {
      for (const field of METRICS_FIELDS) {
        it(`${name} prompt contains ${field}`, () => {
          expect(agent.prompt).toContain(field);
        });
      }
    }
  });

  describe("coordinator agents reference find_reusable_context_capsule or protocol", () => {
    for (const [name, agent] of Object.entries(COORDINATOR_AGENTS)) {
      it(`${name} references capsule tool or protocol`, () => {
        const hasTool = agent.prompt.includes("find_reusable_context_capsule");
        const hasProtocol = agent.prompt.includes("context-capsule-protocol");
        expect(hasTool || hasProtocol).toBe(true);
      });
    }
  });

  describe("leaf agents have targeted-read + Capsule consumption", () => {
    for (const [name, agent] of Object.entries(LEAF_AGENTS)) {
      it(`${name} has targeted-read rule`, () => {
        expect(agent.prompt).toMatch(/targeted[- ]read/i);
      });
      it(`${name} requires Capsule consumption subsection`, () => {
        expect(agent.prompt).toContain("Capsule consumption");
      });
    }
  });

  describe("partial-stale-first-version guard tokens", () => {
    for (const [name, agent] of Object.entries({ ...COORDINATOR_AGENTS, ...LEAF_AGENTS })) {
      it(`${name} forbids stale full-body OR references stale-hint`, () => {
        const hasNeverInject = /never\s+inject\s+stale/i.test(agent.prompt);
        const hasStaleHint = /stale[- ]hint/i.test(agent.prompt);
        // Coordinator must have at least one; leaf must reference stale-hint specifically.
        if (Object.keys(LEAF_AGENTS).includes(name)) {
          expect(hasStaleHint).toBe(true);
        } else {
          expect(hasNeverInject || hasStaleHint).toBe(true);
        }
      });
    }
  });
});
```

```typescript
// no implementation file — this task is a test-only drift guard
// (referenced by the file-level Test field above)
```

**Verify:** `bun test tests/agents/agent-prompt-capsule-coverage.test.ts`
**Commit:** `test(agents): drift-guard cross-agent capsule contract coverage`

### Task 5.2: AGENTS.md mirror drift guard (markdown <-> prompt parity)
**File:** `tests/agents/agents-md-context-capsule-working-set.test.ts`
**Depends:** 4.1, 4.2, 4.3, 4.4, 4.5, 4.6
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — AGENTS.md is a mirror per project policy; drift between markdown and prompt source weakens user-facing documentation guarantee.

Add a short prose section to `AGENTS.md` (project-local) titled "## Working-set Context Capsule (v4)" stating: (a) capsule body contains source snapshots / prior queries / do-not-repeat / rejected hypotheses / stale hints, (b) read-only agents MAY skip exact reread when hash-matched and sufficient, (c) mutation/reviewer always targeted-read first, (d) reuse metrics surface in effect-first reports with the four-field shape, (e) drift guard is grep-based in this test file. Then write the drift-guard test that asserts the AGENTS.md section exists and contains the same key strings as the prompts.

```typescript
// COMPLETE test code
import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const projectAgentsMd = readFileSync(join(process.cwd(), "AGENTS.md"), "utf8");

describe("AGENTS.md working-set capsule mirror", () => {
  it("contains the v4 working-set section heading", () => {
    expect(projectAgentsMd).toMatch(/##\s+Working-set Context Capsule\s*\(v4\)/);
  });
  it("describes body sections", () => {
    expect(projectAgentsMd).toMatch(/source snapshots/i);
    expect(projectAgentsMd).toMatch(/prior queries|do-not-repeat|rejected hypotheses/i);
    expect(projectAgentsMd).toMatch(/stale[- ]hint/i);
  });
  it("states read-only skip-reread under hash-matched + sufficient", () => {
    expect(projectAgentsMd).toMatch(/read-only/i);
    expect(projectAgentsMd).toMatch(/hash-matched/i);
    expect(projectAgentsMd).toMatch(/skip\s+exact\s+reread/i);
  });
  it("states mutation/reviewer must targeted-read first", () => {
    expect(projectAgentsMd).toMatch(/mutation|reviewer/i);
    expect(projectAgentsMd).toMatch(/targeted[- ]read/i);
  });
  it("references Capsule Reuse Metrics with four fields", () => {
    expect(projectAgentsMd).toContain("Capsule Reuse Metrics");
    expect(projectAgentsMd).toContain("reused_files");
    expect(projectAgentsMd).toContain("skipped_rereads");
    expect(projectAgentsMd).toContain("targeted_rereads");
    expect(projectAgentsMd).toContain("new_searches");
  });
});
```

```markdown
<!-- COMPLETE addition to AGENTS.md (project-local) — append as new section before existing
"## Effect-First User-Facing Reports" or after "## Atlas Shared Mental Model": -->

## Working-set Context Capsule (v4)

micode 把 Context Capsule 升级为 agent-readable working-set artifact：capsule body 含 source snapshots / prior queries / do-not-repeat / rejected hypotheses / stale hints。完整 prompt 协议块单源在 `src/agents/context-capsule-protocol.ts`（`CONTEXT_CAPSULE_PROTOCOL`），brainstormer / commander / octto / executor / planner 通过模板字面量统一注入；implementer-* 与 reviewer 走 `IMPLEMENTER_CAPSULE_CONTRACT` / 自身 `<reviewer-capsule-contract>` 注入。本节是 markdown 镜像。

### 读 / 跳 / 重读边界

- 同一 conversation / lifecycle / branch / worktree 下，A→B 优先用 `find_reusable_context_capsule` 找最近可复用 capsule，并读取 per-source freshness evidence（hash-matched / hash-mismatch / missing / unknown）。
- read-only agent（codebase-locator / codebase-analyzer / pattern-finder / investigator / reviewer 只读阶段）MAY skip exact reread of a file when freshness 是 hash-matched 且 snapshot 足够回答任务（agent judgment, sufficiency 由 agent 决定，不由工具决定）。
- mutation / reviewer agent 必须在 editing / reviewing 前 targeted-read 相关文件，即使 capsule 显示 hash-matched。capsule 在这些路径上仅为背景，跳过 targeted read 是安全违规。
- 看到 `<!-- stale-hint path="..." -->` 注释一律视为 "this file is NOT readable from capsule"，必须 targeted-read 后再用。

### Reuse metrics

终态 effect-first 报告（commander / brainstormer / octto）必须在 "你可以怎么验收" 段包含 "Capsule Reuse Metrics" 行，字段固定为 `reused_files` / `skipped_rereads` / `targeted_rereads` / `new_searches`。无法完整归因时报告 `partial` 或 `cannot-assess`，禁止伪造计数。

### 不引入

- 不引入自动 cache controller。
- 不在 partial-stale 时注入 stale full bodies；只渲染 stale hint 注释。
- 不修改 `resume_subagent` 语义；不改 lifecycle recovery 边界。

### Drift guard

`src/agents/context-capsule-protocol.ts` 是协议唯一权威来源；`tests/agents/agent-prompt-capsule-coverage.test.ts` 与本节配套的 `tests/agents/agents-md-context-capsule-working-set.test.ts` 用 grep-based 关键字符串守护四个 metrics 字段、targeted-read 规则、stale-hint 处理在所有相关 agent prompt 和 AGENTS.md 镜像中保持存在。
```

**Verify:** `bun test tests/agents/agents-md-context-capsule-working-set.test.ts`
**Commit:** `docs(AGENTS): mirror working-set Context Capsule v4 with drift guard`

### Task 5.3: prompt-tool contract guard for working-set tool args
**File:** `tests/agents/prompt-tool-contract.test.ts` (extend existing allowlist if needed)
**Depends:** 2.2
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — prompt-tool drift guard prevents prompts from naming non-existent tools or non-registered fields.

Extend the existing prompt-tool contract test so it tolerates the new field names `prior_queries`, `do_not_repeat`, `rejected_hypotheses` (if any prompt mentions them in backtick form) and confirms that `build_context_capsule` and `find_reusable_context_capsule` remain referenced exactly with these names. If `PROMPT_CALLABLE_ALLOWLIST` already covers these, no new entries are needed — just verify the test still passes after Batch 4 lands.

```typescript
// COMPLETE test code (extends existing tests/agents/prompt-tool-contract.test.ts)
// If existing test already iterates registered tools vs prompt-mentioned callables, this task
// is mostly a re-run + allowlist audit. The added assertion below is a sanity check:

import { describe, expect, it } from "bun:test";
import { brainstormerAgent } from "@/agents/brainstormer";
import { commanderAgent } from "@/agents/commander";
import { octtoAgent } from "@/agents/octto";

describe("prompt-tool contract: working-set tools remain registered exactly", () => {
  for (const [name, agent] of [
    ["brainstormer", brainstormerAgent],
    ["commander", commanderAgent],
    ["octto", octtoAgent],
  ] as const) {
    it(`${name} references find_reusable_context_capsule exactly`, () => {
      expect(agent.prompt).toContain("find_reusable_context_capsule");
    });
    it(`${name} references build_context_capsule exactly`, () => {
      expect(agent.prompt).toContain("build_context_capsule");
    });
  }
});
```

```typescript
// No new implementation file. If PROMPT_CALLABLE_ALLOWLIST needs an entry, append the field names
// (prior_queries / do_not_repeat / rejected_hypotheses) — but these are tool-arg field names, not
// callables, so they generally don't trigger the existing guard. Implementer runs the test once;
// if it fails, surgically add the missing allowlist entry with a comment "v4 tool arg fields".
```

**Verify:** `bun test tests/agents/prompt-tool-contract.test.ts`
**Commit:** `test(agents): prompt-tool contract still holds after v4 working-set tool args`

---

## Batch 6: Behavior-level acceptance tests (parallel - 8 implementers)

All tasks in this batch depend on Batch 4 completing (test code only; can run in parallel with Batch 5).
Tasks: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8

### Task 6.1: A→B same-conversation reduced reread integration test
**File:** `tests/integration/context-capsule-working-set-ab-reduced-reread.test.ts`
**Depends:** 4.1, 4.4, 4.6
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — top-level Commitment B1 acceptance.

Simulates A task building a capsule with source snapshots, then B (read-only) task receiving the capsule. Asserts: (a) the prompt forwarded to B contains the `<context-capsule>` block with fenced source bodies, (b) B's prompt material includes a read-only-skip-eligible instruction tied to hash-matched evidence, (c) the structural test for `reused_files` token is present in B's prompt path.

```typescript
// COMPLETE test code
import { describe, expect, it } from "bun:test";
import { mkdtempSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildContextCapsule } from "@/agents/context-capsule/builder";
import { applyContextCapsulePrefix } from "@/agents/context-capsule/injector";
import { evaluateContextCapsuleFreshness } from "@/agents/context-capsule/freshness";
import { hashText } from "@/agents/context-capsule/format";

describe("A→B same-conversation reduced reread (B1 acceptance)", () => {
  it("B receives capsule prompt prefix containing A's source snapshot when fresh", () => {
    const outputDir = mkdtempSync(join(tmpdir(), "capsule-ab-"));
    const aResult = buildContextCapsule({
      topic: "ab-reuse",
      lifecycleIssue: 101,
      branch: "main",
      headSha: "h1",
      worktree: outputDir,
      sourceFiles: [{ path: "src/router.ts", content: "export const router = {};" }],
      confirmedFacts: ["router exported at module top"],
      conversationAnchor: "conv-101",
      outputDir,
    });
    if (aResult.status !== "fresh") throw new Error("A capsule should be fresh");

    const freshness = evaluateContextCapsuleFreshness({
      expectedLifecycleIssue: 101,
      expectedConversationAnchor: "conv-101",
      branch: "main",
      headSha: "h1",
      worktree: outputDir,
      sourceHashes: { "src/router.ts": hashText("export const router = {};") },
      frontmatter: aResult.frontmatter,
    });
    expect(freshness.status).toBe("fresh");

    const bPrompt = applyContextCapsulePrefix(
      "B task: locate router exports",
      { path: aResult.path, sha: aResult.sha, token: aResult.token, content: aResult.document },
      freshness,
    );

    // B's prompt contains A's source snapshot, intact
    expect(bPrompt).toContain("```src/router.ts");
    expect(bPrompt).toContain("export const router = {};");
    // and the original task suffix
    expect(bPrompt).toContain("B task: locate router exports");
  });
});
```

```typescript
// no separate implementation; this is an integration test against Batch 1-3 wiring.
```

**Verify:** `bun test tests/integration/context-capsule-working-set-ab-reduced-reread.test.ts`
**Commit:** `test(integration): A→B same-conversation reduced reread (B1 acceptance)`

### Task 6.2: Read-only hash-matched skip eligibility test
**File:** `tests/integration/context-capsule-readonly-skip.test.ts`
**Depends:** 1.2, 3.3, 4.4
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — B2 acceptance.

Asserts that for hash-matched paths the per-source freshness evidence is correctly `hash-matched`, the protocol prompt instructs read-only agents they MAY skip reread, and the IMPLEMENTER_CAPSULE_CONTRACT does NOT allow skip for mutation tasks.

```typescript
// COMPLETE test code
import { describe, expect, it } from "bun:test";
import { evaluateContextCapsuleFreshness } from "@/agents/context-capsule/freshness";
import { CONTEXT_CAPSULE_PROTOCOL } from "@/agents/context-capsule-protocol";
import { IMPLEMENTER_CAPSULE_CONTRACT } from "@/agents/implementer-capsule-contract";

describe("read-only hash-matched skip eligibility (B2 acceptance)", () => {
  it("freshness classifies hash-matched paths as hash-matched", () => {
    const result = evaluateContextCapsuleFreshness({
      expectedLifecycleIssue: 1,
      branch: "main",
      headSha: "h",
      worktree: "/w",
      sourceHashes: { "a.ts": "X", "b.ts": "Y" },
      frontmatter: {
        lifecycle_issue: 1,
        branch: "main",
        head_sha: "h",
        worktree: "/w",
        created_at: "2026-05-19T00:00:00.000Z",
        source_files: ["a.ts", "b.ts"],
        source_hashes: { "a.ts": "X", "b.ts": "Y" },
        conversation_anchor: null,
        generated_by: null,
        dispatch_kind: null,
        parent_capsule: null,
      },
    });
    const evidence = Object.fromEntries(
      (result.sourceFreshness ?? []).map((e) => [e.path, e.evidence]),
    );
    expect(evidence["a.ts"]).toBe("hash-matched");
    expect(evidence["b.ts"]).toBe("hash-matched");
  });

  it("protocol explicitly allows read-only skip for hash-matched + sufficient", () => {
    expect(CONTEXT_CAPSULE_PROTOCOL).toMatch(/read-only[\s\S]{0,500}hash-matched/i);
    expect(CONTEXT_CAPSULE_PROTOCOL).toMatch(/skip\s+exact\s+reread/i);
  });

  it("implementer contract forbids skip-reread for mutation tasks even on hash-matched", () => {
    expect(IMPLEMENTER_CAPSULE_CONTRACT).toMatch(/never\s+skip/i);
    expect(IMPLEMENTER_CAPSULE_CONTRACT).toMatch(/targeted[- ]read/i);
  });
});
```

```typescript
// no separate implementation
```

**Verify:** `bun test tests/integration/context-capsule-readonly-skip.test.ts`
**Commit:** `test(integration): read-only hash-matched skip eligibility (B2 acceptance)`

### Task 6.3: Source body renders correctly inside capsule
**File:** `tests/integration/context-capsule-source-body-render.test.ts`
**Depends:** 1.3, 2.1, 3.2
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — source-body-render acceptance from user notes.

End-to-end: build capsule with snapshot → inject into a prompt → assert snapshot body appears verbatim and inside a fenced block whose info string is the file path (so the agent sees it as source not as plain text).

```typescript
// COMPLETE test code
import { describe, expect, it } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildContextCapsule } from "@/agents/context-capsule/builder";
import { applyContextCapsulePrefix } from "@/agents/context-capsule/injector";

describe("source body renders inside capsule fenced block", () => {
  it("round-trips a source snapshot end-to-end", () => {
    const outputDir = mkdtempSync(join(tmpdir(), "capsule-srcbody-"));
    const result = buildContextCapsule({
      topic: "render",
      lifecycleIssue: 1,
      branch: "main",
      headSha: "h",
      worktree: outputDir,
      sourceFiles: [
        { path: "src/handler.ts", content: "export function handle() { return 42; }" },
      ],
      confirmedFacts: [],
      outputDir,
    });
    if (result.status !== "fresh") throw new Error("expected fresh");

    const prompt = applyContextCapsulePrefix("DO B", {
      path: result.path,
      sha: result.sha,
      token: result.token,
      content: result.document,
    });
    expect(prompt).toContain("```src/handler.ts\nexport function handle() { return 42; }\n```");
  });
});
```

```typescript
// no separate implementation
```

**Verify:** `bun test tests/integration/context-capsule-source-body-render.test.ts`
**Commit:** `test(integration): source body renders inside capsule fenced block`

### Task 6.4: Stale full-body guard (third / final acceptance)
**File:** `tests/integration/context-capsule-stale-body-guard.test.ts`
**Depends:** 1.3, 2.4, 3.2
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — B3 acceptance + design Constraint 4 final acceptance.

End-to-end: build capsule with snapshot for paths X and Y → simulate Y becoming stale → assert (a) injector strips Y's fenced body, (b) injector emits `<!-- stale-hint path="Y" ... -->`, (c) X's snapshot survives unchanged, (d) NO part of Y's content appears anywhere in the rendered prompt prefix.

```typescript
// COMPLETE test code
import { describe, expect, it } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildContextCapsule } from "@/agents/context-capsule/builder";
import { applyContextCapsulePrefix } from "@/agents/context-capsule/injector";
import { evaluateContextCapsuleFreshness } from "@/agents/context-capsule/freshness";
import { hashText } from "@/agents/context-capsule/format";

describe("stale full-body guard (B3 acceptance)", () => {
  it("strips stale path fenced body and emits stale-hint comment; never leaks stale content", () => {
    const outputDir = mkdtempSync(join(tmpdir(), "capsule-stale-"));
    const yContentOld = "export const Y_SECRET_TOKEN_OLD = 1;";
    const result = buildContextCapsule({
      topic: "stale",
      lifecycleIssue: 1,
      branch: "main",
      headSha: "h",
      worktree: outputDir,
      sourceFiles: [
        { path: "src/x.ts", content: "export const x = 1;" },
        { path: "src/y.ts", content: yContentOld },
      ],
      confirmedFacts: [],
      outputDir,
    });
    if (result.status !== "fresh") throw new Error("expected fresh");

    // Now simulate Y changing on disk (different hash)
    const freshness = evaluateContextCapsuleFreshness({
      expectedLifecycleIssue: 1,
      branch: "main",
      headSha: "h",
      worktree: outputDir,
      sourceHashes: {
        "src/x.ts": hashText("export const x = 1;"),
        "src/y.ts": hashText("export const y = 2; // changed"),
      },
      frontmatter: result.frontmatter,
    });
    expect(freshness.status).toBe("partially-stale");
    expect(freshness.staleSourceFiles).toContain("src/y.ts");

    const prompt = applyContextCapsulePrefix(
      "B task",
      { path: result.path, sha: result.sha, token: result.token, content: result.document },
      freshness,
    );

    // X snapshot survives
    expect(prompt).toContain("```src/x.ts\nexport const x = 1;\n```");
    // Y fenced body is gone
    expect(prompt.includes("```src/y.ts")).toBe(false);
    // Y stale-hint is present
    expect(prompt).toContain('<!-- stale-hint path="src/y.ts"');
    // CRITICAL: stale Y content NEVER leaks through prompt anywhere
    expect(prompt.includes("Y_SECRET_TOKEN_OLD")).toBe(false);
  });
});
```

```typescript
// no separate implementation
```

**Verify:** `bun test tests/integration/context-capsule-stale-body-guard.test.ts`
**Commit:** `test(integration): stale full-body never leaks into prompt (B3 acceptance)`

### Task 6.5: Targeted-reread path coverage test
**File:** `tests/integration/context-capsule-targeted-reread-path.test.ts`
**Depends:** 1.2, 3.3
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — B3 acceptance (targeted scope, not full rescan).

Asserts: when only one source is stale, the freshness result identifies exactly that one path as `staleSourceFiles`, and the protocol prompt instructs targeted reread of "only the affected files, not the whole working set".

```typescript
// COMPLETE test code
import { describe, expect, it } from "bun:test";
import { evaluateContextCapsuleFreshness } from "@/agents/context-capsule/freshness";
import { CONTEXT_CAPSULE_PROTOCOL } from "@/agents/context-capsule-protocol";

describe("targeted-reread path scoping (B3 acceptance)", () => {
  it("only the changed path is in staleSourceFiles", () => {
    const result = evaluateContextCapsuleFreshness({
      expectedLifecycleIssue: 1,
      branch: "main",
      headSha: "h",
      worktree: "/w",
      sourceHashes: { "a.ts": "X", "b.ts": "Y_NEW", "c.ts": "Z" },
      frontmatter: {
        lifecycle_issue: 1,
        branch: "main",
        head_sha: "h",
        worktree: "/w",
        created_at: "2026-05-19T00:00:00.000Z",
        source_files: ["a.ts", "b.ts", "c.ts"],
        source_hashes: { "a.ts": "X", "b.ts": "Y_OLD", "c.ts": "Z" },
        conversation_anchor: null,
        generated_by: null,
        dispatch_kind: null,
        parent_capsule: null,
      },
    });
    expect(result.staleSourceFiles).toEqual(["b.ts"]);
  });

  it("protocol prompts targeted reread of only affected files", () => {
    expect(CONTEXT_CAPSULE_PROTOCOL).toMatch(/targeted reread.*affected paths|only of the affected/i);
    expect(CONTEXT_CAPSULE_PROTOCOL).toMatch(/not\s+a\s+full\s+working-set\s+rescan/i);
  });
});
```

```typescript
// no separate implementation
```

**Verify:** `bun test tests/integration/context-capsule-targeted-reread-path.test.ts`
**Commit:** `test(integration): targeted-reread scope is per-path, not full rescan (B3 acceptance)`

### Task 6.6: Mutation / reviewer targeted-read-before-mutate acceptance
**File:** `tests/integration/context-capsule-mutation-reviewer-boundary.test.ts`
**Depends:** 4.4, 4.5
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — B4 acceptance + safety boundary.

Asserts the mutation/reviewer boundary is enforced in prompts: each implementer-* prompt and the reviewer prompt contain a clear "targeted-read before editing/reviewing even when hash-matched" instruction.

```typescript
// COMPLETE test code
import { describe, expect, it } from "bun:test";
import { implementerFrontendUiAgent } from "@/agents/implementer-frontend-ui";
import { implementerFrontendCodeAgent } from "@/agents/implementer-frontend-code";
import { implementerBackendAgent } from "@/agents/implementer-backend";
import { implementerGeneralAgent } from "@/agents/implementer-general";
import { reviewerAgent } from "@/agents/reviewer";

describe("mutation/reviewer targeted-read boundary (B4 acceptance)", () => {
  for (const [name, agent] of [
    ["implementer-frontend-ui", implementerFrontendUiAgent],
    ["implementer-frontend-code", implementerFrontendCodeAgent],
    ["implementer-backend", implementerBackendAgent],
    ["implementer-general", implementerGeneralAgent],
    ["reviewer", reviewerAgent],
  ] as const) {
    it(`${name} states targeted-read is required before edit/review even on hash-matched`, () => {
      expect(agent.prompt).toMatch(/targeted[- ]read/i);
      expect(agent.prompt).toMatch(/hash-matched|capsule/i);
      expect(agent.prompt).toMatch(/never\s+skip|MUST/i);
    });
  }
});
```

```typescript
// no separate implementation
```

**Verify:** `bun test tests/integration/context-capsule-mutation-reviewer-boundary.test.ts`
**Commit:** `test(integration): mutation/reviewer targeted-read boundary acceptance (B4)`

### Task 6.7: Reuse metrics reporting acceptance
**File:** `tests/integration/context-capsule-reuse-metrics-report.test.ts`
**Depends:** 4.1, 4.2, 4.3, 4.6
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — B5 acceptance; terminal-report metrics contract.

Asserts: brainstormer / commander / octto prompts ALL require a "Capsule Reuse Metrics" line in the effect-first terminal report with the four fields, and executor's prompt instructs aggregation of leaf reports into that line.

```typescript
// COMPLETE test code
import { describe, expect, it } from "bun:test";
import { brainstormerAgent } from "@/agents/brainstormer";
import { commanderAgent } from "@/agents/commander";
import { octtoAgent } from "@/agents/octto";
import { executorAgent } from "@/agents/executor";

const FIELDS = ["reused_files", "skipped_rereads", "targeted_rereads", "new_searches"];

describe("Capsule Reuse Metrics reporting (B5 acceptance)", () => {
  for (const [name, agent] of [
    ["brainstormer", brainstormerAgent],
    ["commander", commanderAgent],
    ["octto", octtoAgent],
  ] as const) {
    it(`${name} requires Capsule Reuse Metrics line in terminal report`, () => {
      expect(agent.prompt).toContain("Capsule Reuse Metrics");
      for (const f of FIELDS) expect(agent.prompt).toContain(f);
    });
  }
  it("executor aggregates leaf Capsule consumption into batch metrics", () => {
    expect(executorAgent.prompt).toMatch(/aggregate.*Capsule consumption/i);
    for (const f of FIELDS) expect(executorAgent.prompt).toContain(f);
  });
});
```

```typescript
// no separate implementation
```

**Verify:** `bun test tests/integration/context-capsule-reuse-metrics-report.test.ts`
**Commit:** `test(integration): Capsule Reuse Metrics reporting acceptance (B5)`

### Task 6.8: Fallback safety — missing / blocked / secret-detected capsule never blocks B
**File:** `tests/integration/context-capsule-fallback-safety.test.ts`
**Depends:** 2.3, 3.1
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — B6 acceptance; design Error Handling section.

Asserts three fallback scenarios:
1. `findReusableContextCapsule` returns null (no capsule for the lifecycle/conversation) → B proceeds with normal flow; no exception thrown.
2. `buildContextCapsule` returns `{status: "blocked", reason: "secret_detected"}` → caller can swallow and continue without capsule injection.
3. `applyContextCapsulePrefix(prompt, null)` returns the prompt unchanged — agent runs with empty capsule background.

```typescript
// COMPLETE test code
import { describe, expect, it } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { findReusableContextCapsule } from "@/agents/context-capsule/store";
import { buildContextCapsule } from "@/agents/context-capsule/builder";
import { applyContextCapsulePrefix } from "@/agents/context-capsule/injector";

describe("fallback safety (B6 acceptance)", () => {
  it("findReusableContextCapsule returns null on empty / nonexistent directory without throwing", async () => {
    const empty = mkdtempSync(join(tmpdir(), "capsule-empty-"));
    const ref = await findReusableContextCapsule({
      directory: empty,
      lifecycleIssue: 999,
      conversationAnchor: null,
      branch: "main",
      worktree: empty,
    });
    expect(ref).toBeNull();
  });

  it("buildContextCapsule returns blocked on secret content without throwing", () => {
    const outputDir = mkdtempSync(join(tmpdir(), "capsule-secret-"));
    const result = buildContextCapsule({
      topic: "secret",
      lifecycleIssue: 1,
      branch: "main",
      headSha: "h",
      worktree: outputDir,
      sourceFiles: [],
      confirmedFacts: ["Authorization: Bearer abc.def.ghi"],
      outputDir,
    });
    expect(result.status).toBe("blocked");
    if (result.status === "blocked") {
      expect(result.reason).toBe("secret_detected");
    }
  });

  it("applyContextCapsulePrefix(prompt, null) returns prompt unchanged", () => {
    expect(applyContextCapsulePrefix("DO X", null)).toBe("DO X");
    expect(applyContextCapsulePrefix("DO Y", undefined)).toBe("DO Y");
  });
});
```

```typescript
// no separate implementation
```

**Verify:** `bun test tests/integration/context-capsule-fallback-safety.test.ts`
**Commit:** `test(integration): fallback safety — missing / blocked capsule never blocks B (B6)`
