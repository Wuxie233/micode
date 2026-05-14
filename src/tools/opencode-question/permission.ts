// Pure helper. Given an OpenCode plugin's incoming config.permission map,
// returns a new map with the four upstream built-in tool ids that the
// micode project relies on filled to `"allow"` IFF the caller has not
// already specified them.
//
// Covered built-ins (and why they need explicit allow):
//   - question  : upstream default is `"deny"` for custom agents
//                 (opencode/packages/opencode/src/agent/agent.ts:97).
//   - task      : upstream default is `"*": "allow"`, but the upstream
//                 `general` subagent explicitly denies `todowrite`,
//                 demonstrating that the permission map IS the gating
//                 surface. Filling task:allow at the plugin layer makes
//                 the project's intent explicit and survives any future
//                 upstream default change.
//   - todowrite : same reasoning as task.
//   - todoread  : same reasoning as task.
//
// The user's explicit override (allow / ask / deny / pattern map) ALWAYS
// wins. The helper only fills KEYS that are not already present.
//
// This helper does NOT register any tool. Upstream registers all four in
// opencode/packages/opencode/src/tool/registry.ts:196-213. The plugin
// MUST NOT add keys named `question`, `task`, `todowrite`, or `todoread`
// to its tools object — that would shadow the upstream built-ins with
// no-op plugin tools. The static guard in
// `tests/plugins/opencode-question/index-permission-hook.test.ts` (Task
// 1.3) enforces this.

type Action = "allow" | "ask" | "deny";
type PermissionValue = Action | Record<string, Action>;
export type PermissionMap = Readonly<Record<string, PermissionValue>>;

const BUILTIN_TOOL_IDS = ["question", "task", "todowrite", "todoread"] as const;

export function builtinToolsPermissionFor(permission: PermissionMap | undefined): PermissionMap {
  const base: Record<string, PermissionValue> = { ...(permission ?? {}) };
  for (const id of BUILTIN_TOOL_IDS) {
    if (base[id] === undefined) base[id] = "allow";
  }
  return base;
}

/**
 * Legacy alias retained so the previously-landed wiring in `src/index.ts`
 * (`import { questionPermissionFor } from "./tools/opencode-question/permission"`)
 * keeps compiling. Semantics broadened to fill all four built-ins; this
 * is intentional and covered by the test above.
 */
export function questionPermissionFor(permission: PermissionMap | undefined): PermissionMap {
  return builtinToolsPermissionFor(permission);
}
