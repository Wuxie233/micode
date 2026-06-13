---
date: 2026-05-14
topic: "Native question tool visibility fix"
issue: 71
scope: opencode
contract: none
---

# Native OpenCode `question` Tool Visibility Fix — Implementation Plan

**Goal:** Make the upstream OpenCode built-in `question` tool actually appear in micode primary/sub agents (commander / brainstormer / planner / executor / implementer-* / reviewer / etc.), so the user receives a real interactive prompt inside OpenCode (and the existing notify-only askquestion bridge raises a QQ ping). Two upstream gates must both flip; this plan flips them with minimal blast radius and full rollback.

**Architecture:** Two independent fixes, neither of which introduces a custom `question` wrapper tool, neither of which restarts OpenCode automatically.

1. **Upstream tool-registration gate** — `opencode/packages/opencode/src/tool/registry.ts:194` only registers `question` when `OPENCODE_CLIENT ∈ {app, cli, desktop}` OR `OPENCODE_ENABLE_QUESTION_TOOL` is truthy. The current `opencode-web.service` systemd unit does NOT set `OPENCODE_CLIENT`; `Flag.OPENCODE_CLIENT` therefore defaults to `"cli"` (`opencode/packages/core/src/flag/flag.ts:117-118`), which technically passes — but this is fragile (any future upstream change to the default, or any future `web.ts` setting `OPENCODE_CLIENT="web"`, silently turns it off). We add an explicit, self-documenting `OPENCODE_ENABLE_QUESTION_TOOL=1` to a systemd drop-in. This is a one-line `Environment=` addition; the unit itself is not edited.

2. **Per-agent permission gate** — `opencode/packages/opencode/src/agent/agent.ts:90-107` defines the upstream default permission map with `question: "deny"`. Built-in agents `build` and `plan` override this to `"allow"` (lines 119, 134); custom agents (all of micode's) inherit the deny. The micode plugin's existing `config` hook in `src/index.ts:1001-1009` already mutates `config.permission` to allow `edit / bash / webfetch / external_directory` — we extend the same hook to also set `question: "allow"`. This propagates into `Permission.merge(defaults, …, user)` so every micode-defined agent gets `question` allowed without per-agent boilerplate.

Critically: we do NOT register a custom `question` wrapper tool. The user explicitly chose to enable upstream's built-in. The notify-only askquestion bridge (separate plan `2026-05-14-question-notify-only-bridge.md`) stays untouched and continues to do its one job — emitting a sanitized QQ ping when a `question.asked` event fires. No remote_ask. No QQ-as-answer. No automatic OpenCode restart.

**Design:** This plan is a follow-up to `thoughts/shared/designs/2026-05-14-question-notify-only-bridge-design.md` and inherits its constraints (no remote answer injection, no QQ reply consumption, no auto-restart). The notify-only bridge plan covers the side-channel; this plan covers the upstream tool itself becoming visible.

**Contract:** none (single-domain "general" plan; one config-file edit + one micode-plugin source edit + tests).

**Note on lifecycle:** GitHub issue #71 is the parent lifecycle (state `merging`). The notify-only bridge plan landed two commits (`06b0de0`, `f25efac`) and is on `issue/71-restore-opencode-built-in-question-notifications`. This plan adds two new commits to the same branch BEFORE the lifecycle finishes, so issue #71's "Restore OpenCode built-in question notifications" scope ships completely (notification + actual visibility) in one merge. Executor must commit each task with `lifecycle_commit(issue_number=71, scope="opencode", summary=…)` so the artifacts table in the issue body picks up the new commits.

**Note on file locations:** the systemd drop-in lives OUTSIDE this git worktree (`/etc/systemd/system/opencode-web.service.d/`) — same situation as the bridge plugin in the sibling plan. The micode plugin source edit lives INSIDE the repo at `src/index.ts`. Tests for both live inside the repo under `tests/plugins/opencode-question/` (new directory) so the policy is locked in source control even though one of the two artifacts is operator-local.

**Note on no auto-restart:** activation of BOTH fixes requires a user-approved OpenCode reload/restart. The systemd drop-in only takes effect on next service start (after `systemctl daemon-reload` + restart, both USER actions). The micode `config` hook only re-runs when OpenCode reloads its plugin set. Until the user reloads, behavior is unchanged: `question` stays gated and inert. The runtime smoke checklist (Task 4.1) is the user-driven validation step.

---

## Dependency Graph

```
Batch 1 (parallel): 1.1, 1.2, 1.3 [foundation — pure helper + two policy guards — no deps]
Batch 2 (parallel): 2.1, 2.2 [systemd drop-in + micode config edit — depends on Batch 1 guards]
Batch 3 (sequential single): 3.1 [runtime contract test for the merged plugin config — depends on 2.2]
Batch 4 (parallel): 4.1, 4.2 [smoke checklist + rollback runbook — depends on Batches 2, 3]
```

---

## Batch 1: Foundation (parallel — 3 implementers)

All tasks in this batch have NO dependencies and run simultaneously.
Tasks: 1.1, 1.2, 1.3

### Task 1.1: Pure permission-merger helper (`questionPermissionFor`)
**File:** `src/lifecycle/../../tools/opencode-question/permission.ts` → **resolved as** `src/tools/opencode-question/permission.ts`
**Test:** `tests/plugins/opencode-question/permission.test.ts`
**Depends:** none
**Domain:** general
**Atlas-impact:** none

Senior decision: rather than inline a one-liner into `src/index.ts`'s `config` hook, expose a tiny pure helper so the test surface is sharp. The helper takes the OpenCode-supplied `config.permission` (which may be `undefined`, may already contain user overrides, may be a flat string-keyed map or a nested pattern map per upstream `ConfigPermission.Info` schema) and returns a new permission map with `question: "allow"` added — preserving any existing user override (user's override wins; we only fill the gap left by upstream's `question: "deny"` default).

Why a helper (not direct assignment):
- Upstream `ConfigPermission.Info` allows `question: "allow" | "ask" | "deny" | {pattern: action}`. We must not flatten a user's pattern-map down to a string.
- If the user has already set `question` in their own `opencode.json` `"permission"` block, we must NOT clobber it (their explicit choice wins, including a deliberate `"deny"`).
- Pure function → trivial to test in isolation; no need to spin up the OpenCode runtime.

Behavior:
- If `permission?.question` is `undefined` → return `{...permission, question: "allow"}`.
- If `permission.question` is already set (any value — string or pattern map) → return `permission` unchanged.
- If `permission` itself is `undefined` → return `{question: "allow"}`.

```typescript
// tests/plugins/opencode-question/permission.test.ts
import { describe, expect, it } from "bun:test";
import { questionPermissionFor } from "../../../src/tools/opencode-question/permission";

describe("questionPermissionFor", () => {
  it("fills question:allow when permission is undefined", () => {
    expect(questionPermissionFor(undefined)).toEqual({ question: "allow" });
  });

  it("fills question:allow when permission is set but lacks question key", () => {
    const input = { edit: "allow" as const, bash: "allow" as const };
    expect(questionPermissionFor(input)).toEqual({
      edit: "allow",
      bash: "allow",
      question: "allow",
    });
  });

  it("preserves a user-supplied question:allow string override", () => {
    const input = { question: "allow" as const, edit: "allow" as const };
    const out = questionPermissionFor(input);
    expect(out.question).toBe("allow");
  });

  it("preserves a user-supplied question:deny string override (user wins)", () => {
    const input = { question: "deny" as const };
    expect(questionPermissionFor(input)).toEqual({ question: "deny" });
  });

  it("preserves a user-supplied question pattern-map override", () => {
    const input = { question: { "secret-*": "deny", "*": "allow" } } as const;
    const out = questionPermissionFor(input);
    expect(out.question).toEqual({ "secret-*": "deny", "*": "allow" });
  });

  it("does not mutate the input object", () => {
    const input = { edit: "allow" as const };
    const out = questionPermissionFor(input);
    expect(out).not.toBe(input);
    expect((input as Record<string, unknown>).question).toBeUndefined();
  });

  it("does not interfere with other permission keys when filling question", () => {
    const input = {
      edit: "allow" as const,
      bash: "allow" as const,
      webfetch: "allow" as const,
      external_directory: "allow" as const,
    };
    const out = questionPermissionFor(input);
    expect(out.edit).toBe("allow");
    expect(out.bash).toBe("allow");
    expect(out.webfetch).toBe("allow");
    expect(out.external_directory).toBe("allow");
    expect(out.question).toBe("allow");
  });
});
```

```typescript
// src/tools/opencode-question/permission.ts
// Pure helper. Given an OpenCode plugin's incoming config.permission map,
// returns a new map with `question: "allow"` filled in IFF the caller has
// not already specified `question`. The user's explicit override (allow,
// ask, deny, or pattern map) always wins.
//
// Rationale: upstream OpenCode defines default agent permissions with
// `question: "deny"` (see agent/agent.ts). Built-in `build` and `plan`
// agents override to allow; custom (micode) agents inherit the deny and
// therefore cannot use the upstream `question` tool. Adding the fill at
// the plugin's `config` hook propagates `question: "allow"` into
// `Permission.merge(defaults, …, user)` for every micode agent without
// per-agent boilerplate.

type Action = "allow" | "ask" | "deny";
type PermissionValue = Action | Record<string, Action>;
export type PermissionMap = Readonly<Record<string, PermissionValue>>;

export function questionPermissionFor(
  permission: PermissionMap | undefined,
): PermissionMap {
  if (!permission) return { question: "allow" };
  if (permission.question !== undefined) return permission;
  return { ...permission, question: "allow" };
}
```

**Verify:** `bun test tests/plugins/opencode-question/permission.test.ts`
**Commit:** `feat(opencode-question): add questionPermissionFor pure helper`

---

### Task 1.2: Static guard test for systemd drop-in shape
**File:** `tests/plugins/opencode-question/systemd-dropin.test.ts`
**Test:** self
**Depends:** none
**Domain:** general
**Atlas-impact:** none

This is a TDD-red regression guard. It runs against the host-local path `/etc/systemd/system/opencode-web.service.d/question-tool.conf` (the new drop-in Task 2.1 will create). Until 2.1 lands, this test fails — that's the correct starting state. Once green, it locks the drop-in's shape against future edits that would silently disable the flag.

Guards enforced:
- File exists and is readable.
- Contains exactly one `[Service]` section header.
- Contains a line that sets `OPENCODE_ENABLE_QUESTION_TOOL=1` via `Environment=` (the canonical systemd form).
- Does NOT clobber other unrelated `Environment=` lines from sibling drop-ins (the test asserts no `HTTP_PROXY` / `ALL_PROXY` / `HOME=` / `OCTTO_*` lines appear, since those belong to other concerns and a sloppy edit could move them in here).
- Does NOT contain any restart hint, ExecStart override, or ExecStartPre side-effect.

Senior decision: parse with a tiny ini-style line scanner, not full systemd-unit parser. We only care about a handful of substrings; a real parser is overkill.

```typescript
// tests/plugins/opencode-question/systemd-dropin.test.ts
import { readFile } from "node:fs/promises";
import { describe, expect, it } from "bun:test";

const DROPIN_PATH = "/etc/systemd/system/opencode-web.service.d/question-tool.conf";

async function loadDropin(): Promise<string> {
  return await readFile(DROPIN_PATH, "utf-8");
}

describe("opencode-web.service.d/question-tool.conf shape", () => {
  it("exists and is non-empty", async () => {
    const content = await loadDropin();
    expect(content.length).toBeGreaterThan(0);
  });

  it("declares exactly one [Service] section", async () => {
    const content = await loadDropin();
    const matches = content.match(/^\[Service\]\s*$/gm);
    expect(matches?.length).toBe(1);
  });

  it("sets OPENCODE_ENABLE_QUESTION_TOOL=1 via Environment=", async () => {
    const content = await loadDropin();
    // Allow either `Environment=OPENCODE_ENABLE_QUESTION_TOOL=1` or
    // `Environment="OPENCODE_ENABLE_QUESTION_TOOL=1"` (systemd accepts both).
    expect(content).toMatch(/^Environment=["']?OPENCODE_ENABLE_QUESTION_TOOL=1["']?\s*$/m);
  });

  it("does NOT touch HTTP_PROXY / ALL_PROXY (those live in proxy.conf drop-ins)", async () => {
    const content = await loadDropin();
    expect(content).not.toMatch(/HTTP_PROXY/);
    expect(content).not.toMatch(/HTTPS_PROXY/);
    expect(content).not.toMatch(/ALL_PROXY/);
  });

  it("does NOT touch HOME / OCTTO_* (those live in the base unit)", async () => {
    const content = await loadDropin();
    expect(content).not.toMatch(/^Environment=["']?HOME=/m);
    expect(content).not.toMatch(/^Environment=["']?OCTTO_/m);
  });

  it("does NOT declare ExecStart / ExecStartPre / Restart overrides", async () => {
    const content = await loadDropin();
    expect(content).not.toMatch(/^ExecStart=/m);
    expect(content).not.toMatch(/^ExecStartPre=/m);
    expect(content).not.toMatch(/^ExecStartPost=/m);
    // Restart= is allowed in the base unit; the drop-in must not override it.
    expect(content).not.toMatch(/^Restart=/m);
  });

  it("does NOT contain a comment that hints at auto-restart", async () => {
    const content = await loadDropin();
    // Belt-and-suspenders: a future edit must not bake in restart guidance.
    expect(content).not.toMatch(/systemctl\s+restart/i);
    expect(content).not.toMatch(/restart-opencode-detached/i);
  });
});
```

**Verify:** `bun test tests/plugins/opencode-question/systemd-dropin.test.ts` (expected to FAIL until Task 2.1 lands).
**Commit:** `test(opencode-question): lock systemd drop-in shape`

---

### Task 1.3: Static guard test for micode plugin permission hook
**File:** `tests/plugins/opencode-question/index-permission-hook.test.ts`
**Test:** self
**Depends:** none
**Domain:** general
**Atlas-impact:** none

A second TDD-red guard. This reads `src/index.ts` as text and asserts the `config` hook calls `questionPermissionFor` (or sets `question: "allow"` on `config.permission`). It also asserts the helper module gets imported, so an accidental dead import-removal doesn't silently revert behavior.

Why a text-level guard alongside the runtime test in Batch 3:
- The Batch 3 runtime test exercises the merged config and confirms behavior; this 1.3 guard locks structural intent so a refactor that hides the assignment behind a renamed variable still trips a clear regression signal.
- Cost is essentially zero: one file read, four regex checks.

```typescript
// tests/plugins/opencode-question/index-permission-hook.test.ts
import { readFile } from "node:fs/promises";
import { describe, expect, it } from "bun:test";

const INDEX_PATH = "src/index.ts";

describe("src/index.ts: question permission hook wiring", () => {
  it("imports questionPermissionFor from the opencode-question helper", async () => {
    const content = await readFile(INDEX_PATH, "utf-8");
    expect(content).toMatch(/questionPermissionFor/);
    expect(content).toMatch(
      /from\s+["']\.\/tools\/opencode-question\/permission["']/,
    );
  });

  it("invokes questionPermissionFor against config.permission inside the config hook", async () => {
    const content = await readFile(INDEX_PATH, "utf-8");
    // Either explicit call or property assignment of question: "allow"
    // on config.permission must be present.
    const hasCall = /questionPermissionFor\(\s*config\.permission/.test(content);
    const hasInlineAllow = /config\.permission\s*=\s*\{[\s\S]*?question:\s*["']allow["']/m.test(content);
    expect(hasCall || hasInlineAllow).toBe(true);
  });

  it("still declares the pre-existing edit/bash/webfetch/external_directory allow rules", async () => {
    // Regression guard: the question fix must NOT delete other rules.
    const content = await readFile(INDEX_PATH, "utf-8");
    expect(content).toMatch(/edit:\s*["']allow["']/);
    expect(content).toMatch(/bash:\s*["']allow["']/);
    expect(content).toMatch(/webfetch:\s*["']allow["']/);
    expect(content).toMatch(/external_directory:\s*["']allow["']/);
  });

  it("does NOT introduce a custom 'question' tool registration (we use upstream's)", async () => {
    const content = await readFile(INDEX_PATH, "utf-8");
    // Custom question tool would look like a tool factory keyed "question".
    // We forbid that pattern to enforce: use upstream built-in only.
    expect(content).not.toMatch(/createQuestionTool\b/);
    expect(content).not.toMatch(/registerQuestionTool\b/);
    // The plugin tools object spreads octtoTools, lifecycleTools etc. but
    // must not introduce its own "question" key at that top level.
    expect(content).not.toMatch(/\bquestion:\s*tool\.define\b/);
  });
});
```

**Verify:** `bun test tests/plugins/opencode-question/index-permission-hook.test.ts` (expected to FAIL until Task 2.2 lands).
**Commit:** `test(opencode-question): lock micode permission hook wiring`

---

## Batch 2: Apply the Two Gate Fixes (parallel — 2 implementers)

Both tasks depend on Batch 1's guard tests existing (so the gates have a regression net). They are independent of each other: one edits a host-local systemd drop-in, the other edits a versioned micode source file.
Tasks: 2.1, 2.2

### Task 2.1: Add systemd drop-in to enable the question tool flag
**File:** `/etc/systemd/system/opencode-web.service.d/question-tool.conf`
**Test:** `tests/plugins/opencode-question/systemd-dropin.test.ts` (from Task 1.2, which goes green here)
**Depends:** 1.2
**Domain:** general
**Atlas-impact:** none

Senior decision: use a dedicated drop-in file (`question-tool.conf`), not an edit to the base unit. Three reasons:

1. The base unit `/etc/systemd/system/opencode-web.service` is the upstream-shaped service file; editing it makes future upgrades messy. systemd drop-ins (`.d/*.conf`) compose cleanly and are the documented way to add `Environment=` lines.
2. Existing drop-ins on this host (`proxy.conf.bak-*`, `proxy.conf.disabled-*`) demonstrate the established pattern. We follow it.
3. Rollback is one `rm` away (Task 4.2) — the base unit is never touched.

Exact file contents (verbatim, single newline at EOF):

```ini
[Service]
Environment=OPENCODE_ENABLE_QUESTION_TOOL=1
```

Why this is sufficient (and minimal):
- The flag is consumed by `opencode/packages/core/src/flag/flag.ts:59` (`truthy("OPENCODE_ENABLE_QUESTION_TOOL")`), which the tool registry reads at startup (`tool/registry.ts:194`). The current `OPENCODE_CLIENT` default of `"cli"` would technically already enable `question`, but relying on that is fragile against any future upstream change to the default or any `web.ts` setting it to `"web"` later. The explicit flag is belt-and-suspenders: even if upstream tightens the client allow-list, this flag keeps the tool on.
- We deliberately do NOT set `OPENCODE_CLIENT` in this drop-in. Upstream uses `OPENCODE_CLIENT` for telemetry (`session/llm.ts:378`, `installation/index.ts:58`, `observability.ts:48`) and for plan-mode gating (`tool/registry.ts:233` requires `OPENCODE_CLIENT === "cli"` for `tool.plan` to register). Forcing it to a specific value risks side effects. The flag-only path is surgical.
- No `[Install]` section, no `Restart=` override, no `ExecStartPre=` hook. The drop-in's entire job is to add ONE environment variable.

Operational steps the EXECUTOR runs (these are file writes and a systemd-config reload — NOT a restart of `opencode-web.service` itself; `daemon-reload` re-parses unit files but does not stop or start any service):

1. Create the parent dir if missing: `mkdir -p /etc/systemd/system/opencode-web.service.d/` (already exists on this host per Batch 1 observation).
2. Write the file contents above.
3. Run `systemctl daemon-reload`. This is ALLOWED — it only re-parses unit files, does not touch the running process. (`systemctl restart`, `stop`, `kill`, `start` are FORBIDDEN per the no-auto-restart rule.)
4. Confirm the env var is staged for next start: `systemctl show opencode-web.service --property=Environment | grep OPENCODE_ENABLE_QUESTION_TOOL` should print the var. The RUNNING process still does not have it — that gap is closed only by the user-driven restart in Task 4.1.

Explicit non-actions:
- MUST NOT run `systemctl restart opencode-web.service`.
- MUST NOT run `systemctl stop opencode-web.service`.
- MUST NOT run `/usr/local/bin/restart-opencode-detached`.
- MUST NOT `pkill opencode` or anything equivalent.
- MUST NOT edit `/etc/systemd/system/opencode-web.service` directly.

**Verify:**
- `bun test tests/plugins/opencode-question/systemd-dropin.test.ts`
- `systemctl show opencode-web.service --property=Environment | grep OPENCODE_ENABLE_QUESTION_TOOL=1`

**Commit:** `chore(opencode-web): enable OPENCODE_ENABLE_QUESTION_TOOL via drop-in`

---

### Task 2.2: Wire `questionPermissionFor` into micode's config hook
**File:** `src/index.ts`
**Test:** `tests/plugins/opencode-question/index-permission-hook.test.ts` (from Task 1.3, which goes green here) + `tests/plugins/opencode-question/permission.test.ts` (from Task 1.1, already green)
**Depends:** 1.1, 1.3
**Domain:** general
**Atlas-impact:** none

Senior decision: the surgical-est edit is to add ONE import line at the top of `src/index.ts` and apply `questionPermissionFor` in the existing `config` hook. We do NOT touch the per-agent permission merge in `mergeAgentConfigs`; setting `question: "allow"` on the global `config.permission` flows into `Permission.merge(defaults, custom, user)` for every agent that doesn't explicitly override it, which is the behavior we want.

Exact two-edit set on `src/index.ts`:

**Edit A — add import (place alongside the other `src/tools/...` imports near the top of the file):**

```typescript
import { questionPermissionFor } from "./tools/opencode-question/permission";
```

**Edit B — extend the existing `config` hook (lines ~1001-1009).**

Before:

```typescript
    config: async (config) => {
      // Allow all permissions globally - no prompts
      config.permission = {
        ...config.permission,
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
      // `question` is set via questionPermissionFor so that an explicit
      // user override in opencode.json still wins. See
      // thoughts/shared/plans/2026-05-14-question-tool-visibility-fix.md
      // and src/tools/opencode-question/permission.ts.
      const withQuestion = questionPermissionFor(config.permission);
      config.permission = {
        ...withQuestion,
        edit: "allow",
        bash: "allow",
        webfetch: "allow",
        external_directory: "allow",
      };
```

Why this ordering matters:
- `withQuestion` is spread FIRST so its `question` value is in the map.
- The four explicit overrides come AFTER, so any prior `edit/bash/webfetch/external_directory` value (including ones from `questionPermissionFor`'s preservation of user input) is overwritten by the existing allow defaults. This preserves the current behavior of those four fields.
- A user who set `question: "deny"` deliberately will have that respected by `questionPermissionFor` and not stomped by the four explicit overrides (since they're different keys).

What this does NOT do:
- Does NOT register a custom `question` tool. Upstream's built-in is what shows up.
- Does NOT modify `mergeAgentConfigs` or any agent definition file. The flow is: `Permission.fromConfig(cfg.permission)` reads our new `question: "allow"`, then `Permission.merge(defaults, …, user)` produces the per-agent ruleset with question allowed.
- Does NOT touch `octtoTools`, the askquestion bridge, lifecycle, atlas, or any other surface.

Build + deploy reminder (NOT executed by the executor; documented for the smoke-test step):
- `src/index.ts` change requires `bun run build` to regenerate `dist/index.js` before the change is loadable by the running plugin path (`/root/.micode/dist/index.js`).
- Then `bun run deploy:runtime` copies `dist/` and source helpers into `/root/.micode/`.
- Neither of those touches the OpenCode process itself. The actual reload-into-effect step is the USER restart in Task 4.1.

**Verify:**
- `bun test tests/plugins/opencode-question/permission.test.ts tests/plugins/opencode-question/index-permission-hook.test.ts`
- `bun run build` succeeds (no TS errors from the new import).
- `bun run deploy:runtime -- --dry-run` shows expected file diffs and no surprises.

**Commit:** `feat(opencode-question): allow upstream question tool for micode agents`

---

## Batch 3: Merged-config Runtime Test (sequential — 1 implementer)

Depends on Task 2.2 landing (micode source edit must be in place to test).
Tasks: 3.1

### Task 3.1: Runtime test — merged-config behavior after the plugin hook runs
**File:** `tests/plugins/opencode-question/config-merge.test.ts`
**Test:** self
**Depends:** 2.2
**Domain:** general
**Atlas-impact:** none

Senior decision: the static guard in Task 1.3 verifies SYNTAX is in place; this test verifies SEMANTICS. It imports the micode plugin's default export and runs the `config` hook against a fabricated bare `config` object, then asserts the resulting `config.permission.question === "allow"` AND the four existing allow rules are untouched. This is the test that goes red if a refactor accidentally moves `questionPermissionFor`'s assignment after the four-field spread (which would silently lose the question key in the user-undefined branch — no, actually it wouldn't, since the four fields don't include `question`; but a future careless edit COULD spread something else over it, and the test catches that class of regression).

The test also asserts user overrides survive end-to-end, not just at the helper layer.

```typescript
// tests/plugins/opencode-question/config-merge.test.ts
import { describe, expect, it } from "bun:test";
// Import the actual built plugin entry. We rely on src compiling cleanly;
// if dist/ is stale, the test fails fast with a clear import error.
import plugin from "../../../src/index";

interface FakeOpencodeConfig {
  permission?: Record<string, unknown>;
  agent?: Record<string, unknown>;
  mcp?: Record<string, unknown>;
  command?: Record<string, unknown>;
}

// The plugin default export is a factory returning hook handlers.
// We invoke it with the minimal context the config hook needs.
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

describe("micode plugin config hook: question permission wiring", () => {
  it("sets question: 'allow' when input config has no permission map", async () => {
    const cfg: FakeOpencodeConfig = {};
    const out = await runConfigHook(cfg);
    expect(out.permission?.question).toBe("allow");
  });

  it("sets question: 'allow' when input config.permission lacks question key", async () => {
    const cfg: FakeOpencodeConfig = { permission: { read: "allow" } };
    const out = await runConfigHook(cfg);
    expect(out.permission?.question).toBe("allow");
    expect(out.permission?.read).toBe("allow");
  });

  it("preserves a user-supplied question: 'deny' override", async () => {
    const cfg: FakeOpencodeConfig = { permission: { question: "deny" } };
    const out = await runConfigHook(cfg);
    expect(out.permission?.question).toBe("deny");
  });

  it("preserves a user-supplied question pattern-map override", async () => {
    const userOverride = { "internal-*": "deny", "*": "allow" };
    const cfg: FakeOpencodeConfig = { permission: { question: userOverride } };
    const out = await runConfigHook(cfg);
    expect(out.permission?.question).toEqual(userOverride);
  });

  it("keeps the four pre-existing allow rules intact", async () => {
    const cfg: FakeOpencodeConfig = {};
    const out = await runConfigHook(cfg);
    expect(out.permission?.edit).toBe("allow");
    expect(out.permission?.bash).toBe("allow");
    expect(out.permission?.webfetch).toBe("allow");
    expect(out.permission?.external_directory).toBe("allow");
  });

  it("does NOT add a 'question' key to config.tools (we use upstream's built-in)", async () => {
    // The plugin's returned hooks object also exposes a tools registration
    // path. We assert it does not include a tool named "question".
    const hooks = await (plugin as unknown as (ctx: unknown) => Promise<{
      tools?: Record<string, unknown>;
    }>)({
      project: { worktree: "/root/CODE/micode" },
      directory: "/root/CODE/micode",
      client: {},
      $: {},
    });
    if (hooks.tools) {
      expect(Object.keys(hooks.tools)).not.toContain("question");
    }
  });
});
```

Notes for the implementer:
- The fake context shape (`project`, `directory`, `client`, `$`) is the minimum the existing plugin factory expects. If the build complains about missing context fields, copy the additional fields from an existing test such as `tests/index-atlas-init-routing.test.ts` rather than inventing them.
- The test imports `src/index` (TypeScript source), so it does NOT require `dist/` to be rebuilt before running. Bun resolves the `.ts` directly. If `bun test` complains about a missing transitive dependency, that's a real test-environment problem, not a plan defect.

**Verify:** `bun test tests/plugins/opencode-question/config-merge.test.ts`
**Commit:** `test(opencode-question): runtime test for merged config.permission.question`

---

## Batch 4: Smoke + Rollback Documentation (parallel — 2 implementers)

Both tasks depend on Batch 2 + Batch 3 landing.
Tasks: 4.1, 4.2

### Task 4.1: Manual smoke checklist (user-driven)
**File:** `thoughts/shared/plans/2026-05-14-question-tool-visibility-fix-smoke-checklist.md`
**Test:** none (documentation; correctness validated by the user running the checklist)
**Depends:** 2.1, 2.2, 3.1
**Domain:** general
**Atlas-impact:** none

Senior decision: same shape as the sibling notify-only bridge smoke checklist. Captures the steps the USER runs because they (a) require an OpenCode reload/restart that the executor is forbidden from triggering, and (b) require a real built-in `question` to be raised inside a live OpenCode session to observe correct end-to-end behavior.

```markdown
# Native `question` Tool Visibility Fix: Manual Smoke Checklist

Run by the USER after Tasks 2.1, 2.2, 3.1 have landed and tests are green.
The executor MUST NOT perform Step 1 or Step 3 below — both touch the
running OpenCode process.

## Pre-conditions

- [ ] `bun test tests/plugins/opencode-question/` passes (all four files green).
- [ ] `bun run build` succeeds.
- [ ] `bun run deploy:runtime` has been run so `/root/.micode/dist/index.js`
      reflects the source change.
- [ ] `systemctl show opencode-web.service --property=Environment | grep OPENCODE_ENABLE_QUESTION_TOOL=1`
      prints the variable (the staged env var; not yet effective in the
      running process).
- [ ] The sibling notify-only bridge plan (`2026-05-14-question-notify-only-bridge.md`)
      has either landed or is being smoke-tested in the same restart window —
      the two are complementary and ideally validated together.

## Step 1 — Reload OpenCode (USER ACTION)

Pick whichever matches your operational preference. Choose ONE:

- `systemctl daemon-reload && systemctl restart opencode-web.service` —
  restarts only the web service, picks up the new `Environment=` and the
  freshly built plugin.
- `/usr/local/bin/restart-opencode-detached` — the host's existing
  detached restart helper.

Do NOT use `pkill` or `kill -9` — those skip the systemd-managed lifecycle.

## Step 2 — Confirm the env var is live in the running process

```
ps -ef | grep '[o]pencode web' | awk '{print $2}' | head -1 | \
  xargs -I{} cat /proc/{}/environ | tr '\0' '\n' | grep OPENCODE_ENABLE_QUESTION_TOOL
```

Expected output: `OPENCODE_ENABLE_QUESTION_TOOL=1`.

If the line is missing, the restart in Step 1 did not pick up the drop-in.
Re-run `systemctl daemon-reload` then restart again.

## Step 3 — Trigger a built-in question from a micode agent

Open a new conversation with any micode primary agent (commander or
brainstormer) and ask it a question that should plausibly need user
clarification. Or, more deterministically, type to the agent:

> Please call the `question` tool with a single yes/no question.

Expected:

- [ ] The agent's response shows a tool call with name `question` (NOT
      `askquestion`, NOT an octto session, NOT a chat-only ask).
- [ ] OpenCode's built-in question UI displays the prompt inside the
      conversation panel.
- [ ] You receive a QQ notification from the notify-only bridge with the
      format `[<project>] OpenCode 有一个 question 等待回答（1 题），请回到 OpenCode 处理。`
      (if the notify-only bridge plan has already landed).
- [ ] You answer the question inside OpenCode's UI; the agent receives the
      answer and continues normally.
- [ ] No QQ reply was treated as the answer.

## Step 4 — Negative test: built-in agents still work

Switch to OpenCode's built-in `build` agent (the upstream default). Trigger
any normal tool call (e.g., `read` on a small file).

Expected:

- [ ] No regression. `build` agent's tools work as before. (The fix added a
      key to `config.permission`; it must not have broken anything.)

## Step 5 — Negative test: octto remains a separate path

Trigger an octto-driven question flow (e.g., a brainstorm with 4+ batched
questions or a `show_plan`). The portal at `octto.wuxie233.com` should open
as before.

Expected:

- [ ] Octto still uses its browser portal, not the inline `question` tool.
- [ ] The agent did not "downgrade" the octto-eligible flow to inline
      `question` (it should still pick octto for bulky / multi-question
      decisions per AGENTS.md channel rules).

## What success looks like

After this checklist passes, the user has BOTH:

1. The upstream `question` tool actually appearing as a tool call in
   micode agent transcripts (the goal of this plan).
2. A QQ notification when it does (the goal of the sibling notify-only
   bridge plan).

If only (1) is true and (2) is missing, that's the bridge plan's smoke
checklist failing, not this one. They're independent fixes.

## If the question tool still does not appear

Cross-check in this order:

1. Is the env var really in `/proc/<pid>/environ`? (Step 2.) If no,
   the systemd drop-in did not load — re-check Task 2.1's file.
2. Is `config.permission.question` really `"allow"` after the plugin
   loads? `bun test tests/plugins/opencode-question/config-merge.test.ts`
   covers this offline. If the test passes but live behavior differs,
   `/root/.micode/dist/index.js` is stale — re-run `bun run deploy:runtime`
   and restart again.
3. Is the agent you're using configured to disallow `question` somewhere
   else (e.g., `~/.config/opencode/micode.json` per-agent override)?
   Grep for `question` in that file.
4. Is upstream OpenCode at a version that changed `tool/registry.ts:194`?
   Re-read that line; the gate logic may have moved. If so, file a
   follow-up issue rather than patching ad-hoc here.
```

**Verify:** none (documentation; correctness is the user running the checklist).
**Commit:** `docs(opencode-question): add manual smoke checklist for visibility fix`

---

### Task 4.2: Rollback runbook
**File:** `thoughts/shared/plans/2026-05-14-question-tool-visibility-fix-rollback.md`
**Test:** none
**Depends:** 2.1, 2.2
**Domain:** general
**Atlas-impact:** none

Senior decision: rollback is genuinely simple (two reversals, one optional rebuild) but it matters that it's documented in one place so a future operator does not improvise. Both reversals are independent — you can roll back ONE gate without the other.

```markdown
# Native `question` Tool Visibility Fix: Rollback Runbook

Use when the visibility fix needs to be reverted in production. Each section
is independent; you can roll back the systemd drop-in alone, the plugin
permission alone, or both.

## Pre-conditions to check first

- [ ] Is the failure actually caused by this fix? Cross-check against:
      - `journalctl -u opencode-web.service -n 200` for plugin load errors.
      - `tests/plugins/opencode-question/` test suite still green offline.
      - `/root/.micode/dist/index.js` modification time vs. expected.
- [ ] Capture a single line in the team channel describing the observed
      failure mode before rolling back. (We want a paper trail for any
      follow-up issue.)

## Option A — Roll back the systemd drop-in only

Use when: the runtime smoke test failed, but you want to keep the micode
plugin permission change in place (so when you re-enable the flag later,
the per-agent permission is already correct).

Steps:

```
rm /etc/systemd/system/opencode-web.service.d/question-tool.conf
systemctl daemon-reload
# Coordinate a USER-approved restart per the no-auto-restart rule:
#   systemctl restart opencode-web.service
```

After restart, `OPENCODE_ENABLE_QUESTION_TOOL` is unset, and the tool
falls back to the `OPENCODE_CLIENT`-based gate. On this host that still
evaluates to enabled (`OPENCODE_CLIENT` defaults to `"cli"`); to fully
disable the tool you would need to ALSO set `OPENCODE_CLIENT` to a value
outside `{app, cli, desktop}` — which is NOT recommended because it has
unrelated telemetry side effects.

## Option B — Roll back the micode plugin permission only

Use when: the systemd flag is fine, but the plugin-level allow rule caused
an unexpected interaction in a custom agent.

Steps:

1. Revert the commit produced by Task 2.2 in the lifecycle worktree:

   ```
   git revert <commit-sha-from-task-2.2>
   ```

   The revert touches `src/index.ts` only (removes the import and reverts
   the config hook to its pre-fix shape).

2. Rebuild and redeploy the plugin:

   ```
   bun run build
   bun run deploy:runtime
   ```

3. Coordinate a USER-approved restart so the running plugin picks up the
   reverted `dist/index.js`.

After this, custom micode agents see `question` denied per upstream
defaults again. The systemd flag still registers the tool — it just is
not permitted for non-built-in agents.

## Option C — Full rollback (both gates)

Use when: both the env var and the plugin permission must be removed (e.g.,
preparing to revert issue #71 in its entirety).

Run Option A and Option B in either order. They are commutative.

## What rollback does NOT remove

- The notify-only askquestion bridge (`/root/.config/opencode/plugins/askquestion_bridge.js`)
  and its config entry in `/root/.config/opencode/opencode.json` are a
  SEPARATE concern (sibling plan `2026-05-14-question-notify-only-bridge.md`).
  They have their own rollback path documented in their own smoke
  checklist. Do NOT remove them as part of rolling back THIS plan.
- The `tests/plugins/opencode-question/` test suite. Leave the tests in
  place even after a rollback — they will go red, which is the correct
  signal that the production state has diverged from the locked-in policy.
  Re-applying the fix later turns them green again.

## Forbidden during rollback

- `git push --force` to the lifecycle branch.
- `git reset --hard` against the worktree.
- `--no-verify` on the revert commit.
- Auto-restarting OpenCode without user approval. The restart in Options
  A and B is a USER ACTION; the executor states the proposed command and
  stops.
```

**Verify:** none (documentation).
**Commit:** `docs(opencode-question): add rollback runbook for visibility fix`
