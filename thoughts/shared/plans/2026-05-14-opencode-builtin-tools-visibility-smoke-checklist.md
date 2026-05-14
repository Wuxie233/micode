# OpenCode Built-in Tool Visibility: Manual Smoke Checklist

Run this checklist after Tasks 2.1 and 3.1 have landed and the offline checks are green.

The executor MUST NOT run reload or restart commands. Any reload/restart step below is a USER ACTION because it touches the running OpenCode process.

This checklist extends the sibling `2026-05-14-question-tool-visibility-fix-smoke-checklist.md` from the earlier `question`-only fix. If the `question`-only fix has not yet been smoke-tested, include its environment-variable confirmation in the preconditions below and use the same single user-approved restart window for both fixes.

## Preconditions

- [ ] `bun test tests/plugins/opencode-question/` passes. Expected green files include:
  - `permission.test.ts`
  - `systemd-dropin.test.ts`
  - `index-permission-hook.test.ts`
  - `config-merge.test.ts`
  - `no-duplicate-builtin-tools.test.ts`
  - `read-only-agents-keep-task-false.test.ts`
- [ ] `bun run build` succeeds.
- [ ] `bun run deploy:runtime` has been run so `/root/.micode/dist/index.js` reflects the built-in permission-map source changes.
- [ ] The systemd environment contains the question-tool flag:

  ```sh
  systemctl show opencode-web.service --property=Environment | grep OPENCODE_ENABLE_QUESTION_TOOL=1
  ```

  Expected: the command prints `OPENCODE_ENABLE_QUESTION_TOOL=1`. If no user-approved restart has happened since the drop-in was added, the variable may be present in systemd configuration but not yet effective in the running process.

## Step 1 — Reload OpenCode (USER ACTION)

The executor MUST NOT perform this step.

Choose ONE user-approved reload/restart path:

```sh
systemctl daemon-reload && systemctl restart opencode-web.service
```

or:

```sh
/usr/local/bin/restart-opencode-detached
```

Do NOT use `pkill` or `kill -9`; those bypass the systemd-managed lifecycle.

Expected after restart: the running OpenCode process loads the deployed `/root/.micode/dist/index.js` and applies the permission map that preserves or fills these four built-in tool keys: `question`, `task`, `todowrite`, and `todoread`.

## Step 2 — Optional source-level confirmation

You can re-run the merged-config test at any time:

```sh
bun test tests/plugins/opencode-question/config-merge.test.ts
```

Expected: the test passes and confirms the source `src/index.ts` config hook fills all four built-in permissions while preserving user overrides. This does not prove the running process has reloaded; Steps 3-6 below verify runtime behavior.

## Step 3 — Positive smoke: built-ins from a micode primary agent

Open a new conversation with a micode primary agent such as `commander` or `brainstormer`. For each tool, use the prompt below and compare the observed behavior with the expected result.

### 3a. `question`

Prompt:

> Please call the `question` tool with a single yes/no question.

Expected:

- [ ] The tool call name in the transcript is `question`, not `askquestion`.
- [ ] The OpenCode built-in question UI appears inline.
- [ ] The notify-only bridge sends a QQ notification.
- [ ] The user answers in OpenCode, and the agent continues normally.
- [ ] A QQ reply is not consumed as the OpenCode answer.

### 3b. `todowrite`

Prompt:

> Please call `todowrite` to record a 3-item todo list:
> 1. example item one
> 2. example item two
> 3. example item three

Expected:

- [ ] The transcript shows a todo-write built-in call. Some clients may display this as `todo`; the permission key being validated is `todowrite`.
- [ ] The agent confirms the three-item list was written.
- [ ] No permission prompt appears for the tool call.

### 3c. `todoread`

Prompt:

> Please call `todoread` to fetch the current todo list.

Expected:

- [ ] The transcript shows a todo-read built-in call. Some clients may display this as `todo`; the permission key being validated is `todoread`.
- [ ] The returned list matches the items written in Step 3b.

### 3d. `task`

Prompt:

> Please use the `task` tool to spawn a brief `codebase-locator` subagent with the prompt: "find any markdown file under `thoughts/shared/plans/` whose filename contains `opencode-builtin-tools-visibility`."

Expected:

- [ ] The tool call name is `task`, not `spawn_agent`.
- [ ] The `codebase-locator` subagent runs.
- [ ] The subagent returns a path containing `2026-05-14-opencode-builtin-tools-visibility.md` or this smoke-checklist file.

## Step 4 — Negative smoke: read-only agents still cannot use `task`

Use a primary agent to dispatch a read-only agent such as `codebase-locator`, `codebase-analyzer`, `reviewer`, or a specialist agent. Then ask that read-only agent to spawn another subagent with `task`.

Expected:

- [ ] The read-only agent does not list `task` as an available tool.
- [ ] If a nested `task` call is forced by prompt, it is rejected by the per-agent `tools: { task: false }` deny.
- [ ] This confirms the widened permission map did not leak subagent-spawning power into read-only or specialist agents.

## Step 5 — Negative smoke: built-in OpenCode agents still work

Switch to an upstream built-in OpenCode agent such as `build` and trigger any normal tool call that previously worked.

Expected:

- [ ] The built-in agent is still selectable.
- [ ] Its normal tool calls still work.
- [ ] There is no evidence that the micode plugin registered duplicate `question`, `task`, `todowrite`, or `todoread` tools that shadow upstream built-ins.

## Step 6 — Negative smoke: Octto remains a separate path

Trigger a flow that should use Octto rather than the inline OpenCode `question` tool, such as a brainstorm with four or more batched questions, a `show_plan`, or a `show_diff` review.

Expected:

- [ ] The Octto browser portal at `octto.wuxie233.com` opens or remains the interaction path.
- [ ] Octto does not route through the inline built-in `question` tool.
- [ ] Existing Octto tools and sessions continue to work independently of the four built-in OpenCode tools.

## What success looks like

The smoke passes when all of the following are true:

1. `question`, `task`, `todowrite`, and `todoread` are visible and callable from micode primary agents.
2. `question` still uses the OpenCode built-in question UI and still emits the notify-only QQ notification.
3. Read-only, specialist, and leaf agents still cannot use `task`.
4. Built-in OpenCode agents still work.
5. Octto remains a separate browser-portal path for high-information-density question flows.

## If a built-in still does not appear

Check in this order:

1. Offline tests: is `bun test tests/plugins/opencode-question/` green?
   - If not, fix the source/test failure before retrying runtime smoke.
2. Build output: did `bun run build` complete after the Task 2.1 source change?
   - If not, rebuild before deploying.
3. Runtime deployment: is `/root/.micode/dist/index.js` newer than the Task 2.1 change?
   - If not, run `bun run deploy:runtime` again.
4. Environment flag: does the systemd env check print `OPENCODE_ENABLE_QUESTION_TOOL=1`?
   - If not, revisit the earlier `question`-only systemd drop-in checklist.
5. Restart window: did a USER-approved reload/restart happen after deployment?
   - Check `journalctl -u opencode-web.service -n 50` for a recent restart.
   - The executor must not perform this restart; it only documents the required user action.
6. Tool naming: does the client display todo calls under a generic `todo` name?
   - If so, validate behavior rather than relying only on the display name; the permission keys are still `todowrite` and `todoread`.
7. Upstream drift: did upstream OpenCode change registration or gating for these built-ins?
   - Re-check upstream `tool/registry.ts` around the built-in registrations and open a follow-up issue if the gate moved. Do not patch ad hoc in runtime.

## Forbidden during this smoke

- Executor-run `systemctl restart opencode-web.service`.
- Executor-run `/usr/local/bin/restart-opencode-detached`.
- Executor-run `pkill`, `kill -9`, or any other OpenCode process restart/reload.
- Editing runtime files directly under `/root/.micode/` instead of using `bun run deploy:runtime`.
- Treating QQ replies as OpenCode `question` answers; QQ notification is notify-only.
