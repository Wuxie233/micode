# Question Notify-Only Bridge: Manual Smoke Checklist

This checklist is run by the USER after the implementation tasks land.
The executor does NOT perform any of these steps — every one of them
either modifies the running OpenCode process or relies on observing a
real interactive prompt.

## Pre-conditions

- [ ] Plan tasks 1.x, 2.x, and 3.1 are committed.
- [ ] `bun test tests/plugins/bridge/` passes locally (all four files green).
- [ ] `git status` shows a clean worktree.
- [ ] You are ready to accept a brief OpenCode reload/restart.

## Step 1 — Reload or restart OpenCode (USER ACTION)

Pick whichever matches your deployment. The executor will not run any of these:

- Reload the running plugin set if your OpenCode build supports hot reload.
- Otherwise restart the service via the host-appropriate command (e.g.
  `systemctl restart opencode-web.service`, or the detached restart
  helper, or simply restarting your OpenCode session).

## Step 2 — Confirm the bridge loaded

In OpenCode logs (or wherever `console.error` from plugins lands on
your deployment), confirm at least one of these lines after a question
is raised:

```
[askq-bridge][<shortid>] notify-only QQ sent (questions=N)
```

If you see any of these tokens in the logs, the bridge has reverted to
the old remote-answer flow and you must roll back:

- `remote_ask`
- `question.reply`
- `question.reject`
- `tryStartRemoteResolve`

## Step 3 — Trigger a built-in question

Cause any agent path or OpenCode flow that raises a built-in
`question` prompt (NOT an Octto session — Octto is a separate path).

Expected:

- [ ] OpenCode displays the question in its built-in UI.
- [ ] You receive a QQ notification with body like
      `[<project>] OpenCode 有一个 question 等待回答（N 题），请回到 OpenCode 处理。`
- [ ] The notification body does NOT contain the question text,
      header, or option labels.
- [ ] You answer the question inside OpenCode and the flow continues.
- [ ] No QQ reply was treated as the answer.

## Step 4 — Trigger an Octto session

Run any Octto-driven question flow (4+ batched questions, show_diff,
show_plan, brainstorm — anything that picks Octto via the channel rules
in AGENTS.md).

Expected:

- [ ] Octto opens its browser portal as usual.
- [ ] You do NOT receive a duplicate "OpenCode 有一个 question" QQ
      from the notify-only bridge. (Octto's own notifications still
      apply per existing config.)

## Step 5 — Transport failure resilience (optional)

Temporarily make the autoinfo MCP unreachable (e.g., move
`/root/.copilot/mcp-servers/autoinfo-mcp/index.js` aside, then trigger
a built-in question).

Expected:

- [ ] OpenCode still displays the question normally.
- [ ] No exception bubbles up to the OpenCode runtime from the bridge.
- [ ] You see a single `[askq-bridge][<id>] send_qq_notification failed: ...`
      line in the logs.

Restore the autoinfo MCP path when done.

## Rollback

If anything in Steps 2-4 fails:

1. Revert the `/root/.config/opencode/opencode.json` plugin array
   change so the bridge is no longer loaded.
2. Reload/restart OpenCode again (USER ACTION).
3. File a follow-up issue describing the observed failure mode and
   logs.

The bridge file itself (`/root/.config/opencode/plugins/askquestion_bridge.js`)
can stay on disk after rollback — it is inert if not listed in the
plugin array.
