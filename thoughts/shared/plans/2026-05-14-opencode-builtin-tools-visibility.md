---
date: 2026-05-14
topic: "OpenCode built-in tool visibility (task / todowrite / todoread / question)"
issue: 71
scope: opencode
contract: none
---

# OpenCode Built-in Tool Visibility — Implementation Plan

**Goal:** Make the upstream OpenCode built-in tools `task`, `todowrite`, `todoread` (alongside `question`) reliably visible to micode primary agents (commander / brainstormer / octto) without (a) registering any duplicate plugin tools, (b) clobbering explicit user permission overrides, (c) loosening read-only agent denials (critic, reviewer, codebase-locator, codebase-analyzer, specialists, mindmodel agents), and (d) auto-restarting OpenCode.

**Architecture:** Two coordinated edits on top of the already-landed `question` visibility fix (commit `1b0d5f1`), neither of which introduces a custom tool wrapper, neither of which restarts OpenCode:

1. **Generalize the permission helper.** `src/tools/opencode-question/permission.ts` currently only fills `question: "allow"` (`questionPermissionFor`). We extend it to a single broader helper `builtinToolsPermissionFor` that fills allow for the four upstream built-ins this fix targets — `question`, `task`, `todowrite`, `todoread` — IFF the caller did not already specify them. `questionPermissionFor` stays exported as a thin wrapper around the new helper so the previously-landed wiring in `src/index.ts` continues to behave identically for `question` and gains the other three in the same pass. User overrides (string or pattern-map) ALWAYS win, including a deliberate `"deny"`.

2. **Audit, do not loosen, the per-agent `tools: { task: false }` denials.** Upstream OpenCode lets an agent's `tools` block force-disable a specific tool by id (independent of the permission map). 25+ micode read-only subagents already carry `task: false` (`reviewer`, `critic`, `codebase-locator`, `codebase-analyzer`, `pattern-finder`, `investigator`, `executor-direct`, `ledger-creator`, `product-manager`, `software-architect`, `ux-designer`, `architecture-quality-inspector`, `rubric-reviewer`, `artifact-searcher`, `mm-*`, …) to enforce the project rule "specialist / read-only / leaf agents do NOT spawn subagents via the `task` tool" (project memory `issue-53`, `issue-57`). We do NOT touch these. Instead we add a snapshot guard test that fails if anyone accidentally deletes `task: false` from one of these agents, so the permission-map widening cannot leak `task` access into a read-only agent by accident.

Critically: we do NOT register a custom `task`, `todowrite`, `todoread`, or `question` wrapper tool. Upstream's `tool/registry.ts:196-213` registers all four unconditionally (only `question` is additionally gated by `OPENCODE_ENABLE_QUESTION_TOOL` / `OPENCODE_CLIENT`, which the previous fix in this branch handles). The micode plugin's tools object MUST NOT introduce keys for any of those names; doing so would shadow the upstream built-in with a no-op plugin tool. A static guard test enforces this.

**Design:** This plan extends `thoughts/shared/designs/2026-05-14-question-notify-only-bridge-design.md` (notify-only bridge for the `question` channel) and the prior plan `thoughts/shared/plans/2026-05-14-question-tool-visibility-fix.md` (which delivered the `question` half on the same lifecycle branch). It inherits the no-remote-answer / no-QQ-injection / no-auto-restart constraints. The notify-only bridge plugin (`/root/.config/opencode/plugins/askquestion_bridge.js`) is unrelated to `task` / `todowrite` / `todoread` and stays untouched.

**Contract:** none (single-domain "general" plan; one helper file edit + one source edit in `src/index.ts` + tests + docs).

**Note on lifecycle:** GitHub issue #71 is the parent lifecycle (state `merging`). Commits `06b0de0`, `f25efac`, `1c65054`, `1b0d5f1` already landed the notify-only bridge plus the `question`-only permission fill on this branch. This plan ships the broader built-in fix as additional commits on the same branch BEFORE the lifecycle finishes, so issue #71's "Restore OpenCode built-in question notifications" scope ships completely — notification + `question` visibility + `task`/`todowrite`/`todoread` visibility — in one merge. Executor MUST commit each task with `lifecycle_commit(issue_number=71, scope="opencode", summary=…)`. Resolving the active lifecycle by `lifecycle_current` may surface issue #77 because the executor runs in a different cwd; `lifecycle_commit(71, …)` overrides cwd resolution.

**Note on no auto-restart:** Activation of the broader permission map requires a user-approved OpenCode reload/restart. The previous `question` fix's smoke checklist already documents the user-driven restart step; we extend that checklist in Task 4.1 rather than duplicating it. Until the user reloads, behavior is unchanged: `question` continues to work per the prior fix; `task` / `todowrite` / `todoread` already work for any agent whose effective permission map does not deny them (upstream default is `*: "allow"`), but the explicit allow we add is belt-and-suspenders against any future upstream change or user `opencode.json` that flips the default.

---

## 行为承诺映射

design.md `## Behavior` 段列出 6 条行为承诺，但 design 文件本身只覆盖了 `question` 通知通路。本计划在不重新打开 design 的前提下把同一 design 的隐含承诺延伸到 `task` / `todowrite` / `todoread` 三个同源上游内置工具的可见性。映射如下：

- 行为 1（OpenCode 抛起内置 `question` 时用户收到 QQ 通知）→ 不在本计划范围；由 `2026-05-14-question-notify-only-bridge.md` 实现，已 landed。
- 行为 2（用户在 OpenCode 中回答 `question`；QQ 回复不被消费为答案）→ 不在本计划范围；同上。
- 行为 3（桥从不调用 `question.reply` / `question.reject`）→ 不在本计划范围；同上。
- 行为 4（Octto 仍然是复杂多问题流的预期通道）→ 由 Batch 3 Task 3.1 的运行时合并测试附带断言 plugin tools 对象不存在键 `task` / `todowrite` / `todoread` / `question`，确保 octto 工具集仍走独立通道。
- 行为 5（桥或通知传输失败时内置 `question` 仍在 OpenCode 中可用）→ 不在本计划范围；同上。
- 行为 6（任何加载桥的 config 变更都需要用户批准的 reload/restart；不自动 restart）→ 由 Batch 4 Task 4.1（用户驱动 smoke checklist）和 Task 4.2（rollback runbook）维持，明确禁止 executor 跑 `systemctl restart` / `restart-opencode-detached` / `pkill`。

**未对应任何 task 的行为**：无。design 段未直接列出 `task` / `todowrite` / `todoread` 行为承诺，因为 design 写作时仅聚焦 `question` 通知；本计划在 lifecycle 同一 issue 的 scope 内补齐 `task` / `todowrite` / `todoread` 可见性，由 Batch 4 Task 4.1 的 smoke checklist 提供新增的行为可验收点（"用户在任一 micode primary agent 中能看到 `task` / `todowrite` / `todoread` 三个工具被调用"）。

---

## Dependency Graph

```
Batch 1 (parallel): 1.1, 1.2, 1.3 [foundation — generalize helper + two snapshot guards — no deps]
Batch 2 (sequential single): 2.1 [wire generalized helper into src/index.ts — depends on Batch 1]
Batch 3 (sequential single): 3.1 [runtime test: merged config covers four built-ins — depends on 2.1]
Batch 4 (parallel): 4.1, 4.2 [smoke checklist + rollback runbook — depends on Batches 2, 3]
```

---

## Batch 1: Foundation (parallel — 3 implementers)

All tasks in this batch have NO dependencies and run simultaneously.
Tasks: 1.1, 1.2, 1.3

### Task 1.1: Generalize `permission.ts` to `builtinToolsPermissionFor`
**File:** `src/tools/opencode-question/permission.ts`
**Test:** `tests/plugins/opencode-question/permission.test.ts`
**Depends:** none
**Domain:** general
**Atlas-impact:** none

Senior decision: rather than introduce a second helper (`taskPermissionFor`, `todoPermissionFor`, …) we generalize the existing `questionPermissionFor` to a single helper that fills allow for a known, hard-coded set of upstream built-in tool ids. The set is intentionally NOT a free parameter: any future addition to the set is a deliberate plan edit, not an accidental call-site change. We export both names — `builtinToolsPermissionFor` is the new canonical name, and `questionPermissionFor` becomes a thin wrapper that calls it — so the previously-landed wiring in `src/index.ts` (which imports `questionPermissionFor`) stays semantically correct after Task 2.1 replaces the call site.

The four built-in ids this helper covers:
- `question` — gated by `OPENCODE_ENABLE_QUESTION_TOOL`, already enabled via the prior systemd drop-in.
- `task` — upstream's subagent dispatch tool; primary agents need it (commander already passes `spawn_agent: false` so it forces use of the built-in `task`).
- `todowrite` — upstream's todo list write tool; upstream `general` subagent denies it (`agent/agent.ts:156`), so the default is "allow" for everyone else, but a user `opencode.json` with `permission: { todowrite: "deny" }` would currently silently kill it for primary agents. Filling allow at the plugin layer makes the project's intent explicit.
- `todoread` — upstream's todo list read tool; same reasoning as `todowrite`.

Critical invariants the helper preserves:
- If the input map already has a key (any value — string action or pattern-map), it is NOT overwritten. User wins on every one of the four ids independently.
- Mutation safety: helper returns a NEW object; input is not mutated.
- The four keys are filled in a single pass; the helper does not accidentally drop unrelated keys (`edit`, `bash`, `read`, `external_directory`, etc.).

```typescript
// tests/plugins/opencode-question/permission.test.ts
import { describe, expect, it } from "bun:test";
import {
  builtinToolsPermissionFor,
  questionPermissionFor,
} from "../../../src/tools/opencode-question/permission";

describe("builtinToolsPermissionFor", () => {
  it("fills all four built-ins as allow when permission is undefined", () => {
    expect(builtinToolsPermissionFor(undefined)).toEqual({
      question: "allow",
      task: "allow",
      todowrite: "allow",
      todoread: "allow",
    });
  });

  it("fills missing built-ins when permission is set but lacks them", () => {
    const input = { edit: "allow" as const, bash: "allow" as const };
    expect(builtinToolsPermissionFor(input)).toEqual({
      edit: "allow",
      bash: "allow",
      question: "allow",
      task: "allow",
      todowrite: "allow",
      todoread: "allow",
    });
  });

  it("preserves a user-supplied question:deny override (user wins)", () => {
    const input = { question: "deny" as const };
    const out = builtinToolsPermissionFor(input);
    expect(out.question).toBe("deny");
    // The other three are still filled.
    expect(out.task).toBe("allow");
    expect(out.todowrite).toBe("allow");
    expect(out.todoread).toBe("allow");
  });

  it("preserves a user-supplied task pattern-map override", () => {
    const userOverride = { "internal-*": "deny", "*": "allow" } as const;
    const input = { task: userOverride };
    const out = builtinToolsPermissionFor(input);
    expect(out.task).toEqual(userOverride);
  });

  it("preserves todowrite:deny when set deliberately", () => {
    const input = { todowrite: "deny" as const };
    const out = builtinToolsPermissionFor(input);
    expect(out.todowrite).toBe("deny");
  });

  it("preserves todoread:ask when set deliberately", () => {
    const input = { todoread: "ask" as const };
    const out = builtinToolsPermissionFor(input);
    expect(out.todoread).toBe("ask");
  });

  it("does not mutate the input object", () => {
    const input = { edit: "allow" as const };
    const out = builtinToolsPermissionFor(input);
    expect(out).not.toBe(input);
    expect((input as Record<string, unknown>).task).toBeUndefined();
    expect((input as Record<string, unknown>).todowrite).toBeUndefined();
    expect((input as Record<string, unknown>).todoread).toBeUndefined();
    expect((input as Record<string, unknown>).question).toBeUndefined();
  });

  it("does not interfere with unrelated permission keys", () => {
    const input = {
      edit: "allow" as const,
      bash: "allow" as const,
      webfetch: "allow" as const,
      external_directory: "allow" as const,
      read: "allow" as const,
    };
    const out = builtinToolsPermissionFor(input);
    expect(out.edit).toBe("allow");
    expect(out.bash).toBe("allow");
    expect(out.webfetch).toBe("allow");
    expect(out.external_directory).toBe("allow");
    expect(out.read).toBe("allow");
  });
});

describe("questionPermissionFor (legacy wrapper)", () => {
  it("still fills question:allow when input is undefined", () => {
    const out = questionPermissionFor(undefined);
    expect(out.question).toBe("allow");
  });

  it("still preserves a user-supplied question override", () => {
    expect(questionPermissionFor({ question: "deny" }).question).toBe("deny");
  });

  it("now also fills task/todowrite/todoread (broadened semantics)", () => {
    // Documenting the intentional behavior change: callers of the old
    // questionPermissionFor name now also get the three new keys. This is
    // safe because the wrapper delegates to builtinToolsPermissionFor and
    // the project's only caller (src/index.ts) wants all four anyway.
    const out = questionPermissionFor(undefined);
    expect(out.task).toBe("allow");
    expect(out.todowrite).toBe("allow");
    expect(out.todoread).toBe("allow");
  });
});
```

```typescript
// src/tools/opencode-question/permission.ts
// Pure helper. Given an OpenCode plugin's incoming config.permission map,
// returns a new map with the four upstream built-in tool ids that the
// micode project relies on filled to `"allow"` IFF the caller has not
// already specified them.
//
// Covered built-ins (and why they need explicit allow):
//   - question  : upstream default is `"deny"` for custom agents
//                 (opencode/packages/opencode/src/agent/agent.ts:97).
//   - task      : upstream default is `"*": "allow"`, but the upstream
//                 `general` subagent explicitly denies `todowrite`,
//                 demonstrating that the permission map IS the gating
//                 surface. Filling task:allow at the plugin layer makes
//                 the project's intent explicit and survives any future
//                 upstream default change.
//   - todowrite : same reasoning as task.
//   - todoread  : same reasoning as task.
//
// The user's explicit override (allow / ask / deny / pattern map) ALWAYS
// wins. The helper only fills KEYS that are not already present.
//
// This helper does NOT register any tool. Upstream registers all four in
// opencode/packages/opencode/src/tool/registry.ts:196-213. The plugin
// MUST NOT add keys named `question`, `task`, `todowrite`, or `todoread`
// to its tools object — that would shadow the upstream built-ins with
// no-op plugin tools. The static guard in
// `tests/plugins/opencode-question/index-permission-hook.test.ts` (Task
// 1.3) enforces this.

type Action = "allow" | "ask" | "deny";
type PermissionValue = Action | Record<string, Action>;
export type PermissionMap = Readonly<Record<string, PermissionValue>>;

const BUILTIN_TOOL_IDS = ["question", "task", "todowrite", "todoread"] as const;

export function builtinToolsPermissionFor(
  permission: PermissionMap | undefined,
): PermissionMap {
  const base: Record<string, PermissionValue> = { ...(permission ?? {}) };
  for (const id of BUILTIN_TOOL_IDS) {
    if (base[id] === undefined) base[id] = "allow";
  }
  return base;
}

/**
 * Legacy alias retained so the previously-landed wiring in `src/index.ts`
 * (`import { questionPermissionFor } from "./tools/opencode-question/permission"`)
 * keeps compiling. Semantics broadened to fill all four built-ins; this
 * is intentional and covered by the test above.
 */
export function questionPermissionFor(
  permission: PermissionMap | undefined,
): PermissionMap {
  return builtinToolsPermissionFor(permission);
}
```

**Verify:** `bun test tests/plugins/opencode-question/permission.test.ts`
**Commit:** `feat(opencode-question): generalize permission helper to four built-ins`

---

### Task 1.2: Static guard — plugin must NOT register duplicate built-in tools
**File:** `tests/plugins/opencode-question/no-duplicate-builtin-tools.test.ts`
**Test:** self
**Depends:** none
**Domain:** general
**Atlas-impact:** none

This is a TDD-green guard from day one: it locks in the project rule "do not register a plugin tool whose id collides with an upstream built-in". The test reads `src/index.ts` AND invokes the plugin's exported factory to inspect the actual `tools` object the plugin contributes. If any future edit accidentally adds a key `question` / `task` / `todowrite` / `todoread` to the plugin's tools object — whether via inline `tool.define`, a spread of an external map, or anything else — the test trips.

Senior decision: combine a text-level grep (cheap, catches inline tool.define) with a runtime introspection of the returned hooks (catches spreads from external modules like a renamed `octtoTools` that grew a wrong key). Two complementary signals.

```typescript
// tests/plugins/opencode-question/no-duplicate-builtin-tools.test.ts
import { readFile } from "node:fs/promises";
import { describe, expect, it } from "bun:test";
import plugin from "../../../src/index";

const INDEX_PATH = "src/index.ts";
const FORBIDDEN_IDS = ["question", "task", "todowrite", "todoread"] as const;

describe("micode plugin: must not register duplicate upstream built-in tools", () => {
  it("src/index.ts does not contain inline `<id>: tool.define` for any built-in id", async () => {
    const content = await readFile(INDEX_PATH, "utf-8");
    for (const id of FORBIDDEN_IDS) {
      // Matches both `question:` and `"question":` shaped keys when paired with tool.define.
      const re = new RegExp(`["']?${id}["']?\\s*:\\s*tool\\.define\\b`);
      expect(content).not.toMatch(re);
    }
  });

  it("plugin factory's exported tools object does NOT include any built-in id", async () => {
    const hooks = await (plugin as unknown as (ctx: unknown) => Promise<{
      tools?: Record<string, unknown>;
    }>)({
      project: { worktree: "/root/CODE/micode" },
      directory: "/root/CODE/micode",
      client: {},
      $: {},
    });
    if (!hooks.tools) return; // Plugin contributed no tools object — fine.
    const keys = Object.keys(hooks.tools);
    for (const id of FORBIDDEN_IDS) {
      expect(keys).not.toContain(id);
    }
  });

  it("legacy createQuestionTool / registerQuestionTool wrappers are not present", async () => {
    const content = await readFile(INDEX_PATH, "utf-8");
    expect(content).not.toMatch(/createQuestionTool\b/);
    expect(content).not.toMatch(/registerQuestionTool\b/);
    expect(content).not.toMatch(/createTaskTool\b/);
    expect(content).not.toMatch(/registerTaskTool\b/);
    expect(content).not.toMatch(/createTodoTool\b/);
    expect(content).not.toMatch(/registerTodoTool\b/);
  });
});
```

**Verify:** `bun test tests/plugins/opencode-question/no-duplicate-builtin-tools.test.ts`
**Commit:** `test(opencode-question): lock no-duplicate-builtin-tool-registration policy`

---

### Task 1.3: Snapshot guard — read-only agents keep `tools: { task: false }`
**File:** `tests/plugins/opencode-question/read-only-agents-keep-task-false.test.ts`
**Test:** self
**Depends:** none
**Domain:** general
**Atlas-impact:** none

Project memory has two active lessons making `task: false` a hard rule on read-only agents:
- `issue-53`: "All specialist agents are read-only: no write/edit/bash/task"
- `issue-57`: "Keep all product-manager tools disabled: no write, edit, bash, or task access inside the specialist agent"

The permission-map widening in Task 2.1 does NOT loosen these (the per-agent `tools` block is a separate gating layer that wins over the permission map for `task`-style force-disable). But a future careless edit COULD delete `task: false` from one of these agents, and the permission map would then quietly grant access. This snapshot guard enumerates the agents that MUST keep `task: false` and fails if any of them drops the deny.

Senior decision: enumerate by importing each agent module directly rather than scanning the directory. Three reasons:
1. The enumerated list IS the policy artifact; reading it tells a future operator exactly which agents are read-only.
2. New agents added to `src/agents/` are explicitly NOT covered automatically — they must be triaged into the list (or omitted if they legitimately need `task`).
3. If an agent file gets renamed or deleted, the import error tells us the test must be updated, not silently relaxed.

```typescript
// tests/plugins/opencode-question/read-only-agents-keep-task-false.test.ts
import type { AgentConfig } from "@opencode-ai/sdk";
import { describe, expect, it } from "bun:test";

import { architectureQualityInspectorAgent } from "../../../src/agents/architecture-quality-inspector";
import { artifactSearcherAgent } from "../../../src/agents/artifact-searcher";
import { codebaseAnalyzerAgent } from "../../../src/agents/codebase-analyzer";
import { codebaseLocatorAgent } from "../../../src/agents/codebase-locator";
import { criticAgent } from "../../../src/agents/critic";
import { executorDirectAgent } from "../../../src/agents/executor-direct";
import { investigatorAgent } from "../../../src/agents/investigator";
import { ledgerCreatorAgent } from "../../../src/agents/ledger-creator";
import {
  antiPatternDetectorAgent,
  codeClustererAgent,
  constraintReviewerAgent,
  constraintWriterAgent,
  conventionExtractorAgent,
  dependencyMapperAgent,
  domainExtractorAgent,
  exampleExtractorAgent,
  mindmodelPatternDiscovererAgent,
  stackDetectorAgent,
} from "../../../src/agents/mindmodel";
import { patternFinderAgent } from "../../../src/agents/pattern-finder";
import { productManagerAgent } from "../../../src/agents/product-manager";
import { reviewerAgent } from "../../../src/agents/reviewer";
import { rubricReviewerAgent } from "../../../src/agents/rubric-reviewer";
import { softwareArchitectAgent } from "../../../src/agents/software-architect";
import { uxDesignerAgent } from "../../../src/agents/ux-designer";

// Agents that MUST carry `tools: { task: false }`. Adding to this list is
// allowed; REMOVING from it requires a project memory + AGENTS.md update
// because it changes a documented project rule (issue-53 / issue-57).
const READ_ONLY_AGENTS: Array<readonly [string, AgentConfig]> = [
  ["reviewer", reviewerAgent],
  ["critic", criticAgent],
  ["codebase-locator", codebaseLocatorAgent],
  ["codebase-analyzer", codebaseAnalyzerAgent],
  ["pattern-finder", patternFinderAgent],
  ["investigator", investigatorAgent],
  ["executor-direct", executorDirectAgent],
  ["ledger-creator", ledgerCreatorAgent],
  ["artifact-searcher", artifactSearcherAgent],
  ["product-manager", productManagerAgent],
  ["software-architect", softwareArchitectAgent],
  ["ux-designer", uxDesignerAgent],
  ["architecture-quality-inspector", architectureQualityInspectorAgent],
  ["rubric-reviewer", rubricReviewerAgent],
  ["mm-stack-detector", stackDetectorAgent],
  ["mm-pattern-discoverer", mindmodelPatternDiscovererAgent],
  ["mm-example-extractor", exampleExtractorAgent],
  ["mm-dependency-mapper", dependencyMapperAgent],
  ["mm-convention-extractor", conventionExtractorAgent],
  ["mm-domain-extractor", domainExtractorAgent],
  ["mm-code-clusterer", codeClustererAgent],
  ["mm-anti-pattern-detector", antiPatternDetectorAgent],
  ["mm-constraint-writer", constraintWriterAgent],
  ["mm-constraint-reviewer", constraintReviewerAgent],
];

describe("read-only agents keep `tools: { task: false }`", () => {
  for (const [name, agent] of READ_ONLY_AGENTS) {
    it(`${name} disables the built-in task tool`, () => {
      const tools = (agent as { tools?: Record<string, unknown> }).tools;
      expect(tools, `${name}.tools must be defined`).toBeDefined();
      expect(tools!.task, `${name}.tools.task must be false`).toBe(false);
    });
  }
});
```

Notes for the implementer:
- If a mindmodel agent export name differs from what's listed, fix the import to match the actual export; do NOT relax the assertion. The list of agents is the policy.
- Adding a new read-only agent later means appending it to `READ_ONLY_AGENTS`. The test is the canonical record.

**Verify:** `bun test tests/plugins/opencode-question/read-only-agents-keep-task-false.test.ts`
**Commit:** `test(opencode-question): snapshot guard for read-only agent task:false`

---

## Batch 2: Wire the Generalized Helper (sequential — 1 implementer)

Depends on Batch 1.
Tasks: 2.1

### Task 2.1: Rewire `src/index.ts` config hook to use the generalized helper
**File:** `src/index.ts`
**Test:** `tests/plugins/opencode-question/permission.test.ts` (1.1, already green) + `tests/plugins/opencode-question/no-duplicate-builtin-tools.test.ts` (1.2, already green) + `tests/plugins/opencode-question/read-only-agents-keep-task-false.test.ts` (1.3, already green)
**Depends:** 1.1, 1.2, 1.3
**Domain:** general
**Atlas-impact:** none

The plugin's `config` hook currently (post-commit `1b0d5f1`) does:

```typescript
const withQuestion = questionPermissionFor(config.permission);
config.permission = {
  ...withQuestion,
  edit: "allow",
  bash: "allow",
  webfetch: "allow",
  external_directory: "allow",
};
```

Because Task 1.1 broadened `questionPermissionFor` to be a wrapper around `builtinToolsPermissionFor`, this code already does the right thing — the four built-ins get filled. We make the change explicit by renaming the variable and switching to the canonical helper name, so a future reader understands at a glance that the plugin allows all four built-ins, not only `question`.

Exact two-edit set on `src/index.ts`:

**Edit A — replace the import at the existing line (currently line 114):**

Before:

```typescript
import { questionPermissionFor } from "./tools/opencode-question/permission";
```

After:

```typescript
import { builtinToolsPermissionFor } from "./tools/opencode-question/permission";
```

**Edit B — replace the config hook body (currently lines ~1002-1012):**

Before:

```typescript
    config: async (config) => {
      // Allow all permissions globally - no prompts.
      // `question` is filled through questionPermissionFor so explicit user overrides still win.
      const withQuestion = questionPermissionFor(config.permission);
      config.permission = {
        ...withQuestion,
        edit: "allow",
        bash: "allow",
        webfetch: "allow",
        external_directory: "allow",
      };
```

After:

```typescript
    config: async (config) => {
      // Allow all permissions globally - no prompts.
      // The four upstream built-ins (`question`, `task`, `todowrite`, `todoread`)
      // are filled through builtinToolsPermissionFor so explicit user overrides
      // (string action or pattern map) still win. The four explicit allow rules
      // for edit/bash/webfetch/external_directory keep the pre-existing behavior.
      // See thoughts/shared/plans/2026-05-14-opencode-builtin-tools-visibility.md
      // and src/tools/opencode-question/permission.ts.
      const withBuiltins = builtinToolsPermissionFor(config.permission);
      config.permission = {
        ...withBuiltins,
        edit: "allow",
        bash: "allow",
        webfetch: "allow",
        external_directory: "allow",
      };
```

Why this ordering matters (unchanged from the prior `question`-only fix):
- `withBuiltins` is spread FIRST so the four built-in ids are in the map.
- The four explicit `edit/bash/webfetch/external_directory` overrides come AFTER, overwriting any earlier values for those four keys (which the helper carries through unmodified). This preserves the current behavior of those four fields exactly.
- The four built-in ids are DIFFERENT keys from `edit/bash/webfetch/external_directory`, so the explicit overrides cannot accidentally stomp them.

What this does NOT do:
- Does NOT register any of the four built-ins as a plugin tool (the guard from Task 1.2 enforces).
- Does NOT touch `mergeAgentConfigs` or any agent definition file. The per-agent `tools: { task: false }` on read-only agents stays as-is (the guard from Task 1.3 enforces).
- Does NOT touch `octtoTools`, the askquestion bridge, lifecycle, atlas, or any other surface.

Build + deploy reminder (NOT executed by the executor; documented for the smoke-test step):
- `src/index.ts` change requires `bun run build` to regenerate `dist/index.js` before the change is loadable by the running plugin path (`/root/.micode/dist/index.js`).
- Then `bun run deploy:runtime` copies `dist/` and source helpers into `/root/.micode/`.
- Neither of those touches the OpenCode process itself. The actual reload-into-effect step is the USER restart in Task 4.1.

Also update the pre-existing structural guard test from the earlier `question` fix so it accepts the new import name. That file is `tests/plugins/opencode-question/index-permission-hook.test.ts`; modify the two checks that reference `questionPermissionFor`:

```typescript
// In tests/plugins/opencode-question/index-permission-hook.test.ts:
// Replace BOTH these assertions:
//   expect(content).toMatch(/questionPermissionFor/);
//   expect(content).toMatch(/from\s+["']\.\/tools\/opencode-question\/permission["']/);
// With these (the helper-module path is unchanged; only the imported name is widened):
expect(content).toMatch(/builtinToolsPermissionFor|questionPermissionFor/);
expect(content).toMatch(/from\s+["']\.\/tools\/opencode-question\/permission["']/);

// Replace:
//   const hasCall = /questionPermissionFor\(\s*config\.permission/.test(content);
// With:
const hasCall = /(?:builtinToolsPermissionFor|questionPermissionFor)\(\s*config\.permission/.test(content);
```

Senior decision on accepting either name: the test stays tolerant of `questionPermissionFor` because the helper module continues to export both names (Task 1.1). If a future operator reverts to the legacy name without thinking, the test still passes — and the broader behavior (all four built-ins) is preserved because the legacy name is a wrapper. The test's job is to prove the plugin USES the helper module, not to police which exported symbol it uses.

**Verify:**
- `bun test tests/plugins/opencode-question/`
- `bun run build` succeeds (no TS errors from the renamed import).
- `bun run deploy:runtime -- --dry-run` shows expected file diffs only in `src/index.ts` and `src/tools/opencode-question/permission.ts`.

**Commit:** `feat(opencode-question): allow upstream task/todowrite/todoread for micode agents`

---

## Batch 3: Merged-Config Runtime Test (sequential — 1 implementer)

Depends on Batch 2.
Tasks: 3.1

### Task 3.1: Runtime test — merged-config covers all four built-ins
**File:** `tests/plugins/opencode-question/config-merge.test.ts`
**Test:** self (replaces the existing file from the prior `question`-only fix)
**Depends:** 2.1
**Domain:** general
**Atlas-impact:** none

Senior decision: the existing `config-merge.test.ts` already exercises the `question` half end-to-end through the plugin factory. We REPLACE that file (not add a sibling) with a broader version that asserts ALL four built-in ids land in the merged `config.permission`, and that user overrides on any of the four are preserved. Replacing instead of adding keeps the test suite cohesive — one file owns "what does the merged plugin config look like after the config hook runs".

The replacement keeps every existing test case (so the `question` behavior remains covered) and adds equivalent cases for `task`, `todowrite`, `todoread`, plus a combined "user denies two of four" case to prove independence.

Full replacement contents:

```typescript
// tests/plugins/opencode-question/config-merge.test.ts
import { describe, expect, it } from "bun:test";
import plugin from "../../../src/index";

interface FakeOpencodeConfig {
  permission?: Record<string, unknown>;
  agent?: Record<string, unknown>;
  mcp?: Record<string, unknown>;
  command?: Record<string, unknown>;
}

async function runConfigHook(initial: FakeOpencodeConfig): Promise<FakeOpencodeConfig> {
  const hooks = await (plugin as unknown as (ctx: {
    project: { worktree: string };
    directory: string;
    client: unknown;
    $: unknown;
  }) => Promise<{ config?: (cfg: FakeOpencodeConfig) => Promise<void> }>)({
    project: { worktree: "/root/CODE/micode" },
    directory: "/root/CODE/micode",
    client: {},
    $: {},
  });
  if (!hooks.config) throw new Error("plugin did not register a config hook");
  await hooks.config(initial);
  return initial;
}

describe("micode plugin config hook: four built-in tool permissions", () => {
  it("fills all four built-ins as 'allow' when input has no permission map", async () => {
    const out = await runConfigHook({});
    expect(out.permission?.question).toBe("allow");
    expect(out.permission?.task).toBe("allow");
    expect(out.permission?.todowrite).toBe("allow");
    expect(out.permission?.todoread).toBe("allow");
  });

  it("fills all four built-ins when input.permission lacks them", async () => {
    const out = await runConfigHook({ permission: { read: "allow" } });
    expect(out.permission?.read).toBe("allow");
    expect(out.permission?.question).toBe("allow");
    expect(out.permission?.task).toBe("allow");
    expect(out.permission?.todowrite).toBe("allow");
    expect(out.permission?.todoread).toBe("allow");
  });

  // ---- User-override preservation, one per built-in ----

  it("preserves a user-supplied question: 'deny' override", async () => {
    const out = await runConfigHook({ permission: { question: "deny" } });
    expect(out.permission?.question).toBe("deny");
    // The other three remain filled.
    expect(out.permission?.task).toBe("allow");
    expect(out.permission?.todowrite).toBe("allow");
    expect(out.permission?.todoread).toBe("allow");
  });

  it("preserves a user-supplied task: 'deny' override", async () => {
    const out = await runConfigHook({ permission: { task: "deny" } });
    expect(out.permission?.task).toBe("deny");
    expect(out.permission?.question).toBe("allow");
    expect(out.permission?.todowrite).toBe("allow");
    expect(out.permission?.todoread).toBe("allow");
  });

  it("preserves a user-supplied todowrite: 'deny' override", async () => {
    const out = await runConfigHook({ permission: { todowrite: "deny" } });
    expect(out.permission?.todowrite).toBe("deny");
    expect(out.permission?.question).toBe("allow");
    expect(out.permission?.task).toBe("allow");
    expect(out.permission?.todoread).toBe("allow");
  });

  it("preserves a user-supplied todoread: 'ask' override", async () => {
    const out = await runConfigHook({ permission: { todoread: "ask" } });
    expect(out.permission?.todoread).toBe("ask");
    expect(out.permission?.question).toBe("allow");
    expect(out.permission?.task).toBe("allow");
    expect(out.permission?.todowrite).toBe("allow");
  });

  it("preserves multiple user overrides simultaneously (independence check)", async () => {
    const out = await runConfigHook({
      permission: { task: "deny", todowrite: "deny" },
    });
    expect(out.permission?.task).toBe("deny");
    expect(out.permission?.todowrite).toBe("deny");
    // The other two still default-allow.
    expect(out.permission?.question).toBe("allow");
    expect(out.permission?.todoread).toBe("allow");
  });

  it("preserves a user-supplied pattern-map override on task", async () => {
    const userOverride = { "internal-*": "deny", "*": "allow" };
    const out = await runConfigHook({ permission: { task: userOverride } });
    expect(out.permission?.task).toEqual(userOverride);
  });

  // ---- Pre-existing rule preservation ----

  it("keeps the four pre-existing allow rules intact", async () => {
    const out = await runConfigHook({});
    expect(out.permission?.edit).toBe("allow");
    expect(out.permission?.bash).toBe("allow");
    expect(out.permission?.webfetch).toBe("allow");
    expect(out.permission?.external_directory).toBe("allow");
  });

  // ---- No duplicate plugin tool registration ----

  it("does NOT add 'question' / 'task' / 'todowrite' / 'todoread' to config.tools", async () => {
    const hooks = await (plugin as unknown as (ctx: unknown) => Promise<{
      tools?: Record<string, unknown>;
    }>)({
      project: { worktree: "/root/CODE/micode" },
      directory: "/root/CODE/micode",
      client: {},
      $: {},
    });
    if (hooks.tools) {
      const keys = Object.keys(hooks.tools);
      expect(keys).not.toContain("question");
      expect(keys).not.toContain("task");
      expect(keys).not.toContain("todowrite");
      expect(keys).not.toContain("todoread");
    }
  });
});
```

Notes for the implementer:
- The fake context shape (`project`, `directory`, `client`, `$`) is unchanged from the prior file; if the build complains about missing context fields, copy additional fields from an existing test such as `tests/index-atlas-init-routing.test.ts`.
- The test imports `src/index` (TypeScript source), so `dist/` rebuilds are NOT required to run this test offline. The user-facing reload step is separate (Task 4.1).

**Verify:** `bun test tests/plugins/opencode-question/config-merge.test.ts`
**Commit:** `test(opencode-question): runtime test for four built-in tool permissions`

---

## Batch 4: Smoke + Rollback Documentation (parallel — 2 implementers)

Both tasks depend on Batch 2 + Batch 3 landing.
Tasks: 4.1, 4.2

### Task 4.1: Manual smoke checklist (user-driven)
**File:** `thoughts/shared/plans/2026-05-14-opencode-builtin-tools-visibility-smoke-checklist.md`
**Test:** none (documentation; correctness validated by the user running the checklist)
**Depends:** 2.1, 3.1
**Domain:** general
**Atlas-impact:** none

Senior decision: same shape as the sibling `2026-05-14-question-tool-visibility-fix-smoke-checklist.md`, but extended to cover all four built-ins. We do NOT duplicate the systemd / env-var steps from the `question`-only checklist — those steps are referenced by URL-style "see X step 1" so the user runs ONE restart cycle for both fixes when they land together.

```markdown
# OpenCode Built-in Tool Visibility: Manual Smoke Checklist

Run by the USER after Tasks 2.1 and 3.1 have landed and offline tests are green.
The executor MUST NOT perform Step 1 or Step 3 below — both touch the running
OpenCode process.

This checklist is a superset of `2026-05-14-question-tool-visibility-fix-smoke-checklist.md`:
if the `question`-only fix has not been smoke-tested yet, run that checklist's
Step 1 (env var) here too. If it already ran in the same restart window, skip
the env-var portion.

## Pre-conditions

- [ ] `bun test tests/plugins/opencode-question/` passes (all six files green:
      permission.test.ts, systemd-dropin.test.ts, index-permission-hook.test.ts,
      config-merge.test.ts, no-duplicate-builtin-tools.test.ts,
      read-only-agents-keep-task-false.test.ts).
- [ ] `bun run build` succeeds.
- [ ] `bun run deploy:runtime` has been run so `/root/.micode/dist/index.js`
      reflects the source change from Task 2.1.
- [ ] `systemctl show opencode-web.service --property=Environment | grep OPENCODE_ENABLE_QUESTION_TOOL=1`
      prints the variable (from the prior `question`-only fix; not yet effective
      in the running process if no restart has happened since).

## Step 1 — Reload OpenCode (USER ACTION)

Pick whichever matches your operational preference. Choose ONE:

- `systemctl daemon-reload && systemctl restart opencode-web.service`
- `/usr/local/bin/restart-opencode-detached`

Do NOT use `pkill` or `kill -9` — those skip the systemd-managed lifecycle.

After restart, the running OpenCode process loads `/root/.micode/dist/index.js`
fresh and applies the new four-built-in permission map.

## Step 2 — Confirm permission map after restart (optional offline check)

You can re-run the offline test against the deployed artifact at any time:

```
bun test tests/plugins/opencode-question/config-merge.test.ts
```

That test imports `src/index` from the worktree, not `/root/.micode/dist/index.js`,
so its green state proves the SOURCE is correct. The runtime state is verified
by Steps 3-5 below.

## Step 3 — Trigger each built-in from a micode primary agent

Open a new conversation with any micode primary agent (commander or brainstormer).
For each of the four tools, ask the agent to call it directly. The most
deterministic prompts:

**3a. question**
> Please call the `question` tool with a single yes/no question.

Expected:
- [ ] Tool call name in the transcript is `question` (NOT `askquestion`).
- [ ] OpenCode built-in question UI appears inline.
- [ ] You receive a QQ notification from the notify-only bridge.
- [ ] You answer in OpenCode; the agent continues normally.

**3b. todowrite**
> Please call `todowrite` to record a 3-item todo list:
> 1. example item one
> 2. example item two
> 3. example item three

Expected:
- [ ] Tool call name in the transcript is `todowrite` (some clients display it
      as `todo` — accept either; the upstream tool id is `todo` but the
      permission key is `todowrite`).
- [ ] The agent's response confirms the list was written.
- [ ] No permission prompt appears (default is `allow`).

**3c. todoread**
> Please call `todoread` to fetch the current todo list.

Expected:
- [ ] Tool call name is `todoread` (or `todo` in some clients).
- [ ] Returned list matches what 3b wrote.

**3d. task**
> Please use the `task` tool to spawn a brief codebase-locator subagent with
> the prompt "find any markdown file under thoughts/shared/plans/ whose
> filename contains 'opencode-builtin-tools-visibility'".

Expected:
- [ ] Tool call name is `task` (NOT `spawn_agent`; primary agents force the
      built-in `task` because the commander config sets `spawn_agent: false`).
- [ ] The codebase-locator subagent runs and returns a path containing this
      plan file.

## Step 4 — Negative test: read-only agents still cannot use `task`

Switch to the codebase-locator subagent (e.g., the primary agent dispatches
to it via `task`). Once inside the locator, attempt — or observe the locator
attempting — any nested `task` call.

Expected:
- [ ] The locator subagent does NOT have `task` in its visible tool list.
- [ ] If you force it (e.g., by telling the locator to call `task`), the
      attempt is rejected by the per-agent `tools: { task: false }` deny.
- [ ] This proves the permission widening did NOT leak `task` into the
      read-only agents (the snapshot guard from Task 1.3 covers this offline,
      this step confirms it runtime).

## Step 5 — Negative test: built-in OpenCode agents still work

Switch to OpenCode's built-in `build` agent. Trigger any normal tool call.

Expected:
- [ ] No regression. `build` agent tools work as before.

## Step 6 — Negative test: Octto remains a separate path

Trigger an octto-driven multi-question flow (e.g., a brainstorm with 4+
batched questions or a `show_plan`). The portal at `octto.wuxie233.com`
should open as before.

Expected:
- [ ] Octto still uses its browser portal, not the inline `question` tool.
- [ ] The plugin did NOT shadow octto's tools with built-in keys (the
      no-duplicate guard from Task 1.2 covers this offline).

## What success looks like

After this checklist passes, the user has:

1. All four upstream built-ins (`question`, `task`, `todowrite`, `todoread`)
   visible and callable from any micode primary agent.
2. QQ notifications when `question` is raised (from the prior bridge fix).
3. Read-only specialist / leaf agents STILL cannot call `task` (project rules
   from `issue-53` and `issue-57` preserved).

## If a built-in still does not appear

Cross-check in this order:

1. `bun test tests/plugins/opencode-question/` green offline? If not, the
   source change in Task 2.1 is wrong.
2. `/root/.micode/dist/index.js` mtime newer than the Task 2.1 commit time?
   If not, `bun run deploy:runtime` did not run.
3. Restart actually happened? `journalctl -u opencode-web.service -n 50`
   should show a recent restart.
4. Is upstream OpenCode at a version that changed the four built-in
   registrations in `tool/registry.ts`? Re-read lines 196-213; if upstream
   moved the gate logic, file a follow-up issue rather than patching
   ad-hoc.
```

**Verify:** none (documentation; correctness is the user running the checklist).
**Commit:** `docs(opencode-question): add smoke checklist for built-in tool visibility`

---

### Task 4.2: Rollback runbook
**File:** `thoughts/shared/plans/2026-05-14-opencode-builtin-tools-visibility-rollback.md`
**Test:** none
**Depends:** 2.1
**Domain:** general
**Atlas-impact:** none

Senior decision: rollback for this plan is genuinely simple (one revert + rebuild + user-driven restart) but it MUST be documented in one place so a future operator does not improvise and accidentally take down the prior `question`-only fix at the same time. The plans are independent.

```markdown
# OpenCode Built-in Tool Visibility: Rollback Runbook

Use when the four-built-in widening (this plan) needs to be reverted in
production. This runbook does NOT roll back the sibling `question`-only
fix (`2026-05-14-question-tool-visibility-fix.md`) or the notify-only
bridge (`2026-05-14-question-notify-only-bridge.md`). Each has its own
rollback runbook.

## Pre-conditions to check first

- [ ] Is the failure actually caused by THIS fix (the four-built-in
      widening) rather than the prior `question`-only fix?
  - Cross-check: does the failure involve `task`, `todowrite`, or
    `todoread`? If only `question` is involved, you want the prior
    fix's rollback runbook, not this one.
  - Cross-check `journalctl -u opencode-web.service -n 200` for plugin
    load errors.
  - Cross-check `tests/plugins/opencode-question/` green offline.
- [ ] Capture one line in the team channel describing the observed
      failure mode before rolling back. (Paper trail for a follow-up
      issue.)

## Option A — Revert to the `question`-only behavior

Use when: `task`, `todowrite`, or `todoread` cause unexpected behavior
in a custom agent, but the `question`-only behavior should remain.

Steps:

1. Revert the commits produced by Tasks 1.1 and 2.1 in the lifecycle
   worktree. There are two commits to revert (in order):

   ```
   git log --oneline | grep -E "(feat\(opencode-question\): generalize|feat\(opencode-question\): allow upstream task)"
   # Identify the two SHAs, newest first.
   git revert <sha-of-Task-2.1>
   git revert <sha-of-Task-1.1>
   ```

   Reverting Task 2.1 restores the prior `withQuestion = questionPermissionFor(...)`
   import + assignment. Reverting Task 1.1 restores the narrow
   `questionPermissionFor` body that only fills `question`. Together
   they return the plugin to the `question`-only behavior shipped by
   commit `1b0d5f1`.

   If `git revert` reports a conflict because the broader test files
   (Tasks 1.2, 1.3, 3.1) reference the new symbol name, ALSO revert
   those test commits — or, if you want to keep the snapshot guards
   for read-only agents and the no-duplicate-tool guard (recommended),
   manually edit `config-merge.test.ts` to drop the four-built-in
   assertions and keep only the `question` ones. Document the manual
   edit in the revert commit message.

2. Rebuild and redeploy:

   ```
   bun run build
   bun run deploy:runtime
   ```

3. Coordinate a USER-approved restart so the running plugin picks up
   the reverted `dist/index.js`. The restart commands are the same
   as in the smoke checklist (Step 1). Executor MUST NOT run them.

After this, custom micode primary agents see `question` allowed
(from the prior fix) and `task` / `todowrite` / `todoread` follow
upstream defaults (which on this codebase are still effectively
"allow" because nothing in user `opencode.json` denies them).

## Option B — Revert to upstream defaults entirely

Use when: rolling back issue #71 in its entirety, including the prior
`question`-only fix and the notify-only bridge.

Steps: run THIS plan's Option A above, then run the rollback runbooks
for `2026-05-14-question-tool-visibility-fix-rollback.md` and
`2026-05-14-question-notify-only-bridge.md`'s rollback section (or
revert the entire issue/71-restore-opencode-built-in-question-notifications
branch via `git revert` on each commit). They are commutative.

## What rollback does NOT remove

- The `tests/plugins/opencode-question/` test suite. Leave the tests
  in place. They go red on Options A or B (which is the correct
  signal that the production state has diverged from the locked-in
  policy). Re-applying the fix later turns them green again.
- The notify-only bridge plugin (`/root/.config/opencode/plugins/askquestion_bridge.js`)
  and its config entry. That is governed by a separate rollback.
- The systemd drop-in (`/etc/systemd/system/opencode-web.service.d/question-tool.conf`).
  That belongs to the `question`-only fix's rollback runbook.
- Project memory entries. They are append-only history; do NOT
  `project_memory_forget` after a rollback.

## Forbidden during rollback

- `git push --force` to the lifecycle branch.
- `git reset --hard` against the worktree.
- `--no-verify` on the revert commits.
- Auto-restarting OpenCode without user approval. The restart is a
  USER ACTION; the executor states the proposed command and stops.
- Deleting the snapshot guard test from Task 1.3. It encodes the
  read-only-agent rule from project memory (`issue-53`, `issue-57`)
  and remains valid regardless of which permission-map widening
  shipped most recently.
```

**Verify:** none (documentation).
**Commit:** `docs(opencode-question): add rollback runbook for built-in tool visibility`
