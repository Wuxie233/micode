# CodeGraph-first Subagents — Controlled Probe Handbook

**Purpose:** Verify that after issue #122 lands, `codebase-locator`, `codebase-analyzer`, and `pattern-finder` actively prefer precise CodeGraph tools when CodeGraph is configured and the project's index is initialized — and that they silently fall back to Glob / Grep / Read when CodeGraph is not configured, without surfacing "CodeGraph unavailable" to the user.

**Scope:** Manual / observational probe. Does NOT modify CodeGraph MCP configuration, does NOT restart OpenCode, does NOT run `codegraph init` / `index` / `sync` / `uninit`, does NOT modify `.codegraph/`.

## Pre-flight check

1. Confirm the lifecycle worktree is checked out: `git -C /root/CODE/issue-122-make-code-exploration-subagents-codegraph-first- status`.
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
