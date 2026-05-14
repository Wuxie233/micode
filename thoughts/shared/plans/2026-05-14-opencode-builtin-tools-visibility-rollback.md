# OpenCode Built-in Tool Visibility: Rollback Runbook

Use this runbook when the four-built-in widening from
`2026-05-14-opencode-builtin-tools-visibility.md` must be reverted in
production.

This runbook is intentionally scoped to the widening from `question` to the
four upstream built-ins: `question`, `task`, `todowrite`, and `todoread`. It
does **not** roll back the earlier `question`-only visibility fix
(`2026-05-14-question-tool-visibility-fix.md`) or the notify-only bridge
(`2026-05-14-question-notify-only-bridge.md`). Those are separate changes with
separate rollback paths.

Executor / agent operators must not restart or reload OpenCode while following
this file. Any restart step is a user-approved action only.

## Pre-conditions to check first

- [ ] Confirm the failure is caused by **this** fix: the four-built-in
      permission widening.
  - If the failure involves only `question`, use
    `2026-05-14-question-tool-visibility-fix-rollback.md` instead.
  - If the failure involves QQ notification behavior, bridge loading, or
    accidental remote-answer behavior, use the notify-only bridge rollback path
    in `2026-05-14-question-notify-only-bridge.md` / its smoke checklist
    instead.
  - If the failure involves `task`, `todowrite`, or `todoread`, continue here.
- [ ] Capture the observed failure mode and one relevant log pointer before
      rolling back. This is the paper trail for the follow-up issue.
- [ ] Verify offline state if possible:
  - `bun test tests/plugins/opencode-question/`
  - `journalctl -u opencode-web.service -n 200` for plugin load errors
  - `/root/.micode/dist/index.js` mtime vs. the last deploy

## Option A — Revert four-built-in widening to question-only behavior

Use this option when `task`, `todowrite`, or `todoread` caused unexpected
behavior, but the earlier `question`-only fix should remain in place.

This preserves separation from the prior fixes:

- Keep the `question`-only permission behavior from commit `1b0d5f1`.
- Keep the notify-only bridge and its active config entry unchanged.
- Only remove this plan's explicit widening for `task`, `todowrite`, and
  `todoread`.

Steps:

1. In the lifecycle worktree, identify the commits produced by Tasks 1.1 and
   2.1 of the four-built-in plan:

   ```sh
   git log --oneline --decorate | grep -E "(generalize permission helper|allow upstream task|todowrite|todoread|four built-ins)"
   ```

2. Revert the widening commits with normal `git revert`, newest first:

   ```sh
   git revert <sha-of-Task-2.1>
   git revert <sha-of-Task-1.1>
   ```

   Expected effect:

   - `src/index.ts` returns to the prior `questionPermissionFor(...)` config
     hook shape.
   - `src/tools/opencode-question/permission.ts` returns to the narrow helper
     that fills only `question: "allow"`.
   - The plugin no longer explicitly fills `task`, `todowrite`, or `todoread`.

3. If `git revert` conflicts because broader tests mention the new helper name
   or the three new built-ins, resolve conservatively:

   - Prefer keeping policy tests that are still valid, especially the
     no-duplicate built-in tool registration guard and the read-only-agent
     `task: false` snapshot guard.
   - Narrow only the assertions that intentionally describe the four-built-in
     widening.
   - Document any manual conflict resolution in the revert commit body.

4. Rebuild and redeploy the plugin artifact:

   ```sh
   bun run build
   bun run deploy:runtime
   ```

5. Coordinate a user-approved OpenCode restart / reload so the running process
   picks up the reverted `/root/.micode/dist/index.js`.

   The executor or agent must stop here and ask the user to run the chosen
   restart command. Do **not** run `systemctl restart`,
   `/usr/local/bin/restart-opencode-detached`, `pkill`, or any equivalent
   restart / reload command automatically.

After Option A, `question` remains explicitly allowed by the prior fix.
`task`, `todowrite`, and `todoread` fall back to upstream defaults and any user
permission overrides.

## Option B — Revert issue #71 entirely

Use this option only when the whole issue #71 stack should be rolled back:

1. This four-built-in widening.
2. The prior `question`-only visibility fix.
3. The notify-only bridge activation / behavior.

Steps:

1. Run **Option A** in this runbook first.
2. Run the sibling rollback path for the prior `question`-only fix:

   - `thoughts/shared/plans/2026-05-14-question-tool-visibility-fix-rollback.md`

3. Run the sibling rollback path for the notify-only bridge:

   - `thoughts/shared/plans/2026-05-14-question-notify-only-bridge.md`
   - `thoughts/shared/plans/2026-05-14-question-notify-only-bridge-smoke-checklist.md`

   In this worktree there is no separate `*-rollback.md` file for the bridge;
   use the rollback section in the bridge plan / smoke checklist. That path
   removes the bridge from active loading without confusing it with the
   question permission fix.

4. Rebuild / redeploy any changed micode runtime artifact, then coordinate a
   **user-approved** restart / reload only after the user chooses to proceed.

Do not shortcut Option B with destructive Git operations. If reverting a whole
branch is preferred, use a sequence of normal `git revert` commits and keep the
same separation between the four-built-in widening, the `question`-only fix,
and the notify-only bridge.

## What rollback does NOT remove

Rollback of this four-built-in plan does **not** remove:

- `tests/plugins/opencode-question/` as a directory or policy surface. Tests
  may go red after rollback because production intentionally diverged from the
  locked-in policy; that is a useful signal for re-applying or re-planning the
  fix later.
- The notify-only bridge plugin at
  `/root/.config/opencode/plugins/askquestion_bridge.js`.
- The notify-only bridge config entry in `/root/.config/opencode/opencode.json`.
- The systemd drop-in
  `/etc/systemd/system/opencode-web.service.d/question-tool.conf`.
- Project Memory entries. They are historical decisions / lessons; do not call
  `project_memory_forget` just because a rollback happened.
- The prior `question`-only rollback runbook. Keep it available for operators
  who only need to undo the earlier question visibility fix.

## Forbidden during rollback

Never do any of the following while rolling back this issue:

- No `git push --force` or `git push --force-with-lease`.
- No `git reset --hard`.
- No `--no-verify` on revert commits.
- No automatic OpenCode restart / reload. Restart is a user action only.
- Do not delete the snapshot guard test from Task 1.3
  (`tests/plugins/opencode-question/read-only-agents-keep-task-false.test.ts`).
  It encodes the read-only-agent `task: false` rule and remains valid even if
  this permission widening is reverted.

## Operator summary

- Option A = revert only the four-built-in widening, rebuild / deploy, then ask
  the user to restart.
- Option B = Option A plus the sibling rollback paths for the `question`-only
  fix and the notify-only bridge.
- Keep the rollback boundaries clear: this plan is not the bridge, and it is
  not the original `question`-only visibility fix.
