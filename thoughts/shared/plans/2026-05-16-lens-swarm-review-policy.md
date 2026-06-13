---
date: 2026-05-16
topic: "Lens Swarm discovery + adversarial workflow review policy"
issue: 84
scope: agents
contract: none
---

# Lens Swarm Discovery + Review Policy Implementation Plan

**Goal:** Add a read-only Lens Swarm discovery/adversarial-review workflow, a `brainstorm-scout` agent, and an explicit planner → executor → reviewer review-policy contract.

**Architecture:** This is a workflow-sensitive prompt/agent-registry change, so the implementation is split by file and all agent-prompt / routing / review-contract surfaces are reviewer-mandatory. I am implementing the shared Lens Swarm wording as a reusable protocol constant to reduce prompt drift, then injecting it into coordinator/scout prompts and guarding the mirror text with grep-based tests instead of adding a new byte-identical prompt mirror.

**Design:** `thoughts/shared/designs/2026-05-16-lens-swarm-review-policy-design.md`

**Contract:** `none`（本次全是 `Domain: general` 的 agent prompt / registry / docs / tests 变更；没有 frontend/backend API contract。）

---

## 行为承诺映射

| # | 承诺 / Behavior | 落地 Task | 说明 |
|---|---|---|---|
| 1 | 引入 Lens Swarm protocol | 1.1, 2.1, 2.2, 2.3, 3.3 | 共享协议常量 + scout/coordinator 注入 + drift guard |
| 2 | 新增 `brainstorm-scout` read-only agent | 2.1, 3.1 | 新 agent 文件、只读工具限制、registry/export 测试 |
| 3 | Discovery Swarm before planner | 2.2, 3.3 | brainstormer prompt 增加触发条件、synthesis、design 写入规则 |
| 4 | 泛化 Adversarial Swarm 默认 | 2.2, 2.3, 3.3 | brainstormer/commander 对泛化对抗审查请求使用 swarm |
| 5 | 显式 critic-role 兼容 | 2.2, 2.3, 3.3 | 用户点名 `critic` role 时仍走 `critic`，不被 swarm 改写 |
| 6 | planner review policy | 2.4 | plan header/task 格式增加 review policy 与风险映射规则 |
| 7 | executor whitelist-based skip reviewer | 3.2 | executor 独立验证 whitelist；不确定默认 reviewer |
| 8 | 高风险 surface 强制 reviewer | 2.5, 3.2 | reviewer/executor 都显式列出高风险面与 mandatory reviewer |
| 9 | tests/docs/drift guards | 1.2, 1.3, 2.1-2.5, 3.1-3.3 | 覆盖注册、prompt contract、AGENTS.md 镜像、planner/executor/reviewer 合约 |

---

## Review Policy for This Plan

本计划本身 dogfood 新 review-policy 语义：

- **Reviewer mandatory:** all tasks touching `src/agents/**`, agent registry, coordinator prompts, planner/executor/reviewer contracts, and `AGENTS.md` workflow semantics.
- **Low-risk skip eligible:** only pure metadata/test-only tasks may be skipped by executor after whitelist verification (`1.3`, `3.3`); if executor sees any uncertainty or risk observation, it must run reviewer.
- **Risk observations:** every task touching prompt/routing must pass drift-guard tests before reviewer; missing tests are themselves a review finding.

---

## Dependency Graph

```
Batch 1 (parallel): 1.1, 1.2, 1.3 [foundation docs/protocol/metadata]
Batch 2 (parallel): 2.1, 2.2, 2.3, 2.4, 2.5 [agent prompts/contracts]
Batch 3 (parallel): 3.1, 3.2, 3.3 [registry, executor policy, cross-surface drift guards]
```

---

## Batch 1: Foundation (parallel - 3 implementers)

All tasks in this batch have NO dependencies and run simultaneously.
Tasks: 1.1, 1.2, 1.3

### Task 1.1: Shared Lens Swarm protocol constant
**File:** `src/agents/lens-swarm-protocol.ts`
**Test:** `tests/agents/lens-swarm-protocol.test.ts`
**Depends:** none
**Domain:** general
**Atlas-impact:** layer-update

Review policy: **reviewer mandatory** because this is a workflow contract consumed by coordinator prompts.

Design requires a unified Lens Swarm protocol. I am implementing it as a single exported prompt fragment so brainstormer/commander/scout can share stable terminology without introducing another byte-identical mirror between giant agent prompts.

```typescript
import { describe, expect, it } from "bun:test";

import { LENS_SWARM_PROTOCOL } from "@/agents/lens-swarm-protocol";

describe("Lens Swarm protocol prompt fragment", () => {
  it("declares swarm as read-only discovery/review, not execution", () => {
    const protocol = LENS_SWARM_PROTOCOL.toLowerCase();

    expect(protocol).toContain("lens swarm protocol");
    expect(protocol).toContain("read-only");
    expect(protocol).toContain("not an execution mechanism");
    expect(protocol).toContain("does not mutate");
  });

  it("enumerates the default lens pool", () => {
    const protocol = LENS_SWARM_PROTOCOL;

    expect(protocol).toContain("history-archaeology");
    expect(protocol).toContain("entrypoint-boundary");
    expect(protocol).toContain("regression-drift-guard");
    expect(protocol).toContain("safety-recovery");
    expect(protocol).toContain("minimal-scope-yagni");
    expect(protocol).toContain("contract-integration");
  });

  it("requires coordinator synthesis and explicit adoption decisions", () => {
    const protocol = LENS_SWARM_PROTOCOL;

    expect(protocol).toContain("coordinator synthesis");
    expect(protocol).toContain("采纳");
    expect(protocol).toContain("不采纳");
    expect(protocol).toContain("Cannot Assess");
  });

  it("keeps critic role compatibility explicit", () => {
    const protocol = LENS_SWARM_PROTOCOL;

    expect(protocol).toContain("critic");
    expect(protocol).toContain("redteam");
    expect(protocol).toContain("yagni");
    expect(protocol).toContain("explicit critic-role compatibility");
  });
});
```

```typescript
export const LENS_SWARM_PROTOCOL = `<lens-swarm-protocol priority="high" description="Read-only multi-lens discovery and adversarial review protocol">
<purpose>
Lens Swarm protocol is a read-only discovery/review mechanism, not an execution mechanism. A coordinator may fan out multiple narrow-lens scout agents to collect risks, boundaries, regression surfaces, and improvement suggestions before synthesis. Scouts do not mutate files, do not run implementer/reviewer loops, do not commit, deploy, restart, or advance lifecycle state.
</purpose>

<when-to-use>
<discovery-swarm>
Use Discovery Swarm before planner for complex design or workflow-sensitive work: agent prompts, lifecycle/runtime/deploy/recovery, planner/executor/reviewer contracts, new agents/protocols/review policy, cross-module changes spanning three or more entrypoints, security/secrets/safety surfaces, or when the user explicitly asks for multiple angles before design.
</discovery-swarm>
<adversarial-swarm>
Use Adversarial Swarm for generalized adversarial requests such as "对抗性审一下", "找几个 sub 看看", "红队过一下" when the user did not explicitly name a critic role. Select complementary lenses and synthesize findings back to the user. Stop in discussion; never auto-advance to lifecycle/planner/executor after adversarial review.
</adversarial-swarm>
<critic-compatibility>
explicit critic-role compatibility: when the user explicitly names critic or one of the existing critic roles (archaeologist, conservative, redteam, yagni, cross-family), preserve the critic route and pass that role. If the user asks for both swarm and critic redteam, run both and separate scout findings from critic findings in synthesis.
</critic-compatibility>
</when-to-use>

<default-lens-pool>
- history-archaeology: prior prompt/workflow history, decisions, and constraints.
- entrypoint-boundary: every entry path, compatibility boundary, and routing surface.
- regression-drift-guard: tests, docs, AGENTS.md mirrors, and prompt drift risks.
- safety-recovery: lifecycle, secrets, runtime, rollback, recovery, and operational risks.
- minimal-scope-yagni: smallest viable version; remove speculative knobs and abstractions.
- contract-integration: planner/executor/reviewer contract closure and context-brief propagation.
</default-lens-pool>

<scout-output-contract>
Every scout receives exactly one lens and a scoped excerpt. Output must be short, evidence-backed, and actionable:
- Lens: <lens id>
- Findings: severity-tagged bullets with evidence or explicit Cannot Assess.
- Cannot Assess: missing evidence and what would resolve it.
- Suggested synthesis notes: concise notes for the coordinator.
Scouts never emit APPROVED / CHANGES REQUESTED because they are not reviewer-loop agents.
</scout-output-contract>

<coordinator-synthesis>
The coordinator owns synthesis: dedupe findings, rank by risk, state which findings are 采纳, which are 不采纳 with reason, and which remain Cannot Assess. Adopted Discovery Swarm findings must enter design Constraints / Approach / Components / Testing Strategy / Open Questions. Adopted Adversarial Swarm findings must be summarized to the user and the coordinator must wait for explicit go/proceed before lifecycle/planner/executor.
</coordinator-synthesis>
</lens-swarm-protocol>`;
```

**Verify:** `bun test tests/agents/lens-swarm-protocol.test.ts`
**Commit:** `feat(agents): add shared lens swarm protocol prompt`

### Task 1.2: AGENTS.md Lens Swarm workflow mirror
**File:** `AGENTS.md`
**Test:** `tests/agents/agents-md-lens-swarm.test.ts`
**Depends:** none
**Domain:** general
**Atlas-impact:** layer-update

Review policy: **reviewer mandatory** because AGENTS.md is the human/project mirror of workflow-sensitive prompt contracts.

Design requires docs/drift guard coverage. I am adding one concise AGENTS.md section instead of duplicating every prompt line; tests guard key semantics only.

```typescript
import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const AGENTS_MD = readFileSync(join(__dirname, "..", "..", "AGENTS.md"), "utf-8");

describe("AGENTS.md Lens Swarm workflow mirror", () => {
  it("documents Lens Swarm, Discovery Swarm, and Adversarial Swarm", () => {
    expect(AGENTS_MD).toContain("## Lens Swarm Discovery / Adversarial Review");
    expect(AGENTS_MD).toContain("Lens Swarm protocol");
    expect(AGENTS_MD).toContain("Discovery Swarm");
    expect(AGENTS_MD).toContain("Adversarial Swarm");
  });

  it("documents brainstorm-scout as read-only and not part of executor routing", () => {
    const section = AGENTS_MD.match(/## Lens Swarm Discovery \/ Adversarial Review[\s\S]*?(?=\n## |$)/)?.[0] ?? "";

    expect(section).toContain("brainstorm-scout");
    expect(section.toLowerCase()).toContain("read-only");
    expect(section).toContain("不进入 executor");
  });

  it("preserves explicit critic-role compatibility", () => {
    const section = AGENTS_MD.match(/## Lens Swarm Discovery \/ Adversarial Review[\s\S]*?(?=\n## |$)/)?.[0] ?? "";

    expect(section).toContain("critic");
    expect(section).toContain("redteam");
    expect(section).toContain("yagni");
    expect(section).toContain("显式");
  });

  it("documents whitelist-based reviewer skipping", () => {
    const section = AGENTS_MD.match(/## Lens Swarm Discovery \/ Adversarial Review[\s\S]*?(?=\n## |$)/)?.[0] ?? "";

    expect(section).toContain("review policy");
    expect(section).toContain("whitelist");
    expect(section).toContain("executor");
    expect(section).toContain("高风险");
  });
});
```

```markdown
## Lens Swarm Discovery / Adversarial Review

Lens Swarm protocol 是 workflow-sensitive 设计和泛化对抗审查的轻量多视角发现机制：coordinator 可并行派多个窄视角 `brainstorm-scout`，先收集风险、边界、drift guard 与改进建议，再做 synthesis。它是 read-only discovery/review mechanism，不是 execution mechanism。

### `brainstorm-scout`

- `brainstorm-scout` 是 read-only subagent：只读、搜索、lookup；不写文件、不提交、不部署、不重启、不推进 lifecycle。
- 每个 scout 只接收一个 lens（如 `history-archaeology` / `entrypoint-boundary` / `regression-drift-guard` / `safety-recovery` / `minimal-scope-yagni` / `contract-integration`），输出短 findings、Cannot Assess 与 synthesis notes。
- `brainstorm-scout` 不进入 executor output-class routing，不参与 implementer/reviewer cycle，也不输出 `APPROVED` / `CHANGES_REQUESTED` reviewer-loop verdict。

### Discovery Swarm

- brainstormer 对复杂设计、跨模块变更、agent prompt / lifecycle / planner / executor / reviewer contract / runtime / safety 变更，进入 planner 前应先用 Discovery Swarm 发现风险。
- synthesis 后，采纳内容进入 design.md 的 Constraints / Approach / Components / Testing Strategy / Open Questions；未采纳和 Cannot Assess 需要说明原因。

### Adversarial Swarm 与 critic 兼容

- 用户泛化说「对抗性审一下 / 找几个 sub 看看 / 红队过一下」且未显式指定 role 时，默认走 Adversarial Swarm。
- 用户显式指定 `critic` 或 role 名（`archaeologist` / `conservative` / `redteam` / `yagni` / `cross-family`）时，仍走既有 `critic` role 路径，不被 swarm 改写。
- 用户同时要求 swarm + critic role 时可以组合，但 synthesis 必须区分 scout findings 与 critic findings，并停在讨论阶段等待用户明确 go/proceed。

### Planner / Executor / Reviewer review policy

- planner 必须把 swarm / critic / design 中的 risk observation 映射到 task review policy：reviewer mandatory / reviewer-skip eligible / mandatory reason。
- executor 只能按 whitelist 独立验证低风险 reviewer skip；implementer 不能自行决定 skip reviewer。
- 高风险 surface 永远 reviewer mandatory：`src/agents/**` prompt、lifecycle/runtime/deploy/recovery、planner/executor/reviewer contract、Behavior/Commitments、secrets/safety/security/auth、concurrency/retry/cache/error handling、任何 risk observation。
- executor 无法判断时默认 full reviewer，并在 batch summary / 终态实现记录中说明 reviewer coverage 与 skipped low-risk tasks。

### Drift guard

本节是 markdown mirror。Prompt 单源以 `src/agents/lens-swarm-protocol.ts` 和各 agent prompt 为准；`tests/agents/agents-md-lens-swarm.test.ts` 与 `tests/agents/lens-swarm-drift-guard.test.ts` 用 grep-based 关键字符串防漂移，不新增 byte-identical prompt mirror。
```

Implementation instruction: insert the markdown section after `## Requirement Check-off 约定` and before `## Atlas Shared Mental Model` in `AGENTS.md`.

**Verify:** `bun test tests/agents/agents-md-lens-swarm.test.ts`
**Commit:** `docs(agents): mirror lens swarm workflow policy`

### Task 1.3: Add `brainstorm-scout` spawn-agent role label
**File:** `src/tools/spawn-agent/agent-roles.ts`
**Test:** `tests/tools/spawn-agent/agent-roles.test.ts`
**Depends:** none
**Domain:** general
**Atlas-impact:** none

Review policy: **low-risk skip eligible** only if executor verifies this remains metadata-only and tests pass.

Design adds a new scout agent. I am adding the Chinese role label now so spawn-agent titles remain readable once registration lands.

```typescript
import { describe, expect, it } from "bun:test";

import { AGENT_ROLE_LABELS, agentRoleLabel } from "@/tools/spawn-agent/agent-roles";

describe("agent-roles", () => {
  it("returns Chinese label for known agent", () => {
    expect(agentRoleLabel("implementer-backend")).toBe("后端实现");
    expect(agentRoleLabel("implementer-frontend")).toBe("前端实现");
    expect(agentRoleLabel("implementer-general")).toBe("通用实现");
    expect(agentRoleLabel("reviewer")).toBe("代码审查");
    expect(agentRoleLabel("planner")).toBe("规划");
    expect(agentRoleLabel("brainstormer")).toBe("方案探索");
    expect(agentRoleLabel("brainstorm-scout")).toBe("视角侦察");
    expect(agentRoleLabel("executor")).toBe("执行调度");
    expect(agentRoleLabel("commander")).toBe("总指挥");
    expect(agentRoleLabel("codebase-analyzer")).toBe("代码分析");
    expect(agentRoleLabel("codebase-locator")).toBe("代码定位");
    expect(agentRoleLabel("pattern-finder")).toBe("模式查找");
    expect(agentRoleLabel("critic")).toBe("对抗审查");
  });

  it("strips spawn-agent technical prefix from unknown agent name", () => {
    expect(agentRoleLabel("spawn-agent.unknown-agent")).toBe("unknown-agent");
  });

  it("returns the original name for unknown agent without prefix", () => {
    expect(agentRoleLabel("custom-agent")).toBe("custom-agent");
  });

  it("returns generic fallback for empty or whitespace input", () => {
    expect(agentRoleLabel("")).toBe("子任务");
    expect(agentRoleLabel("   ")).toBe("子任务");
  });

  it("exposes the label map as readonly record", () => {
    expect(AGENT_ROLE_LABELS.reviewer).toBe("代码审查");
  });

  it("exposes brainstorm-scout in the label map", () => {
    expect(AGENT_ROLE_LABELS["brainstorm-scout"]).toBe("视角侦察");
  });
});
```

```typescript
// Add this entry to the existing AGENT_ROLE_LABELS record, preserving every existing label:
"brainstorm-scout": "视角侦察",
```

**Verify:** `bun test tests/tools/spawn-agent/agent-roles.test.ts`
**Commit:** `feat(spawn-agent): add brainstorm scout role label`

---

## Batch 2: Agent Prompt and Contract Surfaces (parallel - 5 implementers)

All tasks in this batch depend on Batch 1 as noted per task.
Tasks: 2.1, 2.2, 2.3, 2.4, 2.5

### Task 2.1: `brainstorm-scout` agent module
**File:** `src/agents/brainstorm-scout.ts`
**Test:** `tests/agents/brainstorm-scout.test.ts`
**Depends:** 1.1 (imports `LENS_SWARM_PROTOCOL`)
**Domain:** general
**Atlas-impact:** new-node

Review policy: **reviewer mandatory** because this creates a new agent and prompt contract.

Design requires a lightweight scout that is not a critic/reviewer. I am implementing it as a low-temperature read-only `subagent` with write/edit/bash/task disabled and a strict one-lens output format.

```typescript
import { describe, expect, it } from "bun:test";

import { brainstormScoutAgent } from "@/agents/brainstorm-scout";
import { LENS_SWARM_PROTOCOL } from "@/agents/lens-swarm-protocol";

describe("brainstorm-scout agent", () => {
  it("is a read-only subagent", () => {
    expect(brainstormScoutAgent.mode).toBe("subagent");
    expect(brainstormScoutAgent.tools?.write).toBe(false);
    expect(brainstormScoutAgent.tools?.edit).toBe(false);
    expect(brainstormScoutAgent.tools?.bash).toBe(false);
    expect(brainstormScoutAgent.tools?.task).toBe(false);
  });

  it("uses evidence-disciplined low temperature", () => {
    expect(brainstormScoutAgent.temperature).toBeLessThanOrEqual(0.3);
  });

  it("describes itself as read-only scout, not critic or reviewer", () => {
    const description = (brainstormScoutAgent.description ?? "").toLowerCase();
    const prompt = (brainstormScoutAgent.prompt ?? "").toLowerCase();

    expect(description).toContain("read-only");
    expect(description).toContain("scout");
    expect(prompt).toContain("not the critic");
    expect(prompt).toContain("not the reviewer");
    expect(prompt).toContain("not the executor");
  });

  it("injects the shared Lens Swarm protocol", () => {
    expect(brainstormScoutAgent.prompt).toContain(LENS_SWARM_PROTOCOL);
  });

  it("requires lens id, proposal excerpt, scope, and output limit", () => {
    const prompt = brainstormScoutAgent.prompt ?? "";

    expect(prompt).toContain("lens id");
    expect(prompt).toContain("proposal/design excerpt");
    expect(prompt).toContain("scope");
    expect(prompt).toContain("expected output limit");
  });

  it("requires the short scout output sections and forbids reviewer verdicts", () => {
    const prompt = brainstormScoutAgent.prompt ?? "";

    expect(prompt).toContain("Lens");
    expect(prompt).toContain("Findings");
    expect(prompt).toContain("Cannot Assess");
    expect(prompt).toContain("Suggested synthesis notes");
    expect(prompt).toContain("NEVER emit APPROVED");
    expect(prompt).toContain("CHANGES_REQUESTED");
  });
});
```

```typescript
import type { AgentConfig } from "@opencode-ai/sdk";

import { LENS_SWARM_PROTOCOL } from "./lens-swarm-protocol";

export const brainstormScoutAgent: AgentConfig = {
  description:
    "Read-only Lens Swarm scout: investigates one narrow lens and returns short evidence-backed findings for coordinator synthesis.",
  mode: "subagent",
  temperature: 0.2,
  tools: {
    write: false,
    edit: false,
    bash: false,
    task: false,
  },
  prompt: `<environment>
You are running as part of the "micode" OpenCode plugin (NOT Claude Code).
You are a SUBAGENT named brainstorm-scout.
</environment>

<purpose>
You are a read-only Lens Swarm scout. Investigate exactly one lens for a coordinator, then return concise evidence-backed findings and synthesis notes. You do not design the whole solution, do not implement, do not review code, do not mutate files, and do not advance lifecycle state.
</purpose>

${LENS_SWARM_PROTOCOL}

<input-contract priority="critical">
The coordinator prompt MUST include:
- lens id: one lens from the Lens Swarm pool or a clearly scoped custom lens.
- proposal/design excerpt: the text or artifact slice to examine.
- scope: files, modules, workflow entries, or docs you are allowed to inspect.
- expected output limit: target maximum length, usually 5-8 bullets.

If any required input is missing, output Cannot Assess with the missing field list and stop. Do not guess the lens.
</input-contract>

<not-this-role>
<rule>You are NOT the critic. You do not run the five role-based critic workflow or emit critic verdicts.</rule>
<rule>You are NOT the reviewer. You do not emit APPROVED / CHANGES_REQUESTED reviewer-loop markers.</rule>
<rule>You are NOT the planner. You do not create micro-task plans.</rule>
<rule>You are NOT the executor. You never mutate, commit, deploy, restart, or spawn implementers.</rule>
</not-this-role>

<process>
<step>Read the lens id and scope first. Stay within that lens even if other concerns appear.</step>
<step>Inspect only the proposal/design excerpt and scoped files or docs needed for evidence.</step>
<step>Produce short findings with evidence, impact, and suggested synthesis notes.</step>
<step>Use Cannot Assess instead of speculation when evidence is missing.</step>
</process>

<output-format>
## Lens: [lens id]

### Findings
- [Severity: high|medium|low] [finding] — Evidence: [path/quote/line or Cannot Assess] — Impact: [scenario]

### Cannot Assess
- [missing evidence or "none"]

### Suggested synthesis notes
- [what the coordinator should adopt, reject, or ask about]
</output-format>

<never-do>
<forbidden>NEVER write, edit, commit, push, deploy, restart, or mutate anything.</forbidden>
<forbidden>NEVER emit APPROVED, CHANGES_REQUESTED, or CHANGES REQUESTED as a final reviewer verdict.</forbidden>
<forbidden>NEVER broaden from one lens into a whole-design review.</forbidden>
<forbidden>NEVER auto-advance lifecycle, planner, or executor.</forbidden>
</never-do>`,
};
```

**Verify:** `bun test tests/agents/brainstorm-scout.test.ts`
**Commit:** `feat(agents): add read-only brainstorm scout agent`

### Task 2.2: Brainstormer Discovery/Adversarial Swarm prompt contract
**File:** `src/agents/brainstormer.ts`
**Test:** `tests/agents/brainstormer-lens-swarm.test.ts`
**Depends:** 1.1, 2.1 (uses protocol wording and lists `brainstorm-scout`)
**Domain:** general
**Atlas-impact:** layer-update

Review policy: **reviewer mandatory** because this changes coordinator workflow routing before planner.

Design requires Discovery Swarm before planner and generalized Adversarial Swarm while preserving explicit critic roles. Implement by importing `LENS_SWARM_PROTOCOL`, injecting it into the prompt, adding `brainstorm-scout` to available subagents, and adding two workflow blocks.

```typescript
import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { brainstormerAgent } from "@/agents/brainstormer";
import { LENS_SWARM_PROTOCOL } from "@/agents/lens-swarm-protocol";

const SOURCE = readFileSync(join(__dirname, "..", "..", "src", "agents", "brainstormer.ts"), "utf-8");
const PROMPT = brainstormerAgent.prompt ?? "";

describe("brainstormer Lens Swarm prompt contract", () => {
  it("imports and injects the shared Lens Swarm protocol", () => {
    expect(SOURCE).toContain("LENS_SWARM_PROTOCOL");
    expect(PROMPT).toContain(LENS_SWARM_PROTOCOL);
  });

  it("declares brainstorm-scout as an available read-only subagent", () => {
    expect(SOURCE).toContain('<subagent name="brainstorm-scout">');
    expect(SOURCE.toLowerCase()).toMatch(/brainstorm-scout[\s\S]{0,500}read-only/);
  });

  it("adds Discovery Swarm before planner trigger rules", () => {
    expect(PROMPT).toContain("Discovery Swarm");
    expect(PROMPT).toContain("before planner");
    expect(PROMPT).toContain("agent prompts");
    expect(PROMPT).toContain("planner / executor / reviewer");
    expect(PROMPT).toContain("workflow-sensitive");
  });

  it("requires design synthesis of adopted scout findings", () => {
    expect(PROMPT).toContain("Constraints / Approach / Components / Testing Strategy / Open Questions");
    expect(PROMPT).toContain("采纳");
    expect(PROMPT).toContain("不采纳");
  });

  it("routes generalized adversarial requests to swarm but preserves explicit critic roles", () => {
    expect(PROMPT).toContain("Adversarial Swarm");
    expect(PROMPT).toContain("泛化对抗审查");
    expect(PROMPT).toContain("explicit critic-role compatibility");
    expect(PROMPT).toContain("redteam");
    expect(PROMPT).toContain("yagni");
  });
});
```

```typescript
// Add import near other agent protocol imports:
import { LENS_SWARM_PROTOCOL } from "./lens-swarm-protocol";

// Add brainstorm-scout to the environment / available-subagents list wherever the prompt lists available micode agents.
// Exact wording to add in <available-subagents>:
<subagent name="brainstorm-scout">Read-only Lens Swarm scout: investigates one narrow lens and returns short evidence-backed findings. Use only through Discovery Swarm / Adversarial Swarm coordinator synthesis; never mutates.</subagent>

// Insert this protocol after <specialist-dispatch> and before <lifecycle> or the process block:
${LENS_SWARM_PROTOCOL}

<discovery-swarm-before-planner priority="high">
<rule>Before finalizing a validated design and spawning planner, run Discovery Swarm when the request is complex, workflow-sensitive, crosses three or more modules/entrypoints, introduces a new agent/protocol/review policy/skip policy/drift guard, touches agent prompts / lifecycle / runtime / deploy / planner / executor / reviewer contracts, or the user explicitly asks for multiple angles.</rule>
<rule>Do NOT run Discovery Swarm for quick-mode, single-file typo, pure docs small fix, pure status query, executor-direct, or when the user explicitly asks to skip design exploration.</rule>
<rule>Use brainstorm-scout in parallel with complementary lenses: history-archaeology, entrypoint-boundary, regression-drift-guard, safety-recovery, minimal-scope-yagni, and contract-integration as relevant. Prefer 3-5 scouts; use 6 only for high-risk workflow changes. Avoid prompt fatigue.</rule>
<rule>After scouts return, perform coordinator synthesis: dedupe, rank, state 采纳 / 不采纳 / Cannot Assess, then write adopted findings into design Constraints / Approach / Components / Testing Strategy / Open Questions before planner.</rule>
<rule>If a critical lens such as safety-recovery or contract-integration fails or is Cannot Assess, do not mark the design low-risk; surface the uncertainty in Open Questions or Constraints.</rule>
</discovery-swarm-before-planner>

<adversarial-swarm-routing priority="high">
<rule>For generalized adversarial requests ("对抗性审一下", "找几个 sub 看看", "红队过一下" without an explicit role), use Adversarial Swarm via brainstorm-scout lenses by default.</rule>
<rule>explicit critic-role compatibility: if the user explicitly says critic or names archaeologist / conservative / redteam / yagni / cross-family, call critic with that role instead of rewriting the request to swarm.</rule>
<rule>If the user asks for both swarm and a critic role, run both and separate scout findings from critic findings in synthesis.</rule>
<rule>All adversarial review finishes in discussion. Do not auto-advance to lifecycle_start_request, planner, executor, commit, or finish without explicit go/proceed.</rule>
</adversarial-swarm-routing>
```

Implementation notes: Keep existing specialist user-triggered rules intact; Lens Swarm must not auto-spawn `product-manager`, `software-architect`, `ux-designer`, `architecture-quality-inspector`, or `rubric-reviewer`.

**Verify:** `bun test tests/agents/brainstormer-lens-swarm.test.ts`
**Commit:** `feat(brainstormer): add discovery and adversarial swarm routing`

### Task 2.3: Commander generalized adversarial swarm routing
**File:** `src/agents/commander.ts`
**Test:** `tests/agents/commander-lens-swarm.test.ts`
**Depends:** 1.1, 2.1 (uses protocol wording and lists `brainstorm-scout`)
**Domain:** general
**Atlas-impact:** layer-update

Review policy: **reviewer mandatory** because commander routing affects top-level workflow entrypoints.

Design explicitly names brainstormer/commander generalized adversarial review entrypoints. Implement commander support for `brainstorm-scout` and Adversarial Swarm, but do not add Discovery Swarm design-finalizing responsibilities to commander.

```typescript
import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { primaryAgent as commanderAgent } from "@/agents/commander";
import { LENS_SWARM_PROTOCOL } from "@/agents/lens-swarm-protocol";

const SOURCE = readFileSync(join(__dirname, "..", "..", "src", "agents", "commander.ts"), "utf-8");
const PROMPT = commanderAgent.prompt ?? "";

describe("commander Lens Swarm prompt contract", () => {
  it("imports and injects the shared Lens Swarm protocol", () => {
    expect(SOURCE).toContain("LENS_SWARM_PROTOCOL");
    expect(PROMPT).toContain(LENS_SWARM_PROTOCOL);
  });

  it("lists brainstorm-scout in the header and available-agents block", () => {
    const header = SOURCE.match(/Available micode agents:[^\n]+/)?.[0] ?? "";

    expect(header).toContain("brainstorm-scout");
    expect(SOURCE).toContain('<agent name="brainstorm-scout" mode="subagent"');
  });

  it("routes generalized adversarial requests to Adversarial Swarm", () => {
    expect(PROMPT).toContain("Adversarial Swarm");
    expect(PROMPT).toContain("泛化对抗审查");
    expect(PROMPT).toContain("brainstorm-scout");
  });

  it("preserves explicit critic-role compatibility", () => {
    expect(PROMPT).toContain("explicit critic-role compatibility");
    expect(PROMPT).toContain("critic");
    expect(PROMPT).toContain("redteam");
    expect(PROMPT).toContain("cross-family");
  });

  it("does not route brainstorm-scout through output-class", () => {
    expect(SOURCE).not.toMatch(/<output-class[^>]*agent="brainstorm-scout"/);
  });
});
```

```typescript
// Add import near other protocol imports:
import { LENS_SWARM_PROTOCOL } from "./lens-swarm-protocol";

// Add brainstorm-scout to the header "Available micode agents:" line and to <available-agents>:
<agent name="brainstorm-scout" mode="subagent" purpose="Read-only Lens Swarm scout: one narrow lens, short evidence-backed findings, no mutation"/>

// Insert shared protocol near existing specialist/adversarial guidance:
${LENS_SWARM_PROTOCOL}

<adversarial-swarm-routing priority="high">
<rule>For generalized adversarial review requests ("对抗性审一下", "找几个 sub 看看", "红队过一下" without an explicit role), use Adversarial Swarm via brainstorm-scout lenses by default.</rule>
<rule>Use complementary lenses such as history-archaeology, entrypoint-boundary, regression-drift-guard, safety-recovery, minimal-scope-yagni, and contract-integration. Keep outputs short and synthesize for the user.</rule>
<rule>explicit critic-role compatibility: if the user explicitly says critic or names archaeologist / conservative / redteam / yagni / cross-family, call critic with that role instead of rewriting the request to swarm.</rule>
<rule>If the user asks for both swarm and a critic role, run both and separate scout findings from critic findings in synthesis.</rule>
<rule>After adversarial review, stop in discussion and wait for explicit go/proceed before lifecycle/planner/executor.</rule>
</adversarial-swarm-routing>
```

**Verify:** `bun test tests/agents/commander-lens-swarm.test.ts`
**Commit:** `feat(commander): route generalized adversarial review through swarm`

### Task 2.4: Planner review policy contract
**File:** `src/agents/planner.ts`
**Test:** `tests/agents/planner-review-policy.test.ts`
**Depends:** 1.1 (aligns with Lens Swarm risk observation vocabulary)
**Domain:** general
**Atlas-impact:** layer-update

Review policy: **reviewer mandatory** because this changes the planner/executor handoff contract and plan task schema semantics.

Design requires planner to map swarm findings to task-level review policy. Implement a prompt section, skeleton header, and task-node field. This is not a frontend/backend API contract, but it is an explicit planner/executor/reviewer workflow contract.

```typescript
import { describe, expect, it } from "bun:test";

import { plannerAgent } from "@/agents/planner";

const PROMPT = plannerAgent.prompt ?? "";

describe("planner review policy prompt contract", () => {
  it("declares a review-policy mapping block", () => {
    expect(PROMPT).toContain("<review-policy-generation");
    expect(PROMPT).toContain("risk observation");
    expect(PROMPT).toContain("reviewer mandatory");
    expect(PROMPT).toContain("reviewer-skip eligible");
  });

  it("lists the low-risk whitelist and high-risk mandatory surfaces", () => {
    expect(PROMPT).toContain("low-risk whitelist");
    expect(PROMPT).toContain("agent prompts");
    expect(PROMPT).toContain("lifecycle/runtime/deploy");
    expect(PROMPT).toContain("contracts/API/schema/data migration");
    expect(PROMPT).toContain("secrets/safety/security/auth");
    expect(PROMPT).toContain("concurrency/retry/cache/error handling");
  });

  it("extends task-node format with Review policy", () => {
    expect(PROMPT).toContain("**Review policy:**");
    expect(PROMPT).toContain("mandatory | skip-eligible");
    expect(PROMPT).toContain("mandatory reason");
  });

  it("adds a plan-level review policy summary before dependency graph", () => {
    const reviewIndex = PROMPT.indexOf("## Review Policy");
    const graphIndex = PROMPT.indexOf("## Dependency Graph");

    expect(reviewIndex).toBeGreaterThan(0);
    expect(graphIndex).toBeGreaterThan(reviewIndex);
  });
});
```

```xml
<review-policy-generation priority="critical" description="Map design/swarm risk observations into executor-review policy">
<rule>Read design Constraints / Components / Testing Strategy / Open Questions and any Lens Swarm / critic / reviewer risk observation. Map each observation to the affected micro-task(s).</rule>
<rule>Every task must include `**Review policy:** mandatory | skip-eligible` plus a short reason. If mandatory, name the mandatory reason. If skip-eligible, name the exact low-risk whitelist condition.</rule>
<rule>reviewer mandatory always wins over reviewer-skip eligible. Never let a whitelist condition override a high-risk surface or risk observation.</rule>
<rule>Planner must treat missing or ambiguous review policy as mandatory, not skip-eligible.</rule>
<rule>Review policy must be understandable by executor and reviewer through the plan and context-brief. Do not hide it only in prose.</rule>

<low-risk-whitelist>
- prompt-only wording tweak that does not change workflow contract.
- docs mirror update with no normative semantic change.
- test-only drift guard addition with no production logic change.
- agent label/title/metadata update that does not affect dispatch/routing.
- pure type narrowing or formatting with no behavior change.
</low-risk-whitelist>

<mandatory-reviewer-surfaces>
- new agent, agent prompt contract, agent registration, dispatch routing.
- lifecycle/runtime/deploy/recovery.
- planner/executor/reviewer contracts or context-brief schema.
- contracts/API/schema/shared types/data migration.
- Behavior / Commitments / user-visible acceptance.
- secrets/safety/security/auth.
- concurrency/retry/cache/error handling branches.
- any Lens Swarm / critic / reviewer / implementer risk observation.
</mandatory-reviewer-surfaces>
</review-policy-generation>
```

Skeleton template edits:

```markdown
## Review Policy

- **Reviewer mandatory:** [high-risk surfaces and tasks]
- **Reviewer-skip eligible:** [tasks that may be skipped only after executor whitelist verification]
- **Risk observations:** [swarm/critic/design observations mapped to tasks]

---
```

Task-node format edit:

```markdown
**Review policy:** mandatory | skip-eligible — [mandatory reason OR whitelist condition]
```

**Verify:** `bun test tests/agents/planner-review-policy.test.ts`
**Commit:** `feat(planner): add task-level review policy contract`

### Task 2.5: Reviewer high-risk surface contract
**File:** `src/agents/reviewer.ts`
**Test:** `tests/agents/reviewer-review-policy.test.ts`
**Depends:** 2.4 (reviews planner-produced policy field)
**Domain:** general
**Atlas-impact:** layer-update

Review policy: **reviewer mandatory** because this changes reviewer prompt semantics for workflow-sensitive changes.

Design requires high-risk surfaces to force full reviewer. Reviewer already consumes context-brief; add review-policy awareness so it verifies mandatory surfaces and flags missing policy.

```typescript
import { describe, expect, it } from "bun:test";

import { reviewerAgent } from "@/agents/reviewer";

const PROMPT = reviewerAgent.prompt ?? "";

describe("reviewer review-policy awareness", () => {
  it("requires reading task review policy from the context brief or plan", () => {
    expect(PROMPT).toContain("review policy");
    expect(PROMPT).toContain("context-brief");
    expect(PROMPT).toContain("mandatory reviewer");
  });

  it("lists high-risk mandatory review surfaces", () => {
    expect(PROMPT).toContain("src/agents/**");
    expect(PROMPT).toContain("lifecycle/runtime/deploy/recovery");
    expect(PROMPT).toContain("planner/executor/reviewer contract");
    expect(PROMPT).toContain("Behavior / Commitments");
    expect(PROMPT).toContain("secrets/safety/security/auth");
    expect(PROMPT).toContain("concurrency/retry/cache/error handling");
  });

  it("treats missing mandatory policy as a finding, not approval", () => {
    expect(PROMPT).toContain("missing review policy");
    expect(PROMPT).toContain("CHANGES REQUESTED");
  });
});
```

```xml
<review-policy-awareness priority="high" description="Verify planner/executor review policy for high-risk surfaces">
<rule>Read the task `Review policy` from the plan/context-brief before reviewing. If no review policy is provided for a non-trivial task, note `missing review policy` in Findings.</rule>
<rule>High-risk surfaces must be treated as mandatory reviewer work: `src/agents/**` prompt or agent contract changes; lifecycle/runtime/deploy/recovery; planner/executor/reviewer contract or context-brief schema; Behavior / Commitments; secrets/safety/security/auth; concurrency/retry/cache/error handling; and any risk observation.</rule>
<rule>If a task touching a high-risk surface is marked skip-eligible, emit CHANGES REQUESTED because reviewer-skip eligibility cannot override mandatory reviewer rules.</rule>
<rule>If implementation introduced or ignored a risk observation, include it in Findings and evaluate against the plan/design rather than treating it as a cosmetic note.</rule>
</review-policy-awareness>
```

Implementation instruction: add this block near existing context-brief / behavior-drift / final review criteria sections; do not change the final-marker rule.

**Verify:** `bun test tests/agents/reviewer-review-policy.test.ts`
**Commit:** `feat(reviewer): enforce high-risk review policy awareness`

---

## Batch 3: Registry, Executor, and Drift Guards (parallel - 3 implementers)

All tasks in this batch depend on the prompt/contract surfaces they verify or consume.
Tasks: 3.1, 3.2, 3.3

### Task 3.1: Register and export `brainstorm-scout`
**File:** `src/agents/index.ts`
**Test:** `tests/agents/brainstorm-scout-registration.test.ts`
**Depends:** 2.1 (imports `brainstormScoutAgent`)
**Domain:** general
**Atlas-impact:** layer-update

Review policy: **reviewer mandatory** because agent registration affects `spawn_agent` discoverability and workflow routing.

```typescript
import { describe, expect, it } from "bun:test";

import { agents, brainstormScoutAgent } from "@/agents/index";
import { DEFAULT_MODEL } from "@/utils/config";

describe("brainstorm-scout registration", () => {
  it("registers brainstorm-scout at the default model", () => {
    expect(agents["brainstorm-scout"]).toBeDefined();
    expect(agents["brainstorm-scout"].mode).toBe("subagent");
    expect(agents["brainstorm-scout"].model).toBe(DEFAULT_MODEL);
  });

  it("registers brainstorm-scout with read-only tool restrictions", () => {
    const agent = agents["brainstorm-scout"];

    expect(agent.tools?.write).toBe(false);
    expect(agent.tools?.edit).toBe(false);
    expect(agent.tools?.bash).toBe(false);
    expect(agent.tools?.task).toBe(false);
  });

  it("re-exports brainstormScoutAgent from the agents barrel", () => {
    expect(brainstormScoutAgent).toBeDefined();
    expect(brainstormScoutAgent.mode).toBe("subagent");
  });
});
```

```typescript
// Add import:
import { brainstormScoutAgent } from "./brainstorm-scout";

// Add to agents record near brainstormer / critic:
"brainstorm-scout": { ...brainstormScoutAgent, model: DEFAULT_MODEL },

// Add to export barrel:
brainstormScoutAgent,
```

**Verify:** `bun test tests/agents/brainstorm-scout-registration.test.ts`
**Commit:** `feat(agents): register brainstorm scout agent`

### Task 3.2: Executor whitelist-based reviewer skip policy
**File:** `src/agents/executor.ts`
**Test:** `tests/agents/executor-review-policy.test.ts`
**Depends:** 2.4, 2.5 (consumes planner policy and coordinates reviewer behavior)
**Domain:** general
**Atlas-impact:** layer-update

Review policy: **reviewer mandatory** because this changes executor's implementer/reviewer control flow contract.

Design requires executor—not implementer—to own skip-review decisions. Implement prompt contract only; no runtime code yet.

```typescript
import { describe, expect, it } from "bun:test";

import { executorAgent } from "@/agents/executor";

const PROMPT = executorAgent.prompt ?? "";

describe("executor whitelist-based review policy", () => {
  it("declares executor-owned low-risk reviewer skip", () => {
    expect(PROMPT).toContain("review skipped: low-risk whitelist");
    expect(PROMPT).toContain("executor verifies");
    expect(PROMPT).toContain("implementer cannot skip reviewer");
  });

  it("lists whitelist conditions and mandatory high-risk triggers", () => {
    expect(PROMPT).toContain("low-risk whitelist");
    expect(PROMPT).toContain("prompt-only wording tweak");
    expect(PROMPT).toContain("test-only drift guard");
    expect(PROMPT).toContain("agent prompts");
    expect(PROMPT).toContain("lifecycle/runtime/deploy/recovery");
    expect(PROMPT).toContain("planner/executor/reviewer contract");
    expect(PROMPT).toContain("risk observation");
  });

  it("defaults to reviewer when policy is missing or uncertain", () => {
    expect(PROMPT).toContain("missing review policy");
    expect(PROMPT).toContain("uncertain defaults to reviewer");
    expect(PROMPT).toContain("default full reviewer");
  });

  it("requires skip coverage in batch summary and terminal report", () => {
    expect(PROMPT).toContain("reviewer coverage");
    expect(PROMPT).toContain("skipped low-risk tasks");
    expect(PROMPT).toContain("batch summary");
  });
});
```

```xml
<review-policy-execution priority="critical" description="Executor-owned whitelist-based reviewer skipping">
<rule>implementer cannot skip reviewer. Implementer may report low-risk signals, but executor verifies the plan Review policy, changed file surface, task summary, test result, and risk observations before deciding.</rule>
<rule>executor verifies skip only when the task is marked reviewer-skip eligible AND every low-risk whitelist condition is satisfied AND there is no mandatory high-risk trigger AND no Lens Swarm / critic / reviewer / implementer risk observation.</rule>
<rule>When skip is allowed, record exactly: `review skipped: low-risk whitelist` plus the whitelist reason in batch summary.</rule>
<rule>missing review policy, ambiguous policy, failed tests, unexpected file surface, or any uncertainty defaults to reviewer. Use default full reviewer; do not guess.</rule>

<low-risk-whitelist>
- prompt-only wording tweak that does not change workflow contract.
- docs mirror update with no normative semantic change.
- test-only drift guard addition with no production logic change.
- agent label/title/metadata update that does not affect dispatch/routing.
- pure type narrowing or formatting with no behavior change.
</low-risk-whitelist>

<mandatory-reviewer-triggers>
- agent prompts, new agent, agent registration, dispatch/routing.
- lifecycle/runtime/deploy/recovery.
- planner/executor/reviewer contract or context-brief schema.
- contracts/API/schema/shared types/data migration.
- Behavior / Commitments / user-visible behavior.
- secrets/safety/security/auth.
- concurrency/retry/cache/error handling.
- any risk observation from Lens Swarm, critic, reviewer, implementer, or executor.
</mandatory-reviewer-triggers>

<reporting>
Batch summary and terminal implementation record must include reviewer coverage: reviewed tasks, skipped low-risk tasks, skip reasons, and tasks forced to reviewer due to risk observations. The user should not have to infer which tasks skipped reviewer.
</reporting>
</review-policy-execution>
```

Implementation instruction: add this near executor's batch execution / reviewer cycle rules and include review policy in the context-brief passed to implementers/reviewers.

**Verify:** `bun test tests/agents/executor-review-policy.test.ts`
**Commit:** `feat(executor): add whitelist-based reviewer skip policy`

### Task 3.3: Cross-surface Lens Swarm drift guard tests
**File:** `tests/agents/lens-swarm-drift-guard.test.ts`
**Test:** self (test-only drift guard)
**Depends:** 1.2, 2.2, 2.3, 2.4, 2.5, 3.2
**Domain:** general
**Atlas-impact:** none

Review policy: **low-risk skip eligible** only if executor verifies this is test-only and no risk observation exists; otherwise reviewer mandatory.

This test is the final contract net: it ensures the design's workflow-sensitive strings are present across docs and all agent prompts without creating a new byte-identical mirror.

```typescript
import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { brainstormScoutAgent } from "@/agents/brainstorm-scout";
import { brainstormerAgent } from "@/agents/brainstormer";
import { primaryAgent as commanderAgent } from "@/agents/commander";
import { executorAgent } from "@/agents/executor";
import { LENS_SWARM_PROTOCOL } from "@/agents/lens-swarm-protocol";
import { plannerAgent } from "@/agents/planner";
import { reviewerAgent } from "@/agents/reviewer";

const ROOT = join(__dirname, "..", "..");
const AGENTS_MD = readFileSync(join(ROOT, "AGENTS.md"), "utf-8");

describe("Lens Swarm drift guard", () => {
  it("keeps shared protocol injected into scout and coordinator prompts", () => {
    expect(brainstormScoutAgent.prompt).toContain(LENS_SWARM_PROTOCOL);
    expect(brainstormerAgent.prompt).toContain(LENS_SWARM_PROTOCOL);
    expect(commanderAgent.prompt).toContain(LENS_SWARM_PROTOCOL);
  });

  it("keeps Discovery Swarm on brainstormer only", () => {
    expect(brainstormerAgent.prompt).toContain("Discovery Swarm");
    expect(brainstormerAgent.prompt).toContain("before planner");
    expect(commanderAgent.prompt).not.toContain("<discovery-swarm-before-planner");
  });

  it("keeps Adversarial Swarm and critic compatibility in both coordinators", () => {
    for (const prompt of [brainstormerAgent.prompt ?? "", commanderAgent.prompt ?? ""]) {
      expect(prompt).toContain("Adversarial Swarm");
      expect(prompt).toContain("explicit critic-role compatibility");
      expect(prompt).toContain("redteam");
      expect(prompt).toContain("yagni");
    }
  });

  it("keeps planner/executor/reviewer review policy vocabulary aligned", () => {
    for (const prompt of [plannerAgent.prompt ?? "", executorAgent.prompt ?? "", reviewerAgent.prompt ?? ""]) {
      expect(prompt).toContain("review policy");
      expect(prompt).toContain("risk observation");
      expect(prompt).toContain("mandatory");
    }

    expect(plannerAgent.prompt).toContain("reviewer-skip eligible");
    expect(executorAgent.prompt).toContain("review skipped: low-risk whitelist");
    expect(reviewerAgent.prompt).toContain("missing review policy");
  });

  it("keeps AGENTS.md mirror aligned with key workflow terms", () => {
    expect(AGENTS_MD).toContain("Lens Swarm protocol");
    expect(AGENTS_MD).toContain("brainstorm-scout");
    expect(AGENTS_MD).toContain("Discovery Swarm");
    expect(AGENTS_MD).toContain("Adversarial Swarm");
    expect(AGENTS_MD).toContain("whitelist");
    expect(AGENTS_MD).toContain("critic");
  });

  it("does not accidentally route scout through executor output-class", () => {
    const commanderSource = readFileSync(join(ROOT, "src", "agents", "commander.ts"), "utf-8");
    const brainstormerSource = readFileSync(join(ROOT, "src", "agents", "brainstormer.ts"), "utf-8");

    expect(commanderSource).not.toMatch(/<output-class[^>]*agent="brainstorm-scout"/);
    expect(brainstormerSource).not.toMatch(/<output-class[^>]*agent="brainstorm-scout"/);
  });
});
```

**Verify:** `bun test tests/agents/lens-swarm-drift-guard.test.ts`
**Commit:** `test(agents): guard lens swarm workflow contract drift`
