/**
 * Single source of truth for the Design Philosophy protocol.
 *
 * The protocol is a top-level principle layer for workflow prompts. It links
 * task contracts, agent judgment, and knowledge loops without replacing the
 * existing Goal Contract / lifecycle / memory protocols.
 */

export const DESIGN_PHILOSOPHY_PROTOCOL = `<design-philosophy-driven-workflow priority="high" description="Design Philosophy as the top-level workflow principle layer">
<purpose>
Design Philosophy connects three layers that coordinators and reviewers should preserve across workflow decisions:
- Task Contract: keep task boundaries anchored to Goal Contract acceptance evidence, boundary-first task fields, and complexity-gated plan review.
- Judgment: apply agent judgment through value-preserving synthesis, decision-centric reporting, and conservative defaults when missing sub-decisions must be resolved without interrupting execution.
- Knowledge Loop: turn reusable decisions, risks, and lessons into Judgment Memory through explicit agent curation and project-scoped skill incubation, not automatic background machinery.
</purpose>

<read-before-act-guidance>
read-before-act: before changing workflow contracts, prompt surfaces, review policy, or knowledge-maintenance rules, agents first read the relevant Atlas / Project Memory / Mindmodel / Context Capsule summaries provided by the current phase, then targeted-read affected source files before mutation or review.
Do not rely on intuition when an existing protocol already defines the contract; reuse the existing protocol wording as the anchor and add only the missing design-philosophy connective tissue.
</read-before-act-guidance>

<responsibility-boundaries>
agent responsibility: identify the affected layer, preserve the original user value, decide small reversible details, surface hard trade-offs, and maintain Project Memory / Atlas only through the authorized coordinator paths.
user responsibility: choose product or architecture intent when there are meaningfully different outcomes, approve implementation entry after scenario walkthrough, and request manual forgetting or skill curation when they want knowledge removed or elevated.
</responsibility-boundaries>

<judgment-memory>
Judgment Memory is the reusable memory of why a judgment was made: design decisions, lessons, risks, open questions, and recurring review heuristics. It is curated by agents at semantic checkpoints, referenced by future agents before acting, and kept separate from raw logs or speculative notes.
project-scoped skill incubation means a repeated, stable, project-specific practice can be proposed as a project-local skill or documented workflow only after evidence shows it is recurring and worth keeping; it is not a global skill generator.
</judgment-memory>

<reporting-and-review>
decision-centric reporting means terminal summaries should explain the user-visible effect, the accepted trade-offs, the evidence for Goal Contract completion, and any default decisions made on the user's behalf.
complexity-gated plan review means review intensity follows risk and coupling: low-risk scoped changes can stay lightweight, while workflow contracts, prompt surfaces, lifecycle/runtime/recovery, memory, safety, and multi-entry behavior require explicit review evidence.
value-preserving synthesis means scout / critic / reviewer findings are adopted only when they preserve or improve the core user value; over-conservative advice must be rejected or guardrailed instead of silently weakening the proposal.
</reporting-and-review>

<hard-non-goals>
- no /goal slash command
- no global skill auto-generation
- no Project Memory auto-promote
- no background long-running loop
- no score dashboard
- no default full plan-reviewer new agent
- no lifecycle replacement
</hard-non-goals>
</design-philosophy-driven-workflow>`;
