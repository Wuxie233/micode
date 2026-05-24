/**
 * Shared canonical tokens for the layered-workflow / skill-creator / project-skill-promotion-gate
 * / workflow-self-audit / no-skill-read-list protocols.
 *
 * Single source of truth: prompt files in `src/agents/*` and drift-guard tests in
 * `tests/agents/*` BOTH read these tokens. Changing a token here is intentional and
 * cascades to all consumers.
 */

export const SKILL_CREATOR_ROUTING_TOKENS = [
  "skill-creator",
  "explicit skill creation",
  "skill-creator-default-path",
  "create / optimize / encapsulate skill",
  "skill description",
  "test prompts",
] as const;

export const GLOBAL_KERNEL_BOUNDARY_TOKENS = [
  "global=boundary",
  "skill=method",
  "agent=free reasoning",
  "secret",
  "remote write",
  "restart",
  "force-push",
  "destructive",
  "always-on",
  "never demotable to optional skill",
] as const;

export const WORKFLOW_SELF_AUDIT_TOKENS = [
  "workflow-self-audit",
  "friction-point",
  "observation-only",
  "no background daemon",
  "no autonomous global config edit",
  "project workflow suggestion",
  "Project Memory lesson",
  "atlas risk",
  "project skill candidate",
] as const;

export const PROJECT_SKILL_PROMOTION_GATE_TOKENS = [
  "repeat-evidence",
  "stable-steps",
  "trigger-boundary",
  "safety-scan",
  "basic-verification",
  "project-active promotion",
  "no silent global promotion",
] as const;

/**
 * Patterns that MUST NOT appear in any primary agent's <effect-first-reporting>
 * block. These are stored as regex SOURCE STRINGS (no flags) so consumers can
 * construct RegExp with their own flags.
 */
export const NO_SKILL_READ_LIST_TOKENS = {
  requiredBlockTag: "no-skill-read-list",
  forbiddenListingPatterns: [
    String.raw`本轮[^。\n]{0,40}skill[^。\n]{0,40}(读|加载|引用)`,
    String.raw`Skills?\s+(read|loaded|consulted)\s*[:：]`,
    String.raw`读取(过)?(以下|的)?\s*skills?\s*[:：]`,
    String.raw`已读\s*skill\s*列表`,
  ],
} as const;
