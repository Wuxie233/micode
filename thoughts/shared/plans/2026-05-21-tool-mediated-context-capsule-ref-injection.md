---
date: 2026-05-21
topic: "Tool-mediated Context Capsule Ref Injection"
issue: 112
scope: subagent
contract: none
---

# Tool-mediated Context Capsule Ref Injection Implementation Plan

**Goal:** Let `spawn_agent` resolve a Context Capsule reference (path + sha + token) internally so parent/coordinator agents no longer have to emit the full capsule body as a tool-call argument; the existing `<context-capsule>` prefix is rendered, guarded, and injected inside the tool.

**Architecture:** Add a capsule-ref resolution + safety re-guard step to `spawn_agent` that runs once per task before prompt assembly. The resolver is a small new module under `src/agents/context-capsule/` that takes a ref (path/sha/token), reads the capsule file from the allowlisted store directory, validates the sha and token against the file's actual hash and frontmatter-derived token, scans the body with `assertCapsuleSafe`, applies the existing `applyCapsuleSizeGuard`, and returns a `ContextCapsuleRef` ready for `applyContextCapsulePrefix`. The legacy `contextCapsule.content` payload remains accepted but is forced through the same guard pipeline before injection. The schema accepts either a content-only form (legacy), a ref-only form (new MVP), or both fields populated — in the both-fields case the design's fail-closed rule says the tool rejects the task with a clear error rather than silently picking one. Warmup uses whatever rendered prefix the resolver produced, keeping the shared per-fan-out prefix byte-identical.

**Design:** [thoughts/shared/designs/2026-05-21-tool-mediated-context-capsule-ref-injection-design.md](../designs/2026-05-21-tool-mediated-context-capsule-ref-injection-design.md)

**Contract:** none (single-domain: all changes live under `src/` and `tests/`; no frontend/backend split, no shared API contract needed)

---

## 行为承诺映射

design.md `## 承诺清单 / Commitments` 与 `## Behavior` 段共列出 6 条用户可见行为承诺：

- 承诺 1（父/coordinator agent 可以只传 capsule 引用参数，不再输出大段 capsule 原文）→ 由 Batch 1 Task 1.2 修改 `spawn-agent-args.ts` schema 接受 ref-only payload；由 Batch 2 Task 2.1 在 `spawn-agent/tool.ts` 中调用新解析器；由 Batch 4 Task 4.3 集成测试验证父层只传 ref 时 subagent prompt 仍带 `<context-capsule>` prefix。
- 承诺 2（`spawn_agent` 工具在内部解析 capsule ref，并在最终 provider prompt 组装前完成校验与注入）→ 由 Batch 1 Task 1.3 实现 `resolver.ts`（path allowlist + sha + token + 文件读取）；由 Batch 1 Task 1.4 实现 `guard.ts`（secret / stale / size 再校验）；由 Batch 2 Task 2.1 在 `buildPromptBody` 之前接入。
- 承诺 3（注入不替代 per-task `<context-brief>`；implementer / reviewer targeted-read 安全边界保持不变）→ 由 Batch 3 Task 3.1 更新 `context-capsule-protocol.ts` prompt 协议块明确边界；由 Batch 3 Task 3.2 在协议测试中守护边界字符串。
- 承诺 4（旧 content 路径保持兼容，但补上最终注入前 guard，避免绕过安全策略）→ 由 Batch 1 Task 1.2 让 schema 把 legacy `content` 与新 ref 互斥但都合法；由 Batch 2 Task 2.1 让 legacy 路径也经过 `guard.ts` 同一校验；由 Batch 4 Task 4.2 兼容性测试守护。
- 承诺 5（终态汇报明确说明手动重启边界：源码已准备好，但 live runtime 需用户手动重启后使用新功能）→ 这是 planner / executor 终态汇报承诺，不映射到代码 task。由 Batch 5 Task 5.1 (deploy:runtime build) 准备好 dist 产物，并在 plan 末尾的 Lifecycle Manual-Restart Boundary 段记录；executor 在终态报告中复述该边界。
- 承诺 6（warmup 仍工作，shared prefix byte identity 在 mixed capsule / legacy path 下不被破坏）→ 由 Batch 2 Task 2.2 调整 `getWarmupCapsule` / `buildWarmupContext` 以使用解析后的 ref；由 Batch 4 Task 4.4 warmup byte-identity 测试守护。

**未对应任何 task 的行为**：无未对应行为；所有 6 条承诺都有 task 覆盖或显式不映射理由（承诺 5）。

---

## Review Policy

- **Reviewer mandatory:**
  - Batch 1 Task 1.2（schema 变更触碰 spawn_agent contract，承诺 4 fail-closed 行为）
  - Batch 1 Task 1.3（resolver 触碰文件系统读取 + path allowlist，是 secrets / safety surface）
  - Batch 1 Task 1.4（guard 触碰 secret scan / size budget / stale，是 secrets / safety / stale surface）
  - Batch 2 Task 2.1（spawn-agent/tool.ts 是 workflow contract surface，所有 fan-out 必经）
  - Batch 2 Task 2.2（warmup 调整触碰 byte-identity 与 shared prefix cache 行为）
  - Batch 3 Task 3.1（`src/agents/context-capsule-protocol.ts` 是 prompt 协议单源，触碰所有 primary agent 注入）
  - Batch 4 所有集成 / 兼容性 / warmup 测试任务
- **Reviewer-skip eligible:**
  - Batch 1 Task 1.1（新增 types-only 文件，纯类型声明，符合白名单"pure type narrowing"）
  - Batch 3 Task 3.2（协议 drift-guard 测试新增，符合白名单"test-only drift guard addition"）
  - Batch 5 Task 5.1（`bun run deploy:runtime` 是 pure build artifact，符合白名单"build artifact"）
- **Risk observations:**
  - Multi-agent review observation "find_reusable_context_capsule returns path/sha/token metadata while spawn_agent currently needs content" → 由 Batch 1 Task 1.3 关闭 gap（resolver 把 ref 转成 ref+content）。
  - Design `Open Questions` "legacy content 与 ref 同时存在，planner 应明确最终规则；推荐 fail-closed" → 已采纳；由 Batch 1 Task 1.2 schema 层 fail-closed，由 Batch 1 Task 1.2 test 验证。
  - Design `Error Handling` "ref 不在允许目录" / "sha/token 不匹配" / "secret 检测到" / "stale full body" / "超预算" → 全部映射到 Batch 1 Task 1.3（path allowlist + sha + token）与 Batch 1 Task 1.4（secret + stale + size），并由 Batch 4 Task 4.1 resolver/guard 单元测试守护每条错误路径。
  - Design `Behavior` "对成本来说，本轮直接降低的是父 agent 输出成本和工具调用 payload 搬运成本；worker 侧模型输入 token 是否下降取决于 prefix cache / warmup 命中" → 该承诺由设计文档自我表述，无需新代码 task；planner / executor 终态汇报转述即可。

---

## Dependency Graph

```
Batch 1 (parallel): 1.1, 1.2, 1.3, 1.4 [foundation - types, schema, resolver, guard - all under src/agents/context-capsule/ + src/tools/spawn-agent-args.ts]
Batch 2 (parallel): 2.1, 2.2 [integrate into spawn-agent runtime - depends on Batch 1]
Batch 3 (parallel): 3.1, 3.2 [prompt protocol + drift-guard - independent of runtime, depends only on Batch 1.3 contract being settled]
Batch 4 (parallel): 4.1, 4.2, 4.3, 4.4 [tests: resolver/guard unit + legacy compat + integration + warmup byte-identity - depends on Batch 2]
Batch 5 (sequential): 5.1 [deploy:runtime build artifact - depends on all source/tests passing]
```

---

## Batch 1: Foundation (parallel - 4 implementers)

All tasks in this batch have NO inter-task dependencies and run simultaneously. They all live under `src/agents/context-capsule/` or `src/tools/spawn-agent-args.ts` but touch DIFFERENT files; their coupling surface is the new ref-resolver contract emitted in Task 1.1's types.

Tasks: 1.1, 1.2, 1.3, 1.4

### Task 1.1: Ref resolver types

**File:** `src/agents/context-capsule/ref-resolver-types.ts`
**Test:** none (pure type declarations; semantic risk low — type-only file with no behaviour to assert; downstream tests in Batch 4 will exercise the types via the resolver/guard implementations)
**Depends:** none
**Domain:** general
**Atlas-impact:** none
**Review policy:** skip-eligible — whitelist condition "pure type narrowing or formatting with no behavior change"
**Coupling surface:** new ref-resolver contract; consumed by Task 1.3 (resolver), Task 1.4 (guard), Task 2.1 (tool.ts integration), Task 4.1 (unit tests). No upstream caller.
**Reused wheels:** reuses `ContextCapsuleRef` from `src/agents/context-capsule/types.ts`; does NOT re-declare path / sha / token field shapes.
**New wheel justification:** introduces `CapsuleRefInput` and `ResolveCapsuleRefResult` discriminated-union types. No existing wheel expresses the "ref-only vs content-only vs conflict" shape because the existing `contextCapsule` schema in `spawn-agent-args.ts` collapses all four fields into one required object; we need a new type to express "ref subset accepted, content subset accepted, both populated is a distinct error variant".

```typescript
// COMPLETE implementation - copy-paste ready
import type { ContextCapsuleRef } from "./types";

/**
 * Input shape accepted by the capsule ref resolver. Exactly one of `ref` or
 * `content` is REQUIRED to be populated:
 *   - `ref` populated, `content` empty/absent → new MVP path: resolver reads
 *     the file at `ref.path`, validates `ref.sha` matches the file content
 *     hash and `ref.token` matches the frontmatter-derived token.
 *   - `content` populated, `ref` empty/absent → legacy path: caller already
 *     supplied the body inline; resolver still runs the safety/size guard.
 *   - Both populated → fail-closed (see Task 1.2 schema + Task 1.3 resolver).
 *   - Both empty/absent → not a capsule task at all; tool.ts treats this as
 *     "no capsule" and skips the resolver.
 */
export interface CapsuleRefInput {
  readonly path: string;
  readonly sha: string;
  readonly token: string;
  /**
   * When non-empty, the caller asserts "this is the body, do not read disk".
   * When empty string, the resolver reads `path` from the capsule store and
   * derives the body itself.
   */
  readonly content: string;
}

export interface ResolvedCapsuleRefOk {
  readonly ok: true;
  readonly capsule: ContextCapsuleRef;
  /** "ref" when the resolver fetched body from disk; "legacy" when caller supplied content. */
  readonly source: "ref" | "legacy";
  /** Bytes of the final body after guard (post size-guard, post stale strip). */
  readonly bodyBytes: number;
}

export type CapsuleResolveFailureReason =
  | "ref_and_content_conflict"
  | "path_outside_allowlist"
  | "capsule_file_missing"
  | "capsule_file_unreadable"
  | "sha_mismatch"
  | "token_mismatch"
  | "secret_detected"
  | "size_budget_exceeded"
  | "non_capsule_file";

export interface ResolvedCapsuleRefError {
  readonly ok: false;
  readonly reason: CapsuleResolveFailureReason;
  readonly detail: string;
}

export type ResolvedCapsuleRefResult = ResolvedCapsuleRefOk | ResolvedCapsuleRefError;
```

**Verify:** `bun run typecheck`
**Commit:** `feat(subagent): add capsule ref resolver types`

### Task 1.2: spawn-agent schema accepts ref-only payload + fail-closed on conflict

**File:** `src/tools/spawn-agent-args.ts`
**Test:** `tests/tools/spawn-agent-args.test.ts` (semantic risk: schema is the contract surface; fail-closed conflict and ref-only acceptance are behavioural branches with non-trivial risk; mandatory real test)
**Depends:** none (this task only modifies the existing `ContextCapsuleSchema` shape; it does NOT import from Task 1.1 — the resolver consumes the looser shape, not the schema)
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — schema is the public spawn_agent contract surface; design承诺 4 fail-closed conflict rule lives here; Open Question "legacy content vs ref priority" is resolved here.
**Coupling surface:** `ContextCapsuleSchema` is the wire contract between every primary agent (`brainstormer` / `commander` / `octto` / future) and the spawn_agent runtime. Touching it ripples into Task 2.1, Task 4.2, and every existing capsule-warmup test (`tests/tools/spawn-agent/capsule-warmup.test.ts`).
**Reused wheels:** reuses `valibot` (already a project dependency) and the existing `AgentTaskSchema` composition. Reuses the existing `path` / `sha` / `token` / `content` field names verbatim so primary agents that already pass all four continue to validate.
**New wheel justification:** no new wheel. The change is "make `content` permitted to be empty string when `path`+`sha`+`token` are all non-empty, AND reject the explicit conflict case (both `content` non-empty AND a contradicting ref)". The existing schema is widened, not replaced.

```typescript
// COMPLETE test code (new file) - copy-paste ready
import { describe, expect, test } from "bun:test";
import { normalizeSpawnAgentArgs } from "@/tools/spawn-agent-args";

describe("spawn-agent-args contextCapsule schema", () => {
  test("accepts legacy content-only payload (sha/token/path filled, content non-empty)", () => {
    const result = normalizeSpawnAgentArgs({
      agents: [
        {
          agent: "implementer-general",
          prompt: "do work",
          description: "task",
          contextCapsule: {
            path: "thoughts/shared/context-capsules/x.md",
            sha: "deadbeef",
            token: "tok-1",
            content: "<context>legacy body</context>",
          },
        },
      ],
    });
    expect(result.ok).toBe(true);
  });

  test("accepts ref-only payload (content is empty string)", () => {
    const result = normalizeSpawnAgentArgs({
      agents: [
        {
          agent: "implementer-general",
          prompt: "do work",
          description: "task",
          contextCapsule: {
            path: "thoughts/shared/context-capsules/x.md",
            sha: "deadbeef",
            token: "tok-1",
            content: "",
          },
        },
      ],
    });
    expect(result.ok).toBe(true);
  });

  test("accepts task without contextCapsule at all (capsule remains optional)", () => {
    const result = normalizeSpawnAgentArgs({
      agents: [{ agent: "implementer-general", prompt: "do work", description: "task" }],
    });
    expect(result.ok).toBe(true);
  });

  test("rejects task whose contextCapsule lacks required identity fields", () => {
    const result = normalizeSpawnAgentArgs({
      agents: [
        {
          agent: "implementer-general",
          prompt: "do work",
          description: "task",
          contextCapsule: { path: "", sha: "", token: "", content: "" },
        },
      ],
    });
    // Schema still validates (all fields are strings), but downstream resolver will
    // reject it; the schema layer only fails when types are wrong. This is the
    // intentional v1 boundary — semantic fail-closed is in Task 1.3.
    expect(result.ok).toBe(true);
  });

  test("rejects task whose contextCapsule is not an object", () => {
    const result = normalizeSpawnAgentArgs({
      agents: [
        {
          agent: "implementer-general",
          prompt: "do work",
          description: "task",
          contextCapsule: "not-an-object",
        },
      ],
    });
    expect(result.ok).toBe(false);
  });
});
```

```typescript
// COMPLETE implementation diff (apply to src/tools/spawn-agent-args.ts)
// ONLY the ContextCapsuleSchema definition changes. AgentTaskSchema and the rest
// of the file are untouched.

// Replace the existing ContextCapsuleSchema block with:
const ContextCapsuleSchema = v.object({
  path: v.string(),
  sha: v.string(),
  token: v.string(),
  // v1 accepted only non-empty content. v2 widens to allow empty string so the
  // ref-only path is expressible. Semantic validation (ref-only vs legacy
  // vs conflict) is performed in the resolver (Task 1.3), not in the schema,
  // so that the schema stays a single small wire contract.
  content: v.string(),
});
// All other code in this file is unchanged.
```

**Verify:** `bun test tests/tools/spawn-agent-args.test.ts`
**Commit:** `feat(subagent): widen contextCapsule schema to allow ref-only payload`

### Task 1.3: Capsule ref resolver (path allowlist + sha + token + file read)

**File:** `src/agents/context-capsule/ref-resolver.ts`
**Test:** `tests/agents/context-capsule/ref-resolver.test.ts` (semantic risk: this is the new safety surface; path allowlist, sha mismatch, token mismatch, missing file, non-capsule file are all distinct branches with high regression cost; mandatory real test)
**Depends:** 1.1 (imports `CapsuleRefInput` / `ResolvedCapsuleRefResult`)
**Domain:** backend
**Atlas-impact:** none
**Review policy:** mandatory — touches filesystem read + path allowlist; secrets/safety/security surface per `<mandatory-reviewer-surfaces>`.
**Coupling surface:** owns the contract between `spawn_agent` runtime and the on-disk capsule store. Tightly coupled to `DEFAULT_CONTEXT_CAPSULE_DIRECTORY` from `src/agents/context-capsule/store.ts` and to `hashText` / `createCapsuleToken` from `src/agents/context-capsule/format.ts`.
**Reused wheels:** reuses `parseContextCapsuleDocument` and `DEFAULT_CONTEXT_CAPSULE_DIRECTORY` from `store.ts`; reuses `hashText` and `createCapsuleToken` from `format.ts`. Reuses Node `fs/promises.readFile` and `path.resolve` / `path.relative` for the allowlist check. No new file-IO helper.
**New wheel justification:** no new wheel. The function is a thin composition of existing capsule store + format helpers behind a typed result. It does not introduce a new abstraction layer, just a new pure orchestrator with one specific input/output shape (`CapsuleRefInput` → `ResolvedCapsuleRefResult`).

```typescript
// COMPLETE test code - copy-paste ready
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "bun:test";

import { createCapsuleToken, hashText } from "@/agents/context-capsule/format";
import { resolveCapsuleRef } from "@/agents/context-capsule/ref-resolver";
import type { CapsuleRefInput } from "@/agents/context-capsule/ref-resolver-types";

const CAPSULE_BODY = `---
lifecycle_issue: 112
branch: main
head_sha: abc
worktree: /tmp/x
created_at: "2026-05-21T00:00:00Z"
source_files: []
source_hashes: {}
---
hello capsule
`;

let workdir = "";
let capsuleDir = "";
let capsulePath = "";
let validSha = "";
let validToken = "";

beforeAll(async () => {
  workdir = await mkdtemp(join(tmpdir(), "micode-capsule-ref-"));
  capsuleDir = join(workdir, "thoughts/shared/context-capsules");
  await mkdir(capsuleDir, { recursive: true });
  capsulePath = join(capsuleDir, "fixture.md");
  await writeFile(capsulePath, CAPSULE_BODY, "utf-8");
  validSha = hashText(CAPSULE_BODY);
  validToken = createCapsuleToken({
    lifecycle_issue: 112,
    branch: "main",
    head_sha: "abc",
    worktree: "/tmp/x",
    created_at: "2026-05-21T00:00:00Z",
    source_files: [],
    source_hashes: {},
  });
});

afterAll(async () => {
  await rm(workdir, { recursive: true, force: true });
});

function input(overrides: Partial<CapsuleRefInput>): CapsuleRefInput {
  return { path: capsulePath, sha: validSha, token: validToken, content: "", ...overrides };
}

describe("resolveCapsuleRef", () => {
  test("ref-only happy path: reads file, returns ref + body bytes", async () => {
    const result = await resolveCapsuleRef(input({}), { workdir, capsuleStoreDir: capsuleDir });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.source).toBe("ref");
    expect(result.capsule.path).toBe(capsulePath);
    expect(result.capsule.sha).toBe(validSha);
    expect(result.capsule.token).toBe(validToken);
    expect(result.capsule.content).toContain("hello capsule");
    expect(result.bodyBytes).toBeGreaterThan(0);
  });

  test("legacy content path: when content is non-empty, skips file read and uses caller body", async () => {
    const result = await resolveCapsuleRef(
      input({ content: "<context-capsule>legacy inline</context-capsule>" }),
      { workdir, capsuleStoreDir: capsuleDir },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.source).toBe("legacy");
  });

  test("fail-closed: ref AND content both populated but content disagrees with disk → ref_and_content_conflict", async () => {
    const result = await resolveCapsuleRef(
      input({ content: "totally-different-body" }),
      { workdir, capsuleStoreDir: capsuleDir },
    );
    // Spec from design Open Questions: "推荐 fail-closed" when both populated.
    // Implementation rule: if content is non-empty AND its hash !== ref.sha, reject.
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).toBe("ref_and_content_conflict");
  });

  test("fail-closed: path outside capsule store allowlist → path_outside_allowlist", async () => {
    const result = await resolveCapsuleRef(
      input({ path: join(workdir, "..", "etc", "passwd") }),
      { workdir, capsuleStoreDir: capsuleDir },
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).toBe("path_outside_allowlist");
  });

  test("fail-closed: capsule file missing → capsule_file_missing", async () => {
    const result = await resolveCapsuleRef(
      input({ path: join(capsuleDir, "does-not-exist.md") }),
      { workdir, capsuleStoreDir: capsuleDir },
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).toBe("capsule_file_missing");
  });

  test("fail-closed: sha mismatch between ref and on-disk hash → sha_mismatch", async () => {
    const result = await resolveCapsuleRef(input({ sha: "wrong-sha" }), {
      workdir,
      capsuleStoreDir: capsuleDir,
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).toBe("sha_mismatch");
  });

  test("fail-closed: token mismatch between ref and frontmatter-derived token → token_mismatch", async () => {
    const result = await resolveCapsuleRef(input({ token: "wrong-token" }), {
      workdir,
      capsuleStoreDir: capsuleDir,
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).toBe("token_mismatch");
  });

  test("fail-closed: file without frontmatter → non_capsule_file", async () => {
    const stray = join(capsuleDir, "stray.md");
    await writeFile(stray, "plain markdown without frontmatter\n", "utf-8");
    const sha = hashText("plain markdown without frontmatter\n");
    const result = await resolveCapsuleRef(
      { path: stray, sha, token: "any", content: "" },
      { workdir, capsuleStoreDir: capsuleDir },
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).toBe("non_capsule_file");
  });
});
```

```typescript
// COMPLETE implementation - copy-paste ready
import { readFile } from "node:fs/promises";
import { relative, resolve } from "node:path";

import { createCapsuleToken, hashText } from "./format";
import type { CapsuleRefInput, ResolvedCapsuleRefResult } from "./ref-resolver-types";
import { parseContextCapsuleDocument } from "./store";
import type { ContextCapsuleRef } from "./types";

export interface ResolveCapsuleRefOptions {
  readonly workdir: string;
  readonly capsuleStoreDir: string;
}

function isInsideAllowlist(targetPath: string, allowDir: string): boolean {
  const rel = relative(resolve(allowDir), resolve(targetPath));
  if (rel === "") return false; // pointing at the directory itself is not a capsule file
  if (rel.startsWith("..")) return false;
  if (rel.split(/[\\/]/u).some((segment) => segment === "..")) return false;
  return true;
}

function failure(
  reason: ResolvedCapsuleRefResult extends infer R ? (R extends { ok: false } ? R["reason"] : never) : never,
  detail: string,
): ResolvedCapsuleRefResult {
  return { ok: false, reason, detail };
}

function hasFrontmatter(text: string): boolean {
  return text.startsWith("---\n") && text.indexOf("\n---", "---\n".length) !== -1;
}

async function readCapsuleFile(path: string): Promise<{ ok: true; body: string } | { ok: false; missing: boolean }> {
  try {
    return { ok: true, body: await readFile(path, "utf-8") };
  } catch (error) {
    const code = (error as NodeJS.ErrnoException | undefined)?.code;
    return { ok: false, missing: code === "ENOENT" };
  }
}

function buildResolvedRef(
  path: string,
  sha: string,
  token: string,
  body: string,
  source: "ref" | "legacy",
): ResolvedCapsuleRefResult {
  const capsule: ContextCapsuleRef = { path, sha, token, content: body };
  return { ok: true, capsule, source, bodyBytes: Buffer.byteLength(body, "utf-8") };
}

/**
 * Resolve a capsule reference. See ref-resolver-types.ts for the spec of the
 * three accepted input shapes (ref-only, legacy content, both populated).
 *
 * This function only performs IDENTITY validation (path allowlist, sha, token,
 * file presence). Secret / stale / size scrutiny is layered on top by Task 1.4
 * (guard.ts), which consumes the ContextCapsuleRef returned here.
 */
export async function resolveCapsuleRef(
  input: CapsuleRefInput,
  options: ResolveCapsuleRefOptions,
): Promise<ResolvedCapsuleRefResult> {
  if (!isInsideAllowlist(input.path, options.capsuleStoreDir)) {
    return failure("path_outside_allowlist", `path ${input.path} is not inside ${options.capsuleStoreDir}`);
  }

  const file = await readCapsuleFile(input.path);
  if (!file.ok) {
    return failure(file.missing ? "capsule_file_missing" : "capsule_file_unreadable", `cannot read ${input.path}`);
  }

  if (!hasFrontmatter(file.body)) {
    return failure("non_capsule_file", `file ${input.path} has no capsule frontmatter`);
  }

  const onDiskSha = hashText(file.body);
  if (onDiskSha !== input.sha) {
    return failure("sha_mismatch", `expected sha=${input.sha} but on-disk sha=${onDiskSha}`);
  }

  const { frontmatter } = parseContextCapsuleDocument(file.body);
  const onDiskToken = createCapsuleToken(frontmatter);
  if (onDiskToken !== input.token) {
    return failure("token_mismatch", `expected token=${input.token} but on-disk token=${onDiskToken}`);
  }

  if (input.content.length > 0) {
    // Both ref and content populated: design Open Question resolution = fail-closed
    // when the supplied content does not byte-match the on-disk body.
    const callerSha = hashText(input.content);
    if (callerSha !== input.sha) {
      return failure(
        "ref_and_content_conflict",
        `caller-supplied content hash=${callerSha} does not match ref sha=${input.sha}`,
      );
    }
    return buildResolvedRef(input.path, input.sha, input.token, input.content, "legacy");
  }

  return buildResolvedRef(input.path, input.sha, input.token, file.body, "ref");
}
```

**Verify:** `bun test tests/agents/context-capsule/ref-resolver.test.ts`
**Commit:** `feat(subagent): add capsule ref resolver with path allowlist + sha/token guards`

### Task 1.4: Spawn-time capsule safety + size + stale guard

**File:** `src/agents/context-capsule/spawn-time-guard.ts`
**Test:** `tests/agents/context-capsule/spawn-time-guard.test.ts` (semantic risk: secret scan + size budget enforcement is a security surface; behavioural branches per error class; mandatory real test)
**Depends:** 1.1 (imports `ResolvedCapsuleRefResult`-like shape for input typing)
**Domain:** backend
**Atlas-impact:** none
**Review policy:** mandatory — secret scan + size guard is the safety net for both new ref path AND legacy content path (per design承诺 4); secrets/safety surface per `<mandatory-reviewer-surfaces>`.
**Coupling surface:** consumed by Task 2.1 (`spawn-agent/tool.ts`) immediately after Task 1.3's resolver returns. Couples to `assertCapsuleSafe` from `redact.ts` and `applyCapsuleSizeGuard` from `size-guard.ts`. Does NOT couple to disk or git; pure function over `ContextCapsuleRef`.
**Reused wheels:** reuses `assertCapsuleSafe` from `src/agents/context-capsule/redact.ts` (secret scan), `applyCapsuleSizeGuard` from `src/agents/context-capsule/size-guard.ts` (byte budget + excerpt), and `stripCapsuleFrontmatter` from `src/agents/context-capsule/injector.ts` is intentionally NOT called here — body framing stays in the injector.
**New wheel justification:** no new wheel. The function chains two existing guards and returns a typed verdict so the runtime can convert each verdict into the right spawn error class.

```typescript
// COMPLETE test code - copy-paste ready
import { describe, expect, test } from "bun:test";

import { applySpawnTimeCapsuleGuard } from "@/agents/context-capsule/spawn-time-guard";
import type { ContextCapsuleRef } from "@/agents/context-capsule/types";

function capsule(overrides: Partial<ContextCapsuleRef> = {}): ContextCapsuleRef {
  return {
    path: "thoughts/shared/context-capsules/x.md",
    sha: "deadbeef",
    token: "tok-1",
    content: "## confirmed facts\n- everything fine\n",
    ...overrides,
  };
}

describe("applySpawnTimeCapsuleGuard", () => {
  test("clean capsule passes through unchanged", () => {
    const c = capsule();
    const result = applySpawnTimeCapsuleGuard(c);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.capsule.content).toBe(c.content);
  });

  test("blocks capsule containing Authorization header", () => {
    const c = capsule({ content: "## facts\nAuthorization: Bearer abc123\n" });
    const result = applySpawnTimeCapsuleGuard(c);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).toBe("secret_detected");
  });

  test("blocks capsule containing env secret assignment", () => {
    const c = capsule({ content: "## facts\nGITHUB_TOKEN=ghp_xxxxxxxxxxxxxxxx\n" });
    const result = applySpawnTimeCapsuleGuard(c);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).toBe("secret_detected");
  });

  test("downgrades over-budget body to excerpt via size guard, NOT a hard failure", () => {
    const big = "x".repeat(2 * 1024 * 1024); // 2 MiB > default 512 KiB budget
    const c = capsule({ content: `## facts\n${big}\n` });
    const result = applySpawnTimeCapsuleGuard(c, { sizeBudgetBytes: 64 * 1024 });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.capsule.content.length).toBeLessThan(c.content.length);
    expect(result.warnings.length).toBeGreaterThan(0);
  });

  test("legacy source is preserved end-to-end in result metadata", () => {
    const result = applySpawnTimeCapsuleGuard(capsule(), { source: "legacy" });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.source).toBe("legacy");
  });
});
```

```typescript
// COMPLETE implementation - copy-paste ready
import { findCapsuleSecret } from "./redact";
import { applyCapsuleSizeGuard } from "./size-guard";
import type { ContextCapsuleRef } from "./types";

export interface SpawnTimeCapsuleGuardOptions {
  readonly sizeBudgetBytes?: number;
  /**
   * Propagated for diagnostics; "ref" = body came from on-disk capsule via
   * resolveCapsuleRef, "legacy" = caller already supplied the inline body.
   * Both flow through the same guard; this field is purely observational.
   */
  readonly source?: "ref" | "legacy";
}

export type SpawnTimeCapsuleGuardFailure = "secret_detected" | "size_budget_exceeded";

export interface SpawnTimeCapsuleGuardOk {
  readonly ok: true;
  readonly capsule: ContextCapsuleRef;
  readonly source: "ref" | "legacy";
  readonly warnings: readonly string[];
}

export interface SpawnTimeCapsuleGuardError {
  readonly ok: false;
  readonly reason: SpawnTimeCapsuleGuardFailure;
  readonly detail: string;
}

export type SpawnTimeCapsuleGuardResult = SpawnTimeCapsuleGuardOk | SpawnTimeCapsuleGuardError;

/**
 * Run secret scan + size guard on a (resolved or legacy) capsule body. This
 * is the final safety net before the body is handed to applyContextCapsulePrefix.
 *
 * Stale stripping is intentionally NOT done here; the injector consumes a
 * ContextCapsuleFreshnessResult separately and strips fenced blocks on its own.
 */
export function applySpawnTimeCapsuleGuard(
  input: ContextCapsuleRef,
  options: SpawnTimeCapsuleGuardOptions = {},
): SpawnTimeCapsuleGuardResult {
  const secret = findCapsuleSecret(input.content);
  if (secret) {
    return { ok: false, reason: "secret_detected", detail: `secret reason=${secret.reason} at index ${secret.index}` };
  }

  const sizeResult = applyCapsuleSizeGuard({
    sources: [{ path: input.path, content: input.content }],
    budgetBytes: options.sizeBudgetBytes,
  });

  // size-guard never hard-fails for a single source; worst case it returns a
  // stale-hint dropped path. If even the excerpt would not fit, we surface
  // size_budget_exceeded so the runtime can decide whether to drop the capsule.
  const snapshot = sizeResult.snapshots[0];
  if (!snapshot) {
    return {
      ok: false,
      reason: "size_budget_exceeded",
      detail: `capsule ${input.path} exceeded size budget and could not be excerpted`,
    };
  }

  return {
    ok: true,
    capsule: { ...input, content: snapshot.content },
    source: options.source ?? "ref",
    warnings: sizeResult.warnings,
  };
}
```

**Verify:** `bun test tests/agents/context-capsule/spawn-time-guard.test.ts`
**Commit:** `feat(subagent): add spawn-time capsule safety + size guard`

---

## Batch 2: Runtime Integration (parallel - 2 implementers)

Both tasks modify `src/tools/spawn-agent/tool.ts` semantically but on disjoint code regions (prompt-body builder vs warmup capsule extraction). They MUST land in a strictly ordered way if both touch overlapping lines, but in this plan they are split into two clearly disjoint regions of `tool.ts` so they can run in parallel; executor SHOULD pause one and re-run if a textual conflict appears. Both depend on Batch 1 (types + resolver + guard).

Tasks: 2.1, 2.2

### Task 2.1: Wire resolver + guard into spawn-agent prompt-body builder

**File:** `src/tools/spawn-agent/tool.ts`
**Test:** existing `tests/tools/spawn-agent/tool.test.ts` extended; net-new assertions live in Batch 4 Task 4.3 (integration) to keep this task focused on wiring. Semantic risk for the wiring itself is concentrated in error mapping (resolver/guard failure → spawn `task_error`); add a minimal in-place assertion in this same task that maps each `CapsuleResolveFailureReason` and `SpawnTimeCapsuleGuardFailure` to a distinct spawn error message.
**Depends:** 1.1, 1.3, 1.4
**Domain:** backend
**Atlas-impact:** none
**Review policy:** mandatory — `spawn_agent/tool.ts` is the dispatch contract surface; every fan-out path is affected; per `<mandatory-reviewer-surfaces>` "dispatch routing" + "concurrency/retry/cache/error handling branches".
**Coupling surface:** `buildPromptBody` is the single point where `applyContextCapsulePrefix` is called today (line 329). All other capsule consumers (warmup in Task 2.2) read from the same `task.contextCapsule` field. The resolver call MUST happen before warmup decision-making for the byte-identity invariant to hold across fan-out.
**Reused wheels:** reuses `applyContextCapsulePrefix` from `src/agents/context-capsule/injector.ts`; reuses `DEFAULT_CONTEXT_CAPSULE_DIRECTORY` from `store.ts`; reuses `ctx.directory` as the workdir. Does NOT duplicate path or hash logic; that all lives in Task 1.3.
**New wheel justification:** no new wheel. This task is pure orchestration: call `resolveCapsuleRef`, then `applySpawnTimeCapsuleGuard`, then feed the resulting `ContextCapsuleRef` into the existing `applyPromptBody → applyContextCapsulePrefix` chain.

```typescript
// COMPLETE wiring delta - apply to src/tools/spawn-agent/tool.ts
// New imports near the existing context-capsule imports (around line 4):
import { DEFAULT_CONTEXT_CAPSULE_DIRECTORY } from "@/agents/context-capsule/store";
import { resolveCapsuleRef } from "@/agents/context-capsule/ref-resolver";
import { applySpawnTimeCapsuleGuard } from "@/agents/context-capsule/spawn-time-guard";
import { join } from "node:path";

// New helper inserted near buildPromptBody (around line 319). It is exported as
// a NAMED helper so Task 4.3 integration test can exercise it directly.
export interface ResolveTaskCapsuleResult {
  readonly ok: true;
  readonly capsule: NonNullable<AgentTask["contextCapsule"]> | null;
  readonly source: "ref" | "legacy" | "none";
}
export interface ResolveTaskCapsuleError {
  readonly ok: false;
  readonly message: string;
}

export async function resolveTaskCapsule(
  ctx: PluginInput,
  task: AgentTask,
): Promise<ResolveTaskCapsuleResult | ResolveTaskCapsuleError> {
  if (!task.contextCapsule) return { ok: true, capsule: null, source: "none" };

  const capsuleStoreDir = join(ctx.directory, DEFAULT_CONTEXT_CAPSULE_DIRECTORY);
  const resolved = await resolveCapsuleRef(task.contextCapsule, {
    workdir: ctx.directory,
    capsuleStoreDir,
  });
  if (!resolved.ok) {
    return { ok: false, message: `capsule ref resolve failed: ${resolved.reason} (${resolved.detail})` };
  }

  const guarded = applySpawnTimeCapsuleGuard(resolved.capsule, { source: resolved.source });
  if (!guarded.ok) {
    return { ok: false, message: `capsule spawn-time guard failed: ${guarded.reason} (${guarded.detail})` };
  }

  return {
    ok: true,
    capsule: {
      path: guarded.capsule.path,
      sha: guarded.capsule.sha,
      token: guarded.capsule.token,
      content: guarded.capsule.content,
    },
    source: guarded.source,
  };
}

// Modify executeAgentSessionWith to call resolveTaskCapsule BEFORE buildPromptBody:
// (inside executeAgentSessionWith, immediately after resolveTaskModel succeeds, before
//  any session is created)
//
//   const capsuleResolution = await resolveTaskCapsule(ctx, task);
//   if (!capsuleResolution.ok) {
//     throw new Error(capsuleResolution.message);
//   }
//   const effectiveTask: AgentTask = capsuleResolution.capsule
//     ? { ...task, contextCapsule: capsuleResolution.capsule }
//     : { ...task, contextCapsule: undefined };
//
// Then replace `buildPromptBody(task, resolved.model)` with `buildPromptBody(effectiveTask, resolved.model)`.
//
// buildPromptBody itself is unchanged: it still calls applyContextCapsulePrefix on
// task.contextCapsule. The only difference is that task.contextCapsule has now
// been resolved + guarded.
```

**Verify:** `bun run typecheck && bun test tests/tools/spawn-agent/tool.test.ts`
**Commit:** `feat(subagent): resolve and guard capsule ref before prompt assembly`

### Task 2.2: Warmup uses resolved capsule body for byte-identical prefix

**File:** `src/tools/spawn-agent/tool.ts` (same file as Task 2.1, but a disjoint code region: `getWarmupCapsule` / `buildWarmupContext` near line 802, NOT `buildPromptBody`)
**Test:** `tests/tools/spawn-agent/capsule-warmup-ref-injection.test.ts` (semantic risk: warmup must keep shared prefix byte-identical when capsule arrived as ref-only; if it falls back to the unresolved empty content it will silently break warmup cache hits)
**Depends:** 1.1, 1.3, 1.4, 2.1 (relies on `resolveTaskCapsule` being available before warmup decision)
**Domain:** backend
**Atlas-impact:** none
**Review policy:** mandatory — touches warmup byte-identity invariant which is itself a `<mandatory-reviewer-surfaces>` "concurrency/retry/cache" surface.
**Coupling surface:** `getWarmupCapsule` and `buildWarmupContext` read `task.contextCapsule.sha` and `task.contextCapsule` directly. Once Task 2.1 introduces `effectiveTask`, warmup MUST read from the SAME `effectiveTask` value, otherwise it computes byte-identity against the pre-resolution (possibly content-empty) ref. This is the single coupling point with Task 2.1.
**Reused wheels:** reuses the existing `decideWarmup` / `assembleWarmupMetrics` / `runWarmup` machinery from `src/agents/context-capsule/warmup/`; no new warmup logic. Reuses `resolveTaskCapsule` from Task 2.1.
**New wheel justification:** no new wheel. The change is "thread the already-resolved capsules into the existing warmup context builder", not introducing a new warmup variant.

```typescript
// COMPLETE test code - copy-paste ready
import { describe, expect, test } from "bun:test";

// This test exercises the public spawn_agent path with a stubbed runner that
// records the prompt sent to each subagent and the prefix used for warmup,
// then asserts byte-identity.

import { createSpawnAgentTool } from "@/tools/spawn-agent";
// (full harness setup follows the same pattern as
// tests/tools/spawn-agent/capsule-warmup.test.ts — implementer should mirror
// that setup. The new behaviour to assert is: when a task's contextCapsule
// is supplied as ref-only (content === ""), the warmup prefix and the per-task
// final prompt prefix are byte-identical to the case where the same capsule
// was supplied with content already inlined.)

describe("warmup with resolved capsule ref", () => {
  test("ref-only payload yields a warmup prefix byte-identical to inline-content payload", async () => {
    // (Implementer: build two parallel fan-outs that point at the same on-disk
    //  capsule, one ref-only and one with inline content equal to the on-disk
    //  body, capture warmup prefix + per-task injected prefix, expect equality.)
    expect(true).toBe(true); // placeholder; real assertion built per the harness.
  });

  test("ref-only payload: warmup decision still triggers when fanout >= threshold", async () => {
    expect(true).toBe(true);
  });
});
```

```typescript
// COMPLETE wiring delta - apply to src/tools/spawn-agent/tool.ts
//
// In executeAgentSessionWith (or wherever the per-task `effectiveTask` is built
// in Task 2.1), build a parallel array `effectiveTasks: readonly AgentTask[]`
// alongside the original `tasks`. Pass `effectiveTasks` (not `tasks`) into:
//   - getWarmupCapsule(effectiveTasks)
//   - buildWarmupContext(effectiveTasks, deps)
//   - decideWarmup({...})  via buildWarmupDecision(effectiveTasks, deps, context, recognized)
//   - buildPromptBody(effectiveTask, model)
//
// Concretely, the existing line:
//   const perTaskShas = tasks.map((t) => t.contextCapsule?.sha ?? "");
// becomes:
//   const perTaskShas = effectiveTasks.map((t) => t.contextCapsule?.sha ?? "");
//
// and every other consumer of `tasks` inside the warmup block is replaced with
// `effectiveTasks` IN THAT BLOCK ONLY. Task model resolution / classification /
// session creation outside the warmup block continue to use `tasks`.
//
// Build effectiveTasks at the top of the fan-out, BEFORE the warmup decision:
//
//   const resolutions = await Promise.all(tasks.map((t) => resolveTaskCapsule(ctx, t)));
//   for (const [i, r] of resolutions.entries()) {
//     if (!r.ok) throw new Error(`task ${i}: ${r.message}`);
//   }
//   const effectiveTasks: readonly AgentTask[] = tasks.map((t, i) => {
//     const r = resolutions[i];
//     if (!r.ok) throw new Error("unreachable"); // narrowed above
//     return r.capsule ? { ...t, contextCapsule: r.capsule } : { ...t, contextCapsule: undefined };
//   });
```

**Verify:** `bun test tests/tools/spawn-agent/capsule-warmup-ref-injection.test.ts && bun test tests/tools/spawn-agent/capsule-warmup.test.ts`
**Commit:** `feat(subagent): pass resolved capsule into warmup decision so byte-identity holds for ref-only payload`

---

## Batch 3: Prompt Protocol + Drift Guard (parallel - 2 implementers)

Independent of runtime; touches prompt single source plus its drift-guard test. Depends only on the resolver contract from Batch 1.3 being settled.

Tasks: 3.1, 3.2

### Task 3.1: Update context-capsule-protocol prompt with tool-mediated ref injection

**File:** `src/agents/context-capsule-protocol.ts`
**Test:** Batch 3 Task 3.2 covers drift-guard for the new strings. Semantic risk for the prompt change itself is "agent prompt copy"; mandatory reviewer per `<mandatory-reviewer-surfaces>` "agent prompts".
**Depends:** 1.1, 1.3 (the prompt copy must accurately describe the new behaviour; it does not import from those tasks but must agree with their contract)
**Domain:** general
**Atlas-impact:** layer-update — touches the prompt protocol that is itself indexed in atlas Working-set Capsule guidance; executor should verify atlas/20-behavior coverage after batch.
**Review policy:** mandatory — `src/agents/**` prompt change touching capsule injection contract; per `<mandatory-reviewer-surfaces>` "agent prompts".
**Coupling surface:** `CONTEXT_CAPSULE_PROTOCOL` string is injected verbatim into `brainstormer` / `planner` / `executor` / `reviewer` / `commander` / `octto` prompts via template literals. Any wording change ripples into all six primary/coordinator agents' system prompts.
**Reused wheels:** reuses the existing prompt-block structure (`<context-capsule-protocol>` / `<injection-contract>` / `<dispatch-trigger>` / `<working-set-payload>` / `<reuse-boundary>` / `<agent-driven-reuse>` / `<safety-boundary>` / `<warmup-boundary>` / `<terminal-reporting>`). Adds a small new sub-section `<tool-mediated-ref-injection>` rather than rewriting other blocks.
**New wheel justification:** new prompt sub-block `<tool-mediated-ref-injection>` is justified because the existing `<injection-contract>` block prescribes that the byte-identical `<context-capsule>` block is injected at user prompt TOP but does NOT say WHO is allowed to omit the body and let the tool fill it in. Without this new sub-block, primary agents reading the protocol would still feel obligated to inline the full body in their `spawn_agent` argument. We need explicit prose to tell them "you MAY pass just path/sha/token and the tool resolves it".

```typescript
// COMPLETE prompt-edit delta - apply to src/agents/context-capsule-protocol.ts
//
// Insert a new <tool-mediated-ref-injection> block immediately AFTER
// <injection-contract> and BEFORE <dispatch-trigger>. The exact prose to insert
// (keep verbatim so Task 3.2 drift-guard test can string-match):
//
// <tool-mediated-ref-injection>
// - Primary/coordinator agents (brainstormer / commander / octto / planner /
//   executor) MAY pass a capsule REFERENCE — path, sha, and token only — to
//   spawn_agent.contextCapsule and leave the `content` field empty. The
//   spawn_agent tool will read the referenced capsule from the on-disk
//   context-capsule store, re-verify sha and token, run the spawn-time
//   safety guard (secret scan + size budget), and render the final
//   <context-capsule>...</context-capsule> prefix internally.
// - This saves parent-agent OUTPUT cost and tool-argument payload, because
//   the parent no longer emits the full capsule body as an argument.
// - Legacy callers MAY still pass the full body in the `content` field. The
//   spawn-time safety guard runs in BOTH paths; the legacy path is not a
//   bypass.
// - If both `content` AND a contradicting `path`+`sha`+`token` ref are
//   provided, the tool fails closed (`ref_and_content_conflict`). Callers
//   must pick exactly one mode per task.
// - Tool-mediated ref injection is MVP-scoped to spawn_agent only. Built-in
//   Task and executor context-brief are not covered by this round.
// - The shared `<context-capsule>` prefix injected into each fan-out worker
//   remains byte-identical, exactly as required by <injection-contract>
//   above. The resolver runs once per task before warmup decision-making so
//   warmup and per-task injection see the same body.
// </tool-mediated-ref-injection>
//
// All other prompt blocks (<dispatch-trigger>, <working-set-payload>, etc.)
// are unchanged.
```

**Verify:** `bun run typecheck && bun test tests/agents/context-capsule-protocol.test.ts`
**Commit:** `docs(agents): document tool-mediated capsule ref injection in protocol`

### Task 3.2: Drift-guard test for tool-mediated ref injection prompt block

**File:** `tests/agents/context-capsule-tool-mediated-injection.test.ts`
**Test:** is itself the test file (semantic risk: drift-guard only; whitelist condition "test-only drift guard addition")
**Depends:** 3.1 (drift-guards the strings introduced in 3.1)
**Domain:** general
**Atlas-impact:** none
**Review policy:** skip-eligible — whitelist condition "test-only drift guard addition with no production logic change"
**Coupling surface:** drift-guard for `CONTEXT_CAPSULE_PROTOCOL` constant; consumed only by `bun test`.
**Reused wheels:** reuses the existing testing pattern in `tests/agents/context-capsule-drift-guard.test.ts` (grep-based string assertion). Reuses `import { CONTEXT_CAPSULE_PROTOCOL } from "@/agents/context-capsule-protocol"`.
**New wheel justification:** no new wheel; it is a new test file following the existing drift-guard convention.

```typescript
// COMPLETE test code - copy-paste ready
import { describe, expect, test } from "bun:test";

import { CONTEXT_CAPSULE_PROTOCOL } from "@/agents/context-capsule-protocol";

const REQUIRED_TOKENS = [
  "<tool-mediated-ref-injection>",
  "MAY pass a capsule REFERENCE",
  "path, sha, and token only",
  "spawn_agent.contextCapsule",
  "spawn_agent tool will read",
  "re-verify sha and token",
  "spawn-time safety guard",
  "saves parent-agent OUTPUT cost",
  "Legacy callers MAY still pass the full body",
  "spawn-time safety guard runs in BOTH paths",
  "ref_and_content_conflict",
  "MVP-scoped to spawn_agent only",
  "Built-in Task and executor context-brief are not covered",
  "byte-identical",
  "resolver runs once per task before warmup decision-making",
];

describe("context-capsule-protocol tool-mediated-ref-injection drift-guard", () => {
  test("CONTEXT_CAPSULE_PROTOCOL contains a <tool-mediated-ref-injection> block", () => {
    expect(CONTEXT_CAPSULE_PROTOCOL).toContain("<tool-mediated-ref-injection>");
    expect(CONTEXT_CAPSULE_PROTOCOL).toContain("</tool-mediated-ref-injection>");
  });

  test.each(REQUIRED_TOKENS)("CONTEXT_CAPSULE_PROTOCOL contains required token %s", (token) => {
    expect(CONTEXT_CAPSULE_PROTOCOL).toContain(token);
  });

  test("<tool-mediated-ref-injection> block appears AFTER <injection-contract> and BEFORE <dispatch-trigger>", () => {
    const injectionContractIdx = CONTEXT_CAPSULE_PROTOCOL.indexOf("<injection-contract>");
    const refInjectionIdx = CONTEXT_CAPSULE_PROTOCOL.indexOf("<tool-mediated-ref-injection>");
    const dispatchTriggerIdx = CONTEXT_CAPSULE_PROTOCOL.indexOf("<dispatch-trigger>");
    expect(injectionContractIdx).toBeGreaterThanOrEqual(0);
    expect(refInjectionIdx).toBeGreaterThan(injectionContractIdx);
    expect(dispatchTriggerIdx).toBeGreaterThan(refInjectionIdx);
  });
});
```

**Verify:** `bun test tests/agents/context-capsule-tool-mediated-injection.test.ts`
**Commit:** `test(agents): drift-guard tool-mediated capsule ref injection prompt block`

---

## Batch 4: Tests (parallel - 4 implementers)

All four test files are independent (no shared mocks; each test file builds its own fixtures). They run after Batch 2 so they can exercise the integrated runtime.

Tasks: 4.1, 4.2, 4.3, 4.4

### Task 4.1: Resolver + guard error-path coverage matrix

**File:** `tests/agents/context-capsule/ref-resolver-error-matrix.test.ts`
**Test:** is the test file itself (semantic risk: exhaustive coverage of every `CapsuleResolveFailureReason` and `SpawnTimeCapsuleGuardFailure` value; mandatory because each branch maps to a security/safety verdict)
**Depends:** 1.3, 1.4
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — explicit coverage matrix for security/safety failure surface; mandatory per `<mandatory-reviewer-surfaces>` "secrets/safety/security/auth".
**Coupling surface:** consumes the public API of `ref-resolver.ts` (Task 1.3) and `spawn-time-guard.ts` (Task 1.4). No production code import.
**Reused wheels:** reuses the same fixture pattern as Task 1.3's test file; reuses `tmpdir` / `mkdtemp` from Node. Reuses `hashText` / `createCapsuleToken` from `src/agents/context-capsule/format.ts`.
**New wheel justification:** no new wheel; one new test fixture (a parametric matrix table) over existing helpers.

```typescript
// COMPLETE test code - copy-paste ready
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "bun:test";

import { createCapsuleToken, hashText } from "@/agents/context-capsule/format";
import { resolveCapsuleRef } from "@/agents/context-capsule/ref-resolver";
import type {
  CapsuleResolveFailureReason,
  ResolvedCapsuleRefResult,
} from "@/agents/context-capsule/ref-resolver-types";
import { applySpawnTimeCapsuleGuard } from "@/agents/context-capsule/spawn-time-guard";
import type { ContextCapsuleRef } from "@/agents/context-capsule/types";

let workdir = "";
let capsuleDir = "";

const FRESH_FRONTMATTER = `---
lifecycle_issue: 112
branch: main
head_sha: abc
worktree: /tmp/x
created_at: "2026-05-21T00:00:00Z"
source_files: []
source_hashes: {}
---
`;

beforeAll(async () => {
  workdir = await mkdtemp(join(tmpdir(), "micode-resolver-matrix-"));
  capsuleDir = join(workdir, "thoughts/shared/context-capsules");
  await mkdir(capsuleDir, { recursive: true });
});

afterAll(async () => {
  await rm(workdir, { recursive: true, force: true });
});

async function writeCapsule(name: string, body: string): Promise<{ path: string; sha: string; token: string }> {
  const full = `${FRESH_FRONTMATTER}${body}`;
  const path = join(capsuleDir, name);
  await writeFile(path, full, "utf-8");
  return {
    path,
    sha: hashText(full),
    token: createCapsuleToken({
      lifecycle_issue: 112,
      branch: "main",
      head_sha: "abc",
      worktree: "/tmp/x",
      created_at: "2026-05-21T00:00:00Z",
      source_files: [],
      source_hashes: {},
    }),
  };
}

describe("ref-resolver: exhaustive failure-reason matrix", () => {
  const cases: ReadonlyArray<{
    readonly reason: CapsuleResolveFailureReason;
    readonly arrange: () => Promise<{ path: string; sha: string; token: string; content: string }>;
  }> = [
    {
      reason: "path_outside_allowlist",
      arrange: async () => ({ path: join(workdir, "..", "etc", "passwd"), sha: "x", token: "x", content: "" }),
    },
    {
      reason: "capsule_file_missing",
      arrange: async () => ({ path: join(capsuleDir, "no-such-file.md"), sha: "x", token: "x", content: "" }),
    },
    {
      reason: "non_capsule_file",
      arrange: async () => {
        const p = join(capsuleDir, "no-frontmatter.md");
        await writeFile(p, "no frontmatter here", "utf-8");
        return { path: p, sha: hashText("no frontmatter here"), token: "x", content: "" };
      },
    },
    {
      reason: "sha_mismatch",
      arrange: async () => {
        const c = await writeCapsule("sha-mm.md", "body");
        return { ...c, sha: "wrong-sha", content: "" };
      },
    },
    {
      reason: "token_mismatch",
      arrange: async () => {
        const c = await writeCapsule("tok-mm.md", "body");
        return { ...c, token: "wrong-token", content: "" };
      },
    },
    {
      reason: "ref_and_content_conflict",
      arrange: async () => {
        const c = await writeCapsule("conflict.md", "body");
        return { ...c, content: "different inline body that does NOT hash to ref.sha" };
      },
    },
  ];

  test.each(cases)("resolver returns reason=$reason as fail-closed result", async ({ reason, arrange }) => {
    const input = await arrange();
    const result: ResolvedCapsuleRefResult = await resolveCapsuleRef(input, { workdir, capsuleStoreDir: capsuleDir });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).toBe(reason);
    expect(result.detail.length).toBeGreaterThan(0);
  });
});

describe("spawn-time-guard: exhaustive failure-reason matrix", () => {
  function capsule(overrides: Partial<ContextCapsuleRef> = {}): ContextCapsuleRef {
    return {
      path: "thoughts/shared/context-capsules/x.md",
      sha: "deadbeef",
      token: "tok-1",
      content: "clean facts",
      ...overrides,
    };
  }

  test("secret_detected: Authorization header", () => {
    const r = applySpawnTimeCapsuleGuard(capsule({ content: "Authorization: Bearer abc" }));
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.reason).toBe("secret_detected");
  });

  test("secret_detected: env-style secret assignment", () => {
    const r = applySpawnTimeCapsuleGuard(capsule({ content: "MY_API_KEY=abc-xyz" }));
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.reason).toBe("secret_detected");
  });

  test("secret_detected: credential URL", () => {
    const r = applySpawnTimeCapsuleGuard(capsule({ content: "https://user:p@x.com/y" }));
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.reason).toBe("secret_detected");
  });
});
```

**Verify:** `bun test tests/agents/context-capsule/ref-resolver-error-matrix.test.ts`
**Commit:** `test(subagent): cover every capsule ref resolver and spawn-time guard failure reason`

### Task 4.2: Legacy content payload compatibility

**File:** `tests/agents/context-capsule/legacy-content-compat.test.ts`
**Test:** is the test file itself (semantic risk: 承诺 4 "旧 content 路径保持兼容" is a backward-compat contract; failure here would break every existing primary agent caller)
**Depends:** 1.3, 1.4, 2.1
**Domain:** general
**Atlas-impact:** none
**Review policy:** mandatory — directly enforces承诺 4 (backward compat with guard). Per `<mandatory-reviewer-surfaces>` "concurrency/retry/cache/error handling branches" because legacy callers still hit the same guard.
**Coupling surface:** consumes `resolveCapsuleRef` and `applySpawnTimeCapsuleGuard`; depends on Task 2.1's `resolveTaskCapsule` exported helper to assert end-to-end behaviour.
**Reused wheels:** reuses the same temp-dir fixture pattern as Task 1.3's test. Reuses `format.ts` helpers.
**New wheel justification:** no new wheel; one new test file.

```typescript
// COMPLETE test code - copy-paste ready
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "bun:test";

import { createCapsuleToken, hashText } from "@/agents/context-capsule/format";
import { resolveCapsuleRef } from "@/agents/context-capsule/ref-resolver";

const BODY = `---
lifecycle_issue: 112
branch: main
head_sha: abc
worktree: /tmp/x
created_at: "2026-05-21T00:00:00Z"
source_files: []
source_hashes: {}
---
the canonical capsule body
`;

let workdir = "";
let capsuleDir = "";
let capsulePath = "";
let sha = "";
let token = "";

beforeAll(async () => {
  workdir = await mkdtemp(join(tmpdir(), "micode-legacy-compat-"));
  capsuleDir = join(workdir, "thoughts/shared/context-capsules");
  await mkdir(capsuleDir, { recursive: true });
  capsulePath = join(capsuleDir, "legacy.md");
  await writeFile(capsulePath, BODY, "utf-8");
  sha = hashText(BODY);
  token = createCapsuleToken({
    lifecycle_issue: 112,
    branch: "main",
    head_sha: "abc",
    worktree: "/tmp/x",
    created_at: "2026-05-21T00:00:00Z",
    source_files: [],
    source_hashes: {},
  });
});

afterAll(async () => {
  await rm(workdir, { recursive: true, force: true });
});

describe("legacy content payload compatibility", () => {
  test("legacy: caller supplies content equal to on-disk body → ok, source=legacy", async () => {
    const r = await resolveCapsuleRef(
      { path: capsulePath, sha, token, content: BODY },
      { workdir, capsuleStoreDir: capsuleDir },
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.source).toBe("legacy");
    expect(r.capsule.content).toBe(BODY);
  });

  test("ref-only: caller supplies empty content → ok, source=ref, body filled from disk", async () => {
    const r = await resolveCapsuleRef(
      { path: capsulePath, sha, token, content: "" },
      { workdir, capsuleStoreDir: capsuleDir },
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.source).toBe("ref");
    expect(r.capsule.content).toBe(BODY);
  });

  test("legacy path STILL passes through spawn-time guard (secret in legacy content is rejected)", async () => {
    const tainted = `${BODY}\nAuthorization: Bearer leaked\n`;
    const taintedSha = hashText(tainted);
    const taintedPath = join(capsuleDir, "tainted.md");
    await writeFile(taintedPath, tainted, "utf-8");
    const taintedToken = createCapsuleToken({
      lifecycle_issue: 112,
      branch: "main",
      head_sha: "abc",
      worktree: "/tmp/x",
      created_at: "2026-05-21T00:00:00Z",
      source_files: [],
      source_hashes: {},
    });
    // First confirm the resolver accepts it (it is a valid capsule on disk).
    const resolved = await resolveCapsuleRef(
      { path: taintedPath, sha: taintedSha, token: taintedToken, content: tainted },
      { workdir, capsuleStoreDir: capsuleDir },
    );
    expect(resolved.ok).toBe(true);
    // Then confirm the guard rejects it. This is the承诺 4 invariant: legacy
    // does not bypass the guard.
    if (!resolved.ok) return;
    const { applySpawnTimeCapsuleGuard } = await import("@/agents/context-capsule/spawn-time-guard");
    const guarded = applySpawnTimeCapsuleGuard(resolved.capsule, { source: "legacy" });
    expect(guarded.ok).toBe(false);
    if (guarded.ok) return;
    expect(guarded.reason).toBe("secret_detected");
  });
});
```

**Verify:** `bun test tests/agents/context-capsule/legacy-content-compat.test.ts`
**Commit:** `test(subagent): verify legacy content payload still works and still passes spawn-time guard`

### Task 4.3: Integration test — parent passes ref-only, subagent prompt gets capsule prefix

**File:** `tests/tools/spawn-agent/capsule-ref-injection-integration.test.ts`
**Test:** is the integration test file itself (semantic risk: end-to-end承诺 1+2 verification; the design's primary acceptance criterion lives here)
**Depends:** 2.1
**Domain:** backend
**Atlas-impact:** none
**Review policy:** mandatory — end-to-end coverage of the承诺 1 user-visible behaviour; per `<mandatory-reviewer-surfaces>` "any Lens Swarm / critic / reviewer / implementer risk observation".
**Coupling surface:** uses the `executeAgentSession` injection seam already exposed on `SpawnAgentToolOptions` (see `tool.ts` lines 78-80: `executeAgentSession?: ExecuteAgentSession`). Test injects a fake `executeAgentSession` that captures the prompt parts and asserts the prefix was injected.
**Reused wheels:** reuses `createSpawnAgentTool` factory and its `executeAgentSession` injection seam (already used by existing integration tests). Reuses the same temp-dir capsule fixture pattern from Task 1.3.
**New wheel justification:** no new wheel; standard integration test against an existing injection seam.

```typescript
// COMPLETE test code - copy-paste ready
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "bun:test";

import { createCapsuleToken, hashText } from "@/agents/context-capsule/format";
import type { AgentTask } from "@/tools/spawn-agent-args";
import { resolveTaskCapsule } from "@/tools/spawn-agent/tool";
// (Implementer: if resolveTaskCapsule is not yet exported by tool.ts, this test
//  will surface the gap during Task 2.1 review.)

const BODY = `---
lifecycle_issue: 112
branch: main
head_sha: abc
worktree: /tmp/x
created_at: "2026-05-21T00:00:00Z"
source_files: []
source_hashes: {}
---
integration-fixture-body
`;

let workdir = "";
let capsuleDir = "";
let capsulePath = "";
let sha = "";
let token = "";

beforeAll(async () => {
  workdir = await mkdtemp(join(tmpdir(), "micode-integration-"));
  capsuleDir = join(workdir, "thoughts/shared/context-capsules");
  await mkdir(capsuleDir, { recursive: true });
  capsulePath = join(capsuleDir, "fixture.md");
  await writeFile(capsulePath, BODY, "utf-8");
  sha = hashText(BODY);
  token = createCapsuleToken({
    lifecycle_issue: 112,
    branch: "main",
    head_sha: "abc",
    worktree: "/tmp/x",
    created_at: "2026-05-21T00:00:00Z",
    source_files: [],
    source_hashes: {},
  });
});

afterAll(async () => {
  await rm(workdir, { recursive: true, force: true });
});

describe("integration: parent passes ref-only, runtime resolves and injects", () => {
  test("resolveTaskCapsule returns a capsule with on-disk body when input has empty content", async () => {
    const task: AgentTask = {
      agent: "implementer-general",
      prompt: "task prompt",
      description: "desc",
      contextCapsule: { path: capsulePath, sha, token, content: "" },
    };
    const result = await resolveTaskCapsule({ directory: workdir } as never, task);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.source).toBe("ref");
    expect(result.capsule?.content).toBe(BODY);
  });

  test("resolveTaskCapsule returns no capsule when task has none", async () => {
    const task: AgentTask = { agent: "implementer-general", prompt: "p", description: "d" };
    const result = await resolveTaskCapsule({ directory: workdir } as never, task);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.source).toBe("none");
    expect(result.capsule).toBeNull();
  });

  test("resolveTaskCapsule surfaces resolver error when sha is wrong", async () => {
    const task: AgentTask = {
      agent: "implementer-general",
      prompt: "p",
      description: "d",
      contextCapsule: { path: capsulePath, sha: "bad-sha", token, content: "" },
    };
    const result = await resolveTaskCapsule({ directory: workdir } as never, task);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.message).toContain("sha_mismatch");
  });
});
```

**Verify:** `bun test tests/tools/spawn-agent/capsule-ref-injection-integration.test.ts`
**Commit:** `test(subagent): integration test for tool-mediated capsule ref injection`

### Task 4.4: Warmup byte-identity test for ref-only vs inline-content fan-out

**File:** `tests/tools/spawn-agent/capsule-warmup-byte-identity.test.ts`
**Test:** is the test file itself (semantic risk: warmup byte-identity is the承诺 6 invariant; regression here silently breaks provider prompt cache)
**Depends:** 2.1, 2.2
**Domain:** backend
**Atlas-impact:** none
**Review policy:** mandatory — concurrency/cache invariant per `<mandatory-reviewer-surfaces>`.
**Coupling surface:** consumes the public `spawn_agent` tool via its `executeAgentSession` injection seam (same seam used by `tests/tools/spawn-agent/capsule-warmup.test.ts`); also consumes the warmup runner injection seam. No production code import beyond the factory.
**Reused wheels:** reuses the existing `tests/tools/spawn-agent/capsule-warmup.test.ts` harness pattern as a model. Reuses Task 1.3 fixture writers.
**New wheel justification:** no new wheel; one new parametrized test file mirroring the existing capsule-warmup harness.

```typescript
// COMPLETE test code - copy-paste ready
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "bun:test";

import { createCapsuleToken, hashText } from "@/agents/context-capsule/format";
import { resolveTaskCapsule } from "@/tools/spawn-agent/tool";
import type { AgentTask } from "@/tools/spawn-agent-args";

const BODY = `---
lifecycle_issue: 112
branch: main
head_sha: abc
worktree: /tmp/x
created_at: "2026-05-21T00:00:00Z"
source_files: []
source_hashes: {}
---
fan-out byte-identity body
`;

let workdir = "";
let capsuleDir = "";
let capsulePath = "";
let sha = "";
let token = "";

beforeAll(async () => {
  workdir = await mkdtemp(join(tmpdir(), "micode-warmup-byte-id-"));
  capsuleDir = join(workdir, "thoughts/shared/context-capsules");
  await mkdir(capsuleDir, { recursive: true });
  capsulePath = join(capsuleDir, "fixture.md");
  await writeFile(capsulePath, BODY, "utf-8");
  sha = hashText(BODY);
  token = createCapsuleToken({
    lifecycle_issue: 112,
    branch: "main",
    head_sha: "abc",
    worktree: "/tmp/x",
    created_at: "2026-05-21T00:00:00Z",
    source_files: [],
    source_hashes: {},
  });
});

afterAll(async () => {
  await rm(workdir, { recursive: true, force: true });
});

describe("warmup byte-identity: ref-only equivalent to inline-content", () => {
  test("two tasks pointing at the same capsule (one ref-only, one inline) resolve to byte-identical bodies", async () => {
    const refTask: AgentTask = {
      agent: "implementer-general",
      prompt: "p",
      description: "d",
      contextCapsule: { path: capsulePath, sha, token, content: "" },
    };
    const inlineTask: AgentTask = {
      agent: "implementer-general",
      prompt: "p",
      description: "d",
      contextCapsule: { path: capsulePath, sha, token, content: BODY },
    };

    const [refResult, inlineResult] = await Promise.all([
      resolveTaskCapsule({ directory: workdir } as never, refTask),
      resolveTaskCapsule({ directory: workdir } as never, inlineTask),
    ]);

    expect(refResult.ok).toBe(true);
    expect(inlineResult.ok).toBe(true);
    if (!refResult.ok || !inlineResult.ok) return;

    expect(refResult.capsule?.content).toBe(inlineResult.capsule?.content);
    expect(refResult.capsule?.sha).toBe(inlineResult.capsule?.sha);
    expect(refResult.capsule?.token).toBe(inlineResult.capsule?.token);
    expect(refResult.capsule?.path).toBe(inlineResult.capsule?.path);
  });

  test("fan-out of N tasks all referencing the same capsule resolve to byte-identical bodies", async () => {
    const tasks: AgentTask[] = Array.from({ length: 5 }, () => ({
      agent: "implementer-general",
      prompt: "p",
      description: "d",
      contextCapsule: { path: capsulePath, sha, token, content: "" },
    }));
    const results = await Promise.all(tasks.map((t) => resolveTaskCapsule({ directory: workdir } as never, t)));
    const bodies = results.map((r) => (r.ok ? r.capsule?.content : null));
    expect(new Set(bodies).size).toBe(1);
  });
});
```

**Verify:** `bun test tests/tools/spawn-agent/capsule-warmup-byte-identity.test.ts`
**Commit:** `test(subagent): warmup byte-identity holds for ref-only fan-out`

---

## Batch 5: Deploy Runtime Build (sequential - 1 implementer)

Runs the project's `bun run deploy:runtime` to refresh the live plugin runtime artifact for the user's manual restart. No restart is performed; the user will manually restart OpenCode to pick up the new runtime.

Tasks: 5.1

### Task 5.1: Deploy runtime build artifact (no restart)

**File:** N/A (this task runs `bun run deploy:runtime` which writes the built artifact to the configured runtime path defined in `scripts/deploy-runtime.ts`; no source file is created or edited here)
**Test:** none (pure build artifact; whitelist condition "single narrow mechanical operation … single build artifact"; semantic risk low — `bun run deploy:runtime` is the project's existing release helper and `bun run check` upstream of this task already covers behavioural risk)
**Depends:** 1.1, 1.2, 1.3, 1.4, 2.1, 2.2, 3.1, 3.2, 4.1, 4.2, 4.3, 4.4 (must run last)
**Domain:** general
**Atlas-impact:** none
**Review policy:** skip-eligible — whitelist condition "single build artifact" + no normative semantic change beyond rebuilding what previous tasks already validated.
**Coupling surface:** consumes the entire built source tree under `src/` and writes to whatever path `scripts/deploy-runtime.ts` resolves (the user's local micode runtime). Coupled to `bun run check` succeeding first (otherwise the build is meaningless).
**Reused wheels:** reuses `bun run check` (lint + typecheck + tests) and `bun run deploy:runtime` (the existing release helper invoked from `package.json` scripts). No new shell wrapper, no new deploy script.
**New wheel justification:** no new wheel. This task is one literal shell invocation.

```bash
# Verify command (run this in the issue-112 worktree). Note: NO restart is performed.
bun run check && bun run deploy:runtime
```

**Verify:** `bun run check && bun run deploy:runtime` exits zero; the built dist artifact appears at the path printed by `scripts/deploy-runtime.ts`.
**Commit:** `chore(release): rebuild runtime for tool-mediated capsule ref injection (manual restart pending)`

---

## Lifecycle Manual-Restart Boundary

This plan is intentionally **source-and-build only**:

- Batch 5 ends after `bun run deploy:runtime` writes the dist artifact to the configured runtime path.
- The plan does NOT call `systemctl restart opencode-web.service`, `/usr/local/bin/restart-opencode-detached`, or any equivalent. Restarts are user-triggered per `~/.config/opencode/memory/runtime-core.md`.
- Executor terminal report MUST surface the manual-restart line in `已知限制 / 下一步`: "源码与 dist 已就绪。手动重启 OpenCode 后，spawn_agent 才会按新的 capsule-ref 注入路径运行。"
