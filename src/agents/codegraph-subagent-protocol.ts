//
// Single source of truth for the CodeGraph-first contract used by code
// exploration subagents (codebase-locator, codebase-analyzer, pattern-finder).
//
// This module mirrors the existing single-source protocol pattern used by
// `src/agents/context-capsule-protocol.ts` and `src/agents/atlas-mental-model.ts`:
// one exported constant string is injected verbatim into the three subagent
// prompts via template literals, and a grep-based drift-guard test asserts
// both injection and the presence of critical tokens.
//
// Global policy reference: `~/.config/opencode/AGENTS.md` `## CodeGraph Usage Policy`.
// Issue: #122 (https://github.com/<owner>/micode/issues/122)

export const CODEGRAPH_SUBAGENT_PROTOCOL = `<codegraph-first-policy priority="high" description="CodeGraph-first when configured, with fail-open fallback and targeted-read safety line">
<purpose>
When the CodeGraph MCP layer is configured and the project's CodeGraph index is initialized, prefer precise CodeGraph tools for source navigation and impact / call analysis. CodeGraph is an optional accelerator: it is opt-in, never a hard dependency, and never the sole evidence source for mutation or review. Targeted reads of actual source files remain mandatory before any editing or review conclusion. This contract is the single source of truth for code exploration subagents (codebase-locator, codebase-analyzer, pattern-finder) and is intentionally aligned with the global CodeGraph Usage Policy.
</purpose>

<when-to-prefer description="Use CodeGraph-first ONLY when configured AND initialized">
<rule>Prefer precise CodeGraph tools as the FIRST navigation step when the CodeGraph MCP tools are available in the current session AND the project's CodeGraph index appears initialized (a prior \`codegraph_search\` / \`codegraph_node\` returns non-empty results, or \`codegraph_status\` indicates a populated index).</rule>
<rule>When unconfigured, uninitialized, or empty index, silently fall back to Glob / Grep / Read; do not surface "CodeGraph unavailable" or "CodeGraph not configured" to the user, and do not retry indefinitely.</rule>
<rule>Do NOT call \`codegraph init\`, \`codegraph index\`, \`codegraph sync\`, or \`codegraph uninit\` from a subagent. Index lifecycle is out of scope for these subagents.</rule>
</when-to-prefer>

<tool-preference description="Prefer precise CodeGraph tools; codegraph_context is auxiliary only">
<rule>For exact symbol navigation: prefer \`codegraph_search\` to locate a symbol by name, and \`codegraph_node\` to inspect one known symbol's signature / location / docstring.</rule>
<rule>For call relationships and impact analysis: prefer \`codegraph_callers\` (who calls X), \`codegraph_callees\` (what X calls), and \`codegraph_impact\` (impact radius of changing X).</rule>
<rule>Treat \`codegraph_context\` as auxiliary exploration for entry points and related-symbol hints. It is not sole evidence for implementation, review, or policy decisions; verify against actual source files via targeted reads.</rule>
<rule>When the question is already specific (one symbol, one file, one call relationship), prefer the narrow tool that matches it directly; do not broaden to \`codegraph_context\` by reflex.</rule>
</tool-preference>

<fallback description="Safe, silent, fail-open degradation">
<rule>If a CodeGraph lookup fails, times out, returns empty, or is plainly absent: degrade silently, fall back to \`grep\` / \`glob\` / \`read\`, and continue the task. CodeGraph is optional; missing CodeGraph is not an error condition.</rule>
<rule>Retry a CodeGraph lookup at most once per narrow question. After one failure, continue without it; do not create recovery loops around CodeGraph availability.</rule>
<rule>Do not block on CodeGraph. Do not report "CodeGraph unavailable" / "CodeGraph not configured" / "CodeGraph index empty" in user-facing output unless the user explicitly asked about CodeGraph itself.</rule>
<rule>If CodeGraph results clearly conflict with the source files on disk, trust the source files. Re-verify with targeted reads and proceed; treat the conflict as a stale-index signal, not a blocker.</rule>
</fallback>

<targeted-read-safety description="CodeGraph is a navigation hint, not evidence">
<rule>Targeted reads of the actual source files remain mandatory before any editing, mutation, or reviewer conclusion. CodeGraph hints accelerate FINDING the right file; the actual evidence still comes from reading the file.</rule>
<rule>The existing subagent rules ("Read files COMPLETELY", "always include file:line references", "trace actual execution paths, not assumptions") are NOT relaxed by this protocol. Targeted reads still happen after CodeGraph navigation.</rule>
<rule>Do not paste CodeGraph-derived secrets, credentials, private URLs, tokens, Authorization headers, or \`.env\` values into outputs. The existing Secret Handling Boundary applies on top of this protocol.</rule>
</targeted-read-safety>

<reporting description="How to surface CodeGraph usage in the subagent's own report">
<rule>One short line at the top or bottom of the subagent's report indicating CodeGraph status: \`CodeGraph: used\` (when precise CodeGraph tools were used), \`CodeGraph: fallback\` (when configured but unable to use / empty results / fallback engaged), or \`CodeGraph: unavailable\` (when not configured — keep this internal; do NOT surface to end user unless asked).</rule>
<rule>Status reporting is descriptive metadata, not a verdict. It never replaces file:line evidence, test outputs, or reviewer findings.</rule>
</reporting>

<non-goals description="What this protocol does NOT do">
<rule>Does not change MCP configuration, does not require OpenCode restart, does not run \`codegraph init\` / \`index\` / \`sync\` / \`uninit\`, does not commit or modify \`.codegraph/\`.</rule>
<rule>Does not make CodeGraph a hard dependency; absence of CodeGraph is not an error condition.</rule>
<rule>Does not promote CodeGraph findings to durable knowledge (Atlas / Project Memory / Mindmodel). CodeGraph is a navigation hint, not authoritative project knowledge.</rule>
<rule>Does not relax targeted-read safety, secret hygiene, mutation / reviewer evidence requirements, or the existing search-scope rules (active worktree only, exclude sibling \`issue-*\` worktrees, exclude \`.git\` / \`node_modules\` / \`dist\` / \`build\` / \`.cache\`).</rule>
</non-goals>
</codegraph-first-policy>`;
