---
date: 2026-05-23
topic: "Global Git tracking policy for generated local artifacts"
issue: 119
scope: docs
contract: none
---

# Global Git tracking policy for generated local artifacts — Implementation Plan

**Goal:** Add an authoritative global Git tracking policy to `~/.config/opencode/AGENTS.md` stating that generated local indexes / caches / artifacts (e.g. `.codegraph/`) should not be tracked by default, AND add `.codegraph/` to the micode repo `.gitignore` so the current workspace is no longer polluted.

**Architecture:** Two independent text edits — one to the global agent policy file (authoritative rule), one to the project `.gitignore` (immediate effect). No code, no runtime change, no lifecycle/runtime/recovery touched.

**Design:** No design doc — this is a docs + gitignore micro-change driven directly by the issue.

**Contract:** none (single-domain `general`, no frontend/backend split).

**Plan complexity:** low — docs + single gitignore line; reviewer mandatory only because we mutate the global AGENTS policy surface and Git tracking policy is workflow-adjacent.

---

## 行为承诺映射

本任务无 design.md `## Behavior` / Commitments 段，跳过映射。

任务来源的隐式承诺直接来自用户原话：

- 全局策略文件出现一条明确规则："generated local indexes/caches/artifacts (例如 `.codegraph/`) 默认不进 git" → 由 Batch 1 Task 1.1 实现；由 Batch 3 Task 3.1 人工 grep 验证。
- 当前 micode workspace 的 `git status` 不再列出 `.codegraph/` → 由 Batch 1 Task 1.2 实现；由 Batch 3 Task 3.1 `git status` 验证。
- 不删除 `.codegraph/`、不运行 codegraph uninit/index、不重启 OpenCode → 全程不出现这三类操作；reviewer 在 Batch 2 显式核对。
- Backup global AGENTS before mutation → 由 Batch 1 Task 1.1 在 Edit 前一步完成。

---

## Goal Contract 映射

本任务无 design.md `## Goal Contract` 段，跳过 Goal Contract 映射。

---

## Review Policy

- **Reviewer mandatory:**
  - Task 1.1（全局 `AGENTS.md` 修改）— mandatory：触碰全局 agent 策略文件（workflow contract surface），任何措辞偏差都会影响所有后续 agent 行为。
  - Task 1.2（项目 `.gitignore` 修改）— mandatory：影响仓库 Git 跟踪策略，与 secret hygiene / repo ownership 边界相邻。
  - Task 3.1（验收脚本）— mandatory：是判定本任务"完成"的唯一证据来源，必须由 reviewer 确认结果。
- **Reviewer-skip eligible:** 无。
- **Risk observations:**
  - 全局 `AGENTS.md` 是所有 OpenCode 会话的策略源；措辞过严会误伤合法的 generated-but-should-be-tracked 场景（如 `dist/` 在某些库项目里需要跟踪）。策略文本必须用"默认不跟踪 + 项目可显式 override"的措辞，而不是"禁止跟踪"。
  - `.gitignore` 改动若误把 `codegraph/` 写成 `/codegraph/` 或 `**/.codegraph/` 可能漏匹配子目录或误匹配，必须按 git pathspec 语义验证。

---

## Dependency Graph

```
Batch 1 (parallel): 1.1, 1.2  [两处文档/配置编辑，互相独立]
Batch 2 (sequential):         [reviewer 检查 Batch 1 结果，单 task]
Batch 3 (verification): 3.1   [人工/脚本验收，依赖 Batch 1 落地]
```

---

## Batch 1: Edits (parallel — 2 implementers)

All tasks in this batch have NO dependencies and run simultaneously.
Tasks: 1.1, 1.2

### Task 1.1: Add Global Git Tracking Policy section to global AGENTS.md
**File:** `/root/.config/opencode/AGENTS.md`
**Test:** none (prompt-only / policy document; verified by Task 3.1 grep)
**Depends:** none
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — touches the global agent policy file; wording propagates to every OpenCode session.
**Coupling surface:** `/root/.config/opencode/AGENTS.md` (global agent policy document; consumed by every OpenCode agent at session start). No code-level coupling.
**Reused wheels:** existing AGENTS.md section style (### sub-heading + bullet list, e.g. `### Secret Handling Boundary`, `### GitHub / Download / Proxy Routing Preference`). Mirror that exact shape so the new section reads as a peer rule.
**New wheel justification:** no new wheel — this is a new content section that reuses the established H3 + bullet-list convention already used by every other policy block in this file.

**Step 1 — Back up the file before any mutation:**

```sh
cp /root/.config/opencode/AGENTS.md "/root/.config/opencode/AGENTS.md.bak.$(date +%Y%m%d-%H%M%S)-issue-119"
```

Verify the backup exists and is non-empty before proceeding:

```sh
ls -la /root/.config/opencode/AGENTS.md.bak.*-issue-119 | tail -1
```

**Step 2 — Insert a new section titled `### Local Generated Artifacts (Git tracking)` immediately AFTER the existing `### Secret Handling Boundary` section and BEFORE `### Tool / MCP Independence`.**

Use Edit tool with this exact placement anchor. The newString prepends the new block and re-emits the next section header so we do not need to know its full body.

oldString:
```
### Tool / MCP Independence
```

newString:
```
### Local Generated Artifacts (Git tracking)

- Generated local indexes, caches, and per-tool artifacts are NOT tracked in git by default. This includes (non-exhaustive): `.codegraph/`, other tool-side index/cache directories, ephemeral build/runtime caches, and local-only state dirs.
- Default rule: when an agent creates or encounters such an artifact, add it to the affected project's `.gitignore` (or rely on an existing pattern) instead of staging or committing it. Do not commit, do not push, do not include it in PRs.
- Project override: a project MAY explicitly choose to track a specific artifact (e.g. a generated lockfile a project intentionally commits). Such an override lives in the project's own `AGENTS.md` or repo policy, not at the global layer.
- Do not delete the local artifact just because it is not tracked. The artifact often has legitimate local-only value (search index, cache, scratch state); ignoring it in git is sufficient.
- Tool boundary: this rule is about Git tracking only. It does not require disabling, uninstalling, or de-indexing the tool that produced the artifact (e.g. do NOT run `codegraph uninit` / re-index / restart OpenCode just to satisfy this rule).
- Secret hygiene still applies on top of this rule: if a generated artifact contains credentials, tokens, private URLs, or other secrets, the existing Secret Handling Boundary takes precedence — do not let it leak via logs, summaries, or remote writes even though it is not git-tracked.

### Tool / MCP Independence
```

**Verify (manual / by Task 3.1):**

```sh
grep -n "Local Generated Artifacts (Git tracking)" /root/.config/opencode/AGENTS.md
grep -n "\\.codegraph/" /root/.config/opencode/AGENTS.md
```

Both should return exactly one match.

**Commit:** included in the combined Batch 1 commit (see Batch 2 reviewer note). Suggested message: `docs(agents): add Local Generated Artifacts git-tracking policy and ignore .codegraph/`.

---

### Task 1.2: Add `.codegraph/` to micode repo .gitignore
**File:** `/root/CODE/issue-119-add-global-git-tracking-policy-for-generated-loc/.gitignore`
**Test:** none (config file; verified by Task 3.1 `git status` + `git check-ignore`)
**Depends:** none
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — Git tracking policy affects what leaks into commits/pushes.
**Coupling surface:** `.gitignore` at repo root (consumed by every git command in every worktree of this repo). No code-level coupling.
**Reused wheels:** existing `.gitignore` section convention (comment header + pattern list, e.g. lines 28-34 `# IDE` / `# Worktrees`). Mirror that exact shape.
**New wheel justification:** no new wheel — reuses the existing comment-header + pattern grouping pattern already present in this `.gitignore`.

**Edit:** append a new section at the end of the file.

oldString (last line of current file):
```
.playwright-mcp/
```

newString:
```
.playwright-mcp/

# Local generated tool indexes / caches (see global AGENTS.md ->
# "Local Generated Artifacts (Git tracking)")
.codegraph/
```

**Verify (manual / by Task 3.1):**

```sh
cd /root/CODE/issue-119-add-global-git-tracking-policy-for-generated-loc
git check-ignore -v .codegraph/ 2>/dev/null || echo "NOT IGNORED"
git status --short | grep -E '(^|\s)\.codegraph/' && echo "STILL TRACKED" || echo "OK: not in git status"
```

Expected: `git check-ignore` prints the `.gitignore` line matching `.codegraph/`; `git status` does not list `.codegraph/`.

**Commit:** part of the combined Batch 1 commit. Suggested message above.

---

## Batch 2: Reviewer (mandatory)

Depends on Batch 1 completing.

### Task 2.1: Reviewer cycle on Batch 1 edits
**File:** N/A (review-only)
**Test:** none (review activity, not a code task)
**Depends:** 1.1, 1.2
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — this IS the reviewer step.
**Coupling surface:** reviewer reads `/root/.config/opencode/AGENTS.md` diff + repo `.gitignore` diff against the constraints in this plan.
**Reused wheels:** existing reviewer agent prompt + `<coupling-reuse-review>` and review checklist (`tests/agents/reviewer-*`).
**New wheel justification:** no new wheel.

Reviewer checklist (must verify all):

1. Global `AGENTS.md` backup file `AGENTS.md.bak.*-issue-119` exists and is byte-identical to pre-edit content (cross-check: `diff` against current file should show ONLY the inserted section).
2. The inserted section is titled exactly `### Local Generated Artifacts (Git tracking)` and placed between `### Secret Handling Boundary` and `### Tool / MCP Independence`.
3. The section mentions `.codegraph/` explicitly as an example, NOT as the only target (rule must be general).
4. The section uses "default not tracked + project override" wording, NOT a hard ban — this matches the project-local AGENTS.md override precedence already documented at the top of the file.
5. The section explicitly says: do not delete the artifact, do not run codegraph uninit / re-index / restart OpenCode just to satisfy the rule.
6. `.gitignore` adds `.codegraph/` under a clearly labelled comment that cross-references the global policy section.
7. `git status` in the worktree does not list `.codegraph/` after the edits.
8. `.codegraph/` directory still exists on disk (was NOT deleted).
9. No other file was modified.

If any item fails → CHANGES REQUESTED with the specific item flagged. Otherwise APPROVED.

**Verify:** reviewer runs the commands listed in Tasks 1.1, 1.2, and 3.1 and reports each result.

**Commit:** none (review step).

---

## Batch 3: Acceptance verification

Depends on Batch 2 reviewer APPROVED.

### Task 3.1: Acceptance verification
**File:** N/A (verification commands only)
**Test:** none (verification IS the test)
**Depends:** 2.1
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — this is the user-visible acceptance gate.
**Coupling surface:** runs read-only commands against `/root/.config/opencode/AGENTS.md`, the worktree `.gitignore`, the worktree `.codegraph/` directory, and `git status` output.
**Reused wheels:** plain `grep` / `git status` / `git check-ignore` / `ls` — standard verification primitives.
**New wheel justification:** no new wheel.

Run these commands in the worktree and confirm all expected outputs:

```sh
# 1. Global policy section landed
grep -c "^### Local Generated Artifacts (Git tracking)$" /root/.config/opencode/AGENTS.md
# Expected: 1

# 2. .codegraph/ mentioned as example in the global rule
grep -n "\\.codegraph/" /root/.config/opencode/AGENTS.md
# Expected: at least one match inside the new section

# 3. Backup of global AGENTS.md exists
ls -1 /root/.config/opencode/AGENTS.md.bak.*-issue-119 | wc -l
# Expected: >= 1

# 4. .gitignore now contains .codegraph/
cd /root/CODE/issue-119-add-global-git-tracking-policy-for-generated-loc
grep -n "^\\.codegraph/$" .gitignore
# Expected: 1 match

# 5. .codegraph/ is git-ignored
git check-ignore -v .codegraph/
# Expected: prints the matching .gitignore rule (exit 0)

# 6. git status does NOT show .codegraph/
git status --short | grep -E '\\.codegraph/' && echo "FAIL: still showing" || echo "PASS: not in status"
# Expected: PASS

# 7. .codegraph/ directory still exists on disk
test -d .codegraph && echo "PASS: still on disk" || echo "FAIL: directory missing"
# Expected: PASS
```

All seven checks must pass for the task to be considered complete.

**Verify:** the seven commands above.

**Commit:** none (verification step).

---

## Notes for the executor

- Run Batch 1 Task 1.1 and Task 1.2 in parallel — they touch different files.
- The `cp` backup in Task 1.1 MUST run before the Edit on `/root/.config/opencode/AGENTS.md`. Do not parallelize the backup with the Edit.
- Do NOT run `codegraph uninit`, `codegraph index`, or any OpenCode service restart at any point.
- Do NOT delete `.codegraph/`.
- If `git status` somehow still shows `.codegraph/` after Batch 1, suspect that `.codegraph/` was already staged before this lifecycle started — run `git rm -r --cached .codegraph/` and re-check. (Should not happen given current `git status --short` is empty, but reviewer should still confirm.)
