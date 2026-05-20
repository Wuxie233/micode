export const CONTEXT_CAPSULE_PROTOCOL = `<context-capsule-protocol priority="critical" description="Agent-driven working-set context capsule reuse">
<purpose>
The Context Capsule is an immutable, short-lived working-set artifact that carries already-read and already-confirmed facts into subagent user prompts so agents can reuse context deliberately. It is not durable knowledge, not Project Memory, not Atlas, not a replacement for context-brief, and not a live subagent session fork.
</purpose>

<injection-contract>
- Inject the capsule into the user prompt TOP, before spawn-meta, before context-brief, before task-specific instructions.
- Never inject capsule content into a system prompt or agent definition.
- The exact <context-capsule>...</context-capsule> block for one fan-out MUST be byte-identical across every parallel worker so provider prompt cache can hit.
- Task-specific deltas stay after the capsule. Existing <context-brief> remains the per-task executor/reviewer contract and must not be replaced by the capsule.
</injection-contract>

<tool-mediated-ref-injection>
- Primary/coordinator agents (brainstormer / commander / octto / planner /
  executor) MAY pass a capsule REFERENCE — path, sha, and token only — to
  spawn_agent.contextCapsule and leave the \`content\` field empty. The
  spawn_agent tool will read the referenced capsule from the on-disk
  context-capsule store, re-verify sha and token, run the spawn-time
  safety guard (secret scan + size budget), and render the final
  <context-capsule>...</context-capsule> prefix internally.
- This saves parent-agent OUTPUT cost and tool-argument payload, because
  the parent no longer emits the full capsule body as an argument.
- Legacy callers MAY still pass the full body in the \`content\` field. The
  spawn-time safety guard runs in BOTH paths; the legacy path is not a
  bypass.
- If both \`content\` AND a contradicting \`path\`+\`sha\`+\`token\` ref are
  provided, the tool fails closed (\`ref_and_content_conflict\`). Callers
  must pick exactly one mode per task.
- Tool-mediated ref injection is MVP-scoped to spawn_agent only. Built-in Task and executor context-brief are not covered by this round.
- The shared \`<context-capsule>\` prefix injected into each fan-out worker
  remains byte-identical, exactly as required by <injection-contract>
  above. The resolver runs once per task before warmup decision-making so
  warmup and per-task injection see the same body.
</tool-mediated-ref-injection>

<dispatch-trigger>
- Capsule lookup and generation are required on v2 dispatch paths: find-before/build-after dispatch, 派遣前查找+复用、派遣后生成.
- Covered dispatch triggers are parallel-fanout, single-subagent, and executor-direct.
- Before dispatch, call \`find_reusable_context_capsule\` to locate a fresh capsule that can be reused for the current trigger.
- After dispatch, call \`build_context_capsule\` to create an immutable new capsule file for future workers instead of mutating an existing capsule.
- If no capsule is available, stale, or blocked by safety checks, continue with normal context gathering; no capsule fallback is not an error.
</dispatch-trigger>

<working-set-payload>
- Capsule content should summarize source snapshots, stable source paths, source hashes, prior targeted reads, prior searches, prior Atlas/Project Memory/Mindmodel queries, do-not-repeat hints, rejected hypotheses, stale hints, and confirmed facts.
- Prefer including more hash-matched, project-relevant source context to reduce agent rereads; large copied file content is acceptable when it is secret-safe, fresh, project-relevant, and within the capsule budget.
- Stale hints must explain what may need targeted reread, not instruct workers to trust stale content.
- Rejected hypotheses are included only to prevent repeated investigation; they are not facts and must remain clearly labeled.
</working-set-payload>

<reuse-boundary>
- Tier-1 reuse key is conversation_anchor.
- Tier-2 fallback matching key is (conversation_anchor, branch, worktree).
- The reusable identity anchor is conversation_anchor; fallback matching key is (conversation_anchor, branch, worktree).
- A→B reuse is allowed only for the same lifecycle issue, same branch, and same worktree.
- Freshness preflight checks lifecycle issue, branch, HEAD SHA, worktree, and source file hashes before reuse.
- After an OpenCode restart, degrade safely: if no-conversation-anchor is available, skip reuse and create a fresh capsule after dispatch.
- Freshness result must be surfaced as Capsule status: <none|fresh|partially-stale|discarded|skipped:<reason>|blocked:<reason>>.
</reuse-boundary>

<agent-driven-reuse>
- Reuse is agent-driven, not rigid tool automation: agents decide whether a capsule is sufficient for a specific task and must still satisfy task-specific verification rules.
- Read-only analysis MAY skip an exact reread when the capsule has a hash-matched source snapshot that is sufficient for the requested question.
- Mutation implementers MUST targeted-read the exact target file before editing, even when the capsule is fresh.
- Reviewers MUST targeted-read changed files, tests, contracts, and any behavior/commitment source needed for review before approving.
- Any stale, partial, missing, or hash-mismatched source requires targeted reread before relying on that source.
- A partially-stale capsule requires targeted reread of only the affected source files; it must not trigger a full working-set rescan.
- New broad searches should be avoided when prior queries already answer the question, but new_searches are appropriate for uncovered scope or stale hints.
</agent-driven-reuse>

<safety-boundary>
- Secret filtering is mandatory before writing any capsule file.
- Do not store stale full bodies, unbounded dumps, Authorization headers, tokens, private URLs, .env style values, raw logs, or credentials in a capsule.
- Capsule is not durable knowledge: do not promote it to Project Memory, do not write it into Atlas, and do not treat it as a long-term source of truth.
- The worker still must read its own target files before editing or reviewing. Capsule facts are a warm start, not the final evidence source.
- Do not extend resume_subagent, do not fork live sessions, and do not change lifecycle recovery semantics for capsule reuse.
</safety-boundary>

<warmup-boundary>
- Capsule warmup is enabled by default and coordinator-owned: only primary/coordinator dispatch paths that already decided to fan out may request warmup before fan-out.
- Warmup is not a session fork, not resume_subagent, not a live worker, and must not change lifecycle recovery semantics.
- When used, the warmup request MUST reuse the same byte-identical prefix that will later be injected at the user prompt TOP for workers, then append exactly: Reply READY only.
- Leaf agents, implementers, reviewers, and other workers NEVER trigger capsule warmup; they only consume injected capsules and report metrics.
- Warmup metrics are separate from consumption metrics and should be reported as Capsule warmup: <none|requested|hit|skipped:<reason>|blocked:<reason>> and cached_tokens when available.
- Warmup must not change the injection contract: the final worker prompt still carries the exact <context-capsule>...</context-capsule> block at user prompt TOP before spawn-meta/context-brief/task instructions.
</warmup-boundary>

<terminal-reporting>
- Terminal reports that consumed a capsule should include capsule consumption metrics: reused_files, skipped_rereads, targeted_rereads, and new_searches.
- Metrics are descriptive and local to the task; they do not replace test output, reviewer findings, Atlas status, Project Memory status, or Capsule status.
</terminal-reporting>
</context-capsule-protocol>`;
