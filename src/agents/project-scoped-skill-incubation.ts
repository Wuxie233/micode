export const PROJECT_SCOPED_SKILL_INCUBATION_PROTOCOL = `<project-scoped-skill-incubation-protocol priority="medium" description="Project-scoped incubation path for recurring workflow skills">
<purpose>
Project-scoped skill incubation lets a parent agent notice that a high-value local workflow is 重复出现, treat it as a project-scoped skill candidate, and keep it reusable inside this project without creating no global skill pollution.
This protocol is project-scoped only: no global skill write, no runtime/hook/tool changes, and no automatic generation of global skills.
</purpose>

<lifecycle-states>
<state id="candidate">A workflow or repair pattern is observed as 重复出现 and may become a project-scoped skill after evidence-backed preflight.</state>
<state id="active">The project-scoped skill is useful, current, and safe for parent agents to reuse in this project.</state>
<state id="stale-suspected">A preflight or execution check finds drift, missing evidence, or mismatch against current project behavior; emit Skill observation before reuse.</state>
<state id="repairing">The parent agent repair path is active: update the project-scoped guidance, verify it locally, then return it to active or demote it.</state>
<state id="deprecated">The parent agent has demoted the project-scoped skill because it is no longer the recommended path, but the history remains useful.</state>
<state id="archived">The project-scoped skill is retained only for historical reference and must not be selected for new work.</state>
</lifecycle-states>

<preflight>
Before using a project-scoped skill, the parent agent checks whether the trigger still matches the current project, whether the evidence is fresh enough, and whether the workflow remains local to this repo.
If the preflight detects drift, the parent agent emits "Skill observation: stale-suspected" and chooses repair, demote, deprecate, or skip instead of blindly reusing the skill.
</preflight>

<parent-agent-boundaries>
parent agent repair may edit or refresh project-scoped guidance only within the project knowledge/workflow surface approved by the current task.
parent agent repair may demote a stale active skill to candidate or deprecated, and may deprecate a misleading skill when repair would exceed scope.
parent agent repair must not write global skills, must not add runtime hooks, and must not introduce tool changes as part of incubation.
</parent-agent-boundaries>

<anti-pollution>
no global skill pollution: incubation stays project-scoped, evidence-backed, and reversible.
Project-local repetition is not permission to write ~/.config/opencode/skills, register hooks, add plugin tools, or change global prompts.
</anti-pollution>
</project-scoped-skill-incubation-protocol>`;
