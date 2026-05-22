# Global AGENTS.md Bloat Audit — 2026-05-23

This audit is an independent observation artifact for issue #117. It records the current size and structure of the global OpenCode policy file, then turns the design-stage bloat-audit notes into a follow-up-ready checklist.

It is intentionally read-only with respect to `~/.config/opencode/AGENTS.md` and `~/.config/opencode/memory/*.md`: this file observes and suggests, but does not edit, delete, merge, migrate, or configure anything.

## Snapshot

- Source file observed: `/root/.config/opencode/AGENTS.md`.
- Snapshot date: 2026-05-23.
- Live line count at audit creation: **438 lines**.
- Live top-level `## ` section count at audit creation: **15 sections**.
- Top-level section names:
  1. Scope
  2. Priority Rules
  3. Primary Workflow (v9)
  4. Operational Preferences
  5. Repository Ownership Awareness (CRITICAL)
  6. Decision Autonomy
  7. Need-First Critical Thinking
  8. Multi-Round Requirement Alignment (pre-lifecycle)
  9. Interactive Question Tools (v9: question-tool-first, Octto for heavy)
  10. Project Memory (v9)
  11. Subagent Resilience (v9)
  12. Adversarial Subagent Review (user-triggered)
  13. Completion Notification (QQ)
  14. Support Files (load on demand)
  15. Preview Hosting
- The design draft recorded 438 lines and 16 sections. The live read-only snapshot confirms the line count but finds **15** top-level `## ` headings; this audit records the live count as the canonical observation.
- Existing `Support Files (load on demand)` already points several lower-frequency playbooks to `~/.config/opencode/memory/`, `archive/`, and `secrets/`, so the global file already has an established “summary in AGENTS.md, details elsewhere” pattern.

## Observations

1. **The file is still readable, but growth pressure is visible.** At 438 lines and 15 top-level sections, the global policy remains navigable, but each additional cross-cutting policy makes the always-on prompt heavier.
2. **High-frequency safety rules belong in the global file.** Ownership, no-restart, secret egress, question-channel selection, lifecycle defaults, and completion notification rules are used often enough that burying them too deeply would reduce reliability.
3. **Low-frequency or phase-specific workflows are stronger migration candidates.** Long procedures that apply only during design exploration, adversarial review, or unusual recovery paths can often be summarized globally and detailed in a support memory file.
4. **Some content is intentionally mirrored.** Several micode project-local sections mirror global workflow concepts for drift-guarded prompt behavior. Those mirrors should not be “deduplicated” casually; any cleanup must identify which copy is source, mirror, or runtime policy.
5. **CodeGraph is a missing policy topic, not a cleanup result.** The immediate issue is to add safe-default CodeGraph guidance. This audit should prevent the addition from becoming another unbounded expansion, not block the policy addition itself.
6. **The prior design’s section-count number needs correction.** The design’s bloat-audit paragraph says 16 top-level sections, but the current live file has 15 `## ` headings. A follow-up may update the design or simply rely on this audit artifact for the corrected snapshot.

## Audit steps A–E

### Step A — Quantify section sizes

Measure line ranges for every top-level `## ` section and identify sections over an agreed threshold, such as 60 or 80 lines.

Expected output: a table with section name, start line, end line, line count, and a first-pass classification of “keep global”, “summarize”, or “inspect further”.

### Step B — Classify by read frequency and failure impact

For each large section, decide whether agents need the full text in every session or only during a specific phase.

Suggested categories:

- **Always-on safety:** keep in global file unless a compact summary would preserve behavior.
- **Common routing:** keep enough detail in global file for stable behavior.
- **Phase-specific workflow:** candidate for memory-file detail with a global pointer.
- **Rare operational playbook:** strong candidate for `~/.config/opencode/memory/` or `archive/` detail.

### Step C — Check overlap with support memory files

Compare global sections with the referenced files under `~/.config/opencode/memory/`, especially lifecycle, remote ask, Windows bridge, runtime core, and ops guidance.

The goal is not to remove all overlap. The goal is to prevent two independent sources of truth from giving slightly different instructions for the same decision.

### Step D — Define a drift-guard strategy before moving text

If a section is moved or summarized, decide how future drift will be detected.

Possible approaches:

- Keep the global file as the source of truth and make memory files supportive only.
- Make a memory file the source of truth and leave a short global pointer.
- Add lightweight grep-based tests in a project that owns prompt behavior, only when the content is actually tied to tested prompts.

### Step E — Turn cleanup into a separate follow-up

Do not mix CodeGraph safe-default policy insertion with large-scale AGENTS.md slimming.

Recommended follow-up shape: a separate issue or decision record that lists candidate sections, chosen migration policy, explicit non-goals, and rollback plan.

## Not in scope

- Modifying `/root/.config/opencode/AGENTS.md`.
- Modifying any `/root/.config/opencode/memory/*.md` file.
- Installing, configuring, initializing, indexing, or testing CodeGraph.
- Restarting OpenCode, `opencode-web.service`, or any related process.
- Deleting, merging, or renaming existing global AGENTS sections.
- Creating drift-guard tests, scripts, plugin tools, agents, slash commands, or MCP configuration.
- Deciding the final migration destination for any section.

## Follow-up suggestion

Open a separate cleanup task after the CodeGraph safe-default policy lands. That task should first run the section-size inventory, then decide whether the largest low-frequency sections should move to support memory files with concise global summaries.

Recommended initial candidates for inspection, not automatic migration:

- `Multi-Round Requirement Alignment (pre-lifecycle)` because it is long and phase-specific.
- `Adversarial Subagent Review (user-triggered)` because it is user-triggered and lower-frequency.
- `Repository Ownership Awareness (CRITICAL)` only for overlap review with lifecycle guidance; do not weaken its safety content.
- `Interactive Question Tools` should likely remain mostly global because channel selection is frequent and error-prone.

Any follow-up should preserve the current safety posture: no force-push relaxation, no no-restart weakening, no secret-egress loosening, and no hidden dependency on optional MCP tools.
