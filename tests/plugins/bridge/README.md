# Bridge plugin tests

These tests lock the behavior of the active OpenCode plugin at
`/root/.config/opencode/plugins/askquestion_bridge.js` and its
helper at `/root/.config/opencode/askquestion_bridge/notify-helpers.js`.

## Why absolute paths?

The bridge is a host-local OpenCode plugin, not part of this repo's
build output. It is loaded by the OpenCode runtime via the
`"plugin": [...]` array in `/root/.config/opencode/opencode.json`.
The tests here exist so the policy ("notify-only, never reply,
never reject, never remote_ask") is enforced under source control
even though the file itself is operator-local.

## What each test enforces

- `notify-helpers.test.ts` — pure-helper unit tests
  (`inferProjectName`, `isQuestionAskedEvent`,
  `buildNotificationMessage`, `shouldNotifyOnce`).
- `notify-only-policy.test.ts` — static substring scan against the
  bridge file: forbidden tokens (`remote_ask`, `question.reply`,
  `question.reject`, …) and required tokens
  (`send_qq_notification`, `question.asked`).
- `notify-only-bridge.test.ts` — runtime contract tests that import
  the bridge module and exercise its event hook with a fake
  `sendNotification` spy.
- `active-config-loads-bridge.test.ts` — JSON-parse check that the
  active `opencode.json` loads the bridge plugin.

## Host coupling

These tests assume the standard micode host layout. On a different
host (no `/root/.config/opencode/...`), the test suite will fail to
read those files — that is the intended signal, not noise. We do not
skip on missing-file; the bridge is part of the active OpenCode
deploy on this host.

## What this directory does NOT cover

- The runtime smoke check (a real OpenCode `question` prompt) is a
  manual step, gated on a user-approved reload/restart. See the
  plan's Batch 3 task `smoke-checklist.md`.
- The autoinfo MCP transport itself; only that the bridge calls it
  by name (`send_qq_notification`) with a sanitized message.
- Octto flows; Octto is not routed through this bridge and has its
  own test surface under `tests/octto/`.
