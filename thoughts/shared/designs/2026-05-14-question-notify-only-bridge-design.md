---
date: 2026-05-14
topic: "Question Notify-Only Bridge"
status: proposed
---

## Problem Statement

OpenCode built-in `question` prompts should notify the user when attention is needed, but the existing `askquestion` bridge is currently treated as a remote answering path rather than a notification-only side channel.

We need to restore built-in `question` notifications by loading the existing bridge and narrowing its responsibility to notify-only behavior. The bridge must not answer, reject, or otherwise resolve questions on behalf of the user.

## Constraints

- Restore OpenCode built-in `question` notifications only.
- Use the existing `askquestion` bridge as a notify-only bridge instead of introducing a new remote question system.
- Do not use `autoinfo_remote_ask` for this path.
- Do not inject QQ replies back into OpenCode.
- Do not call `question.reply` or `question.reject` from the bridge.
- Do not make QQ the answer transport; the user still answers through OpenCode's built-in question UI/flow.
- Keep Octto as the channel for complex questions, bulky reviews, multi-question sessions, diffs, plans, code review prompts, and brainstorm flows.
- Keep notification delivery best-effort: notification failure must not block or fail the OpenCode question flow.
- Do not automatically restart OpenCode. Active plugin/config loading requires a user-approved reload or restart.
- This design scope does not edit source code or config; it only records the intended change.

Affected runtime/config files to consider during implementation:

- `/root/.config/opencode/plugins/askquestion_bridge.js`: existing bridge plugin to reduce to notify-only behavior.
- `/root/.config/opencode/opencode.json`: active OpenCode config that must load the bridge plugin in addition to the micode runtime plugin.
- `/root/.micode`: active deployed micode plugin runtime; relevant only because the active OpenCode process loads plugin code from runtime paths.
- `/root/CODE/micode/src/index.ts`: micode plugin composition and tool registration context; should remain the owner of micode agents/tools, not the remote answer path.

## Approach

The selected approach is to keep the bridge but remove its authority over question resolution.

The bridge listens for OpenCode built-in `question` events and sends a short QQ notification that a question is waiting in OpenCode. It does not open a remote answer session, does not wait for QQ replies, and does not call any OpenCode question resolution APIs.

This restores the missing notification behavior while preserving OpenCode as the single source of truth for the question state. It also avoids mixing two different question products: built-in `question` for short interactive prompts, and Octto for heavier asynchronous decision workflows.

Implementation should be small and operationally explicit:

- Convert existing bridge behavior to notify-only.
- Ensure the bridge plugin is included in active OpenCode plugin config.
- Require explicit user approval before reloading or restarting OpenCode so the new plugin config becomes active.

## Architecture

The architecture is a side-effect-only notification bridge beside OpenCode's built-in question lifecycle.

OpenCode remains responsible for creating, displaying, answering, rejecting, and clearing questions. The bridge is a passive observer that reacts to question-created events and emits an external notification.

Micode remains responsible for agent behavior, tool registration, Octto tools, lifecycle tools, and completion notifications. The bridge should not become a micode question router and should not duplicate Octto functionality.

The active runtime boundary is important: editing config or plugin files is not enough for the currently running OpenCode process. Loading `/root/.config/opencode/plugins/askquestion_bridge.js` through `/root/.config/opencode/opencode.json` requires a user-approved OpenCode reload or restart before the new active plugin set is guaranteed to be in effect.

## Components

**Notify-only askquestion bridge**

- Existing runtime plugin at `/root/.config/opencode/plugins/askquestion_bridge.js`.
- Observes built-in `question` creation/asked events.
- Sends a concise notification such as “OpenCode has a question waiting; return to OpenCode to answer.”
- Must not call `question.reply`, `question.reject`, or any equivalent question resolution method.
- Must not subscribe to QQ replies as answer input for OpenCode.

**OpenCode active config**

- Active config at `/root/.config/opencode/opencode.json`.
- Loads micode runtime plugin and should also load the notify-only bridge plugin.
- Any change to the active plugin list requires explicit user approval for reload/restart.

**Autoinfo notification transport**

- Existing notification transport may be reused to send QQ notification messages.
- The bridge uses notification send semantics only.
- `autoinfo_remote_ask` is out of scope and must not be part of this flow.

**OpenCode built-in question flow**

- Remains the authoritative question UI and answer path.
- User answers inside OpenCode, not by QQ reply injection.
- Question completion is handled by OpenCode core, not the bridge.

**Octto complex-question flow**

- Remains unchanged.
- Used for 4+ questions, plans, diffs, code snippets, reviews, ranking/rating, and long asynchronous decision sessions.
- Does not need to be routed through the notify-only bridge.

## Data Flow

For a built-in OpenCode question:

1. An agent or OpenCode flow creates a built-in `question` prompt.
2. OpenCode emits the normal question event to loaded plugins.
3. The notify-only bridge receives the event.
4. The bridge composes a short sanitized QQ notification.
5. The notification is sent best-effort through the existing notification transport.
6. The user returns to OpenCode and answers through the built-in question UI/flow.
7. OpenCode handles the answer and question lifecycle normally.
8. The bridge does not reply, reject, resolve, or mutate the question.

For an Octto question session:

1. The agent chooses Octto because the question load is complex or bulky.
2. Octto creates a browser/portal session and handles its own answer collection.
3. The notify-only bridge is not used as the answer path.
4. Existing Octto auto-resume behavior remains unchanged.

For config activation:

1. Implementation may edit `/root/.config/opencode/opencode.json` to load the bridge plugin.
2. The currently running OpenCode process may not see that change immediately.
3. A reload/restart is required only after explicit user approval.
4. No implementation step should restart OpenCode automatically.

## Error Handling

**Bridge not loaded**

- Built-in questions still work inside OpenCode, but no QQ notification is emitted.
- Diagnosis should point to `/root/.config/opencode/opencode.json` plugin loading and active runtime reload state.

**Notification transport unavailable**

- The bridge logs or records the delivery failure if a safe diagnostic channel exists.
- The built-in question remains pending in OpenCode.
- The bridge must not fail, cancel, reject, or answer the question.

**Malformed or missing question metadata**

- Send a generic safe notification that OpenCode has a pending question.
- Avoid raw prompts when sensitive content could be present.

**Duplicate question events**

- Prefer lightweight deduplication by question ID if available.
- If no stable ID is available, duplicate notifications are acceptable over missing a question, but the bridge should avoid tight retry loops.

**QQ reply received externally**

- Ignore it for this bridge flow.
- Do not map QQ replies to `question.reply`.
- Do not reject questions based on QQ commands or timeouts.

**Restart/reload needed**

- Report that active plugin config loading requires user-approved reload/restart.
- Do not run restart commands automatically.

## Testing Strategy

Tests should verify that notifications are restored without creating a remote answer path.

**Static/config checks**

- Verify the active config can include `/root/.config/opencode/plugins/askquestion_bridge.js` as a plugin entry.
- Verify the bridge file does not call `autoinfo_remote_ask`.
- Verify the bridge file does not call `question.reply` or `question.reject`.

**Bridge unit tests**

- Given a question event, the bridge sends one sanitized notification.
- Given missing metadata, the bridge sends a generic notification.
- Given notification transport failure, the bridge does not throw into the OpenCode question lifecycle.
- Given a QQ reply-like payload, the bridge ignores it for question resolution.

**Runtime smoke checks**

- After user-approved reload/restart, trigger a simple built-in `question` prompt.
- Confirm a QQ notification is received.
- Confirm the question remains answerable only in OpenCode.
- Confirm answering in OpenCode completes the original flow.

**Regression checks**

- Octto sessions still use Octto and are not redirected through the bridge.
- Completion notifications remain separate from question notifications.
- No bridge path performs remote answer injection.

## Open Questions

- Whether the bridge notification should include the full question text or only a generic “question waiting” message. Recommended default: generic or truncated text to reduce leakage risk.
- Whether duplicate suppression should be persisted across process restarts. Recommended default: in-memory only, because duplicate notification is less harmful than missed notification.
- Whether bridge loading should live permanently in global OpenCode config or be documented as an operator-local runtime plugin. Recommended default: global config for this host, with explicit user-approved reload/restart.

## Behavior

- When OpenCode asks a short built-in `question`, the user receives a QQ notification telling them to return to OpenCode.
- The user answers the question in OpenCode; QQ replies are not consumed as answers.
- The bridge never calls `question.reply` or `question.reject`, so it cannot accidentally resolve, reject, or spoof user answers.
- Octto remains the expected flow for complex questions, multi-question sessions, diffs, plans, reviews, and brainstorm interactions.
- If the bridge or notification transport fails, the built-in question still remains available in OpenCode.
- Any config change that loads the bridge into the active plugin set requires a user-approved OpenCode reload/restart; no automatic restart is performed.
