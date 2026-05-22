/**
 * Single source of truth for complexity-gated plan review guidance.
 *
 * This string is injected into planner / executor prompts via template-literal
 * interpolation. It keeps review cost proportional to plan complexity without
 * introducing a dedicated plan-reviewer agent by default.
 */

export const COMPLEXITY_GATED_PLAN_REVIEW_PROTOCOL = `<complexity-gated-plan-review priority="high" description="Complexity-gated plan review escalation for planner/executor workflow">
<purpose>
Use complexity-gated plan review to keep small tasks fast while requiring stronger review signals for plans that touch workflow contracts, high-risk side effects, deploy paths, or many acceptance criteria.
This is coordinator-owned guidance: planner and executor apply it as routing / synthesis discipline, not as a new lifecycle phase.
</purpose>

<factors>
Classify plan complexity using these factors together, not a single hard count:
- workflow surfaces: planner / executor / reviewer prompts, lifecycle/runtime/recovery, deploy, restart, secrets/safety, context-brief, Goal Contract, Behavior, Atlas, Project Memory, Mindmodel, or drift-guard surfaces.
- Goal Contract AC count: number of acceptance items and how much evidence each one requires.
- subagent divergence: disagreement between brainstorm-scout / critic / specialist / reviewer findings, or unresolved Cannot Assess observations.
- risk: security, data loss, public API breakage, concurrency, retry, cache, error handling, or cross-worktree behavior.
- deploy: CI/CD, package publishing, service restart, migration, remote mutation, or production-facing rollout.
- side effects: file writes, Git/GitHub mutation, external network calls, database/schema writes, background jobs, generated artifacts, or user-visible behavior changes.
- task count: number of planned tasks, dependency depth, coupling between tasks, and whether task boundaries cross semantic / contract boundaries.
</factors>

<tiers>
<tier name="low-complexity skip">
低复杂度：single-file or narrow local changes with no workflow surfaces, no deploy, no risky side effects, few or no Goal Contract ACs, no subagent divergence, and small task count.
Action: 跳过 extra plan review; coordinator may proceed with normal plan validation and ordinary executor/reviewer flow.
</tier>

<tier name="medium-complexity sanity check">
Medium complexity: multiple files or moderate task count, limited Goal Contract AC count, minor workflow-adjacent touchpoints, or low-risk side effects.
Action: coordinator sanity check the plan for boundary-first task shape, evidence coverage, reviewer policy, and whether any factor should escalate to mandatory review.
</tier>

<tier name="high-complexity mandatory review">
High complexity: direct workflow surfaces, non-trivial Goal Contract AC count, meaningful risk/deploy/side effects, subagent divergence, or coupled task boundaries.
Action: mandatory review before execution using existing coordinator synthesis / critic / scout / reviewer mechanisms as appropriate.
</tier>

<tier name="extreme-complexity user summary">
Extreme complexity: broad workflow contract changes, many ACs, high-risk deploy or destructive side effects, unresolved subagent divergence, or large task count with cross-batch coupling.
Action: produce a concise user summary of scope, risks, review outcome, and recommended path before proceeding; wait for explicit go when required by the main workflow.
</tier>
</tiers>

<non-goals>
- no new plan-reviewer agent by default: reuse existing coordinator sanity check, brainstorm-scout / critic, planner, executor, and reviewer surfaces.
- Do not slow low-complexity work merely because this protocol exists.
- Do not bypass mandatory reviewer surfaces declared elsewhere; this protocol only decides whether plan-level review should be skipped, sanity-checked, mandatory, or summarized to the user.
</non-goals>
</complexity-gated-plan-review>`;
