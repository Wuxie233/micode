---
date: 2026-05-19
topic: "Context Capsule warmup before parallel fan-out"
status: validated
---

## 承诺清单 / Commitments

- 捕捉用户担忧：并发 fan-out 虽然带着相同 Context Capsule prefix，但“相同前缀”本身不一定能在第一波并发请求前建立 provider upstream prefix cache；可能需要先发送 capsule prefix，等到 `READY` 后再 fan-out。
- 本设计只讨论 cache warmup，不承诺 session state fork；当前 OpenCode / micode 没有“把一个已 warmed 的 live session 克隆给多个 subagent”的 primitive。
- 选择 optional / agent-driven warmup request：仅在大 capsule + 大 fan-out 或用户显式要求时尝试，小 fan-out 保持原路径。
- Warmup prompt 必须是 byte-identical capsule prefix + 最小指令 `Reply READY only.`，不得包含 task-specific deltas。
- Warmup 必须有阈值、skip reason、latency 与 downstream cache 指标，不能变成默认无脑额外请求。
- Warmup disabled / skipped 时现有 shared-prefix fan-out 行为完全保留。
- 安全边界：不存 secrets / stale full bodies，不声称 fork session，不修改业务文件，不 restart OpenCode。

## Problem Statement

Context Capsule 已能把相同上下文前缀带给并行 subagents，但第一波并发请求同时发出时，provider 可能还没有来得及把这段前缀建立为可复用 upstream prefix cache。结果是：每个 subagent 都携带相同 capsule，却仍可能各自经历 cold prefix 处理，尤其在 capsule 很大、fan-out 数量很高时浪费首轮 latency / tokens。

用户提出的核心担忧是：是否应该先发一次“只有 capsule prefix 的 warmup 请求”，收到 `READY` 后再并发 fan-out，让后续请求更可能命中 provider prefix cache。

本问题不是要复刻或克隆一个已经 warmed 的 OpenCode live session。当前 OpenCode / micode 没有 live warmed session clone primitive；能够设计的是一条可选的、agent-driven 的 upstream cache warmup 预请求。

## Constraints

- 不实现代码；本文件仅是 issue #106 的 validated design。
- 不改变现有 Context Capsule 构建、查找、传递语义；warmup 只是 fan-out 前的可选前置请求。
- 不声称能 fork session state、共享 hidden KV cache 或复制 provider-side conversation state。
- Warmup prompt 只允许 byte-identical capsule prefix + `Reply READY only.`；禁止注入 task-specific deltas，避免把某个子任务内容提前污染 cache。
- Trigger 必须 agent-driven 且有阈值：fresh large capsule、fan-out size 达到阈值、或用户显式要求；small fan-out 默认 skip。
- Warmup disabled / skipped / failed 时必须退化到现有 shared-prefix fan-out 路径。
- Metrics 必须记录 attempted / skipped reason、latency、model / provider（若可得）、downstream cached_tokens（若可得）、fanout size、capsule bytes / token estimate。
- Safety：不存 secrets、不注入 stale full bodies、不写业务文件、不重启 OpenCode、不做 remote mutation。

## Approach

选择方案：**optional / agent-driven warmup request before large parallel fan-out**。

在 executor / coordinator 准备进行大规模并行 fan-out 前，如果本轮 Context Capsule 是 fresh 且足够大，并且 fan-out 数达到阈值，agent 可以先向同一目标 model / provider 发送一次 warmup request。该请求只包含与后续 subagent prompt 完全相同的 capsule prefix，以及最小指令：

```text
Reply READY only.
```

收到 `READY` 或请求结束后，再发起原有 fan-out。后续 subagent 仍收到自己的完整任务 prompt；warmup 不替代任务执行，也不改变 subagent 会话独立性。

放弃方案：

1. **默认所有 fan-out 都 warmup** —— 拒绝；小 capsule / 小 fan-out 的额外 round trip 可能得不偿失。
2. **warmup 携带任务摘要或 delta** —— 拒绝；这会破坏 prefix byte-identical，并可能把某个任务语义污染给其它 subagents。
3. **声明 warmed session fork** —— 拒绝；当前 runtime 没有这样的 primitive，设计只能依赖 provider 对相同 prefix 的缓存能力。

## Architecture

架构上新增一个轻量的 warmup decision point，位于 Context Capsule 注入之后、parallel fan-out 之前：

```text
Context Capsule resolved/built
        │
        ▼
Warmup decision: enabled? fresh? large? fanout >= threshold? explicit user request?
        │
        ├─ skip ───────────────► existing parallel fan-out
        │
        └─ attempt warmup ─────► wait READY / timeout / failure
                                  │
                                  ▼
                            existing parallel fan-out
```

Warmup 的职责只是在 provider 层尝试建立 shared prefix cache。它不创建 reusable session object，不共享 subagent hidden state，不改变 `spawn_agent` / Task / executor-direct 的会话边界。

## Components

- Warmup decision policy：根据 capsule freshness、capsule bytes / token estimate、fanout size、agent 判断和用户显式要求决定 attempt / skip。
- Warmup request builder：构造 byte-identical capsule prefix + `Reply READY only.`，不附加 task-specific deltas。
- Warmup runner：向目标 model / provider 发起一次最小请求，记录 latency、READY / timeout / failure。
- Metrics collector：记录 `warmup_attempted` 或 `warmup_skipped_reason`、warmup latency、model / provider、downstream `cached_tokens`（若 provider 返回）、fanout size、capsule bytes / token estimate。
- Fan-out path：保持现有并行派发机制；无论 warmup 成功、失败或跳过，都继续使用当前 shared-prefix prompt 结构。

## Data Flow

1. Agent 准备并行 fan-out，并已确定要注入的 Context Capsule prefix。
2. Agent 估算 capsule size（bytes / token estimate）和 fanout size，并检查 warmup 是否启用或用户是否显式要求。
3. 若 capsule 不 fresh、size 太小、fanout 未达阈值、warmup disabled，记录 skipped reason，直接走现有 fan-out。
4. 若满足条件，发送 warmup request：byte-identical capsule prefix + `Reply READY only.`。
5. Warmup 返回 `READY`、超时或失败后，记录 latency / status；失败不阻塞 fan-out。
6. Agent 启动原有并行 fan-out，每个下游请求仍携带同一个 capsule prefix 和各自 task-specific prompt。
7. 若 provider / runtime 暴露 downstream `cached_tokens`，汇总比较 warmup 后首波请求的 cache 命中情况。

## Error Handling

- Warmup disabled：记录 `warmup_skipped_reason=disabled`，行为与现状一致。
- Capsule 不适合 warmup：freshness 不足、size 低于阈值或包含不应发送的内容时 skip，不尝试“修复” capsule。
- Small fan-out：记录 `warmup_skipped_reason=fanout_below_threshold`，避免额外 latency。
- Warmup timeout / non-READY / provider error：记录失败状态，继续现有 fan-out，不重试到阻塞任务。
- Metrics 不可得：标记 unavailable / cannot-assess，不伪造 cached_tokens。
- Safety guard 命中：如检测到 secrets 或 stale full bodies，禁止 warmup，并沿用现有安全降级路径。
- OpenCode restart：不属于恢复手段；任何需要 restart 的判断都必须停止并请求用户确认。

## Testing Strategy

- Policy tests：覆盖 disabled、explicit user request、fresh large capsule + fanout 达阈值、小 fan-out skip、capsule stale skip。
- Prompt construction tests：断言 warmup prompt 由 byte-identical capsule prefix + `Reply READY only.` 组成，不包含 task-specific deltas。
- Regression tests：warmup disabled / skipped / failed 时 fan-out prompt 与现有路径保持一致。
- Metrics tests：断言 attempted / skipped reason、latency、model / provider、downstream cached_tokens（若可得）、fanout size、capsule bytes / token estimate 字段被记录或显式 unavailable。
- Safety tests：secrets / stale full bodies 不进入 warmup；warmup 不写业务文件、不触发 OpenCode restart、不声明 session fork。
- Behavior smoke：模拟大 capsule + 大 fan-out 时先出现 READY warmup，再进入原 fan-out；模拟 small fan-out 时直接跳过 warmup。

## Open Questions

- 初始阈值应如何取值：fan-out >= 3、>= 4，还是由 provider / model 特性决定。
- Capsule “large” 的 token estimate 阈值是否应按模型上下文长度比例计算。
- Warmup timeout 应设多短，才能避免为省 cache 反而增加用户可感知 latency。
- Downstream `cached_tokens` 在不同 provider 上是否稳定可得；若不可得，是否只保留 latency / attempted 指标。
- Warmup 是否只针对同 provider / same model 有意义，跨 provider fan-out 是否应强制 skip。

## Behavior

- 用户可见行为：当 provider 支持 prefix cache、capsule 足够大且 fan-out 足够多时，第一波并发 subagents 更少出现 cold cache miss，整体首轮 fan-out 更可能复用已 warmed 的 capsule prefix。
- 当 warmup disabled、条件不足、provider 不支持或 warmup 失败时，用户看到的行为退回现有 shared-prefix path；任务仍正常并发执行，不因 warmup 阻塞。
- 报告中应能看到 warmup 是否 attempted / skipped 及原因、warmup latency、fanout size、capsule bytes / token estimate，以及 downstream cached_tokens（若可得）。
- 用户不应看到“session fork”或“共享 warmed session clone”的承诺；每个 subagent 仍是独立任务会话。
- Warmup 不会修改项目文件、不会保存秘密、不会注入 stale full bodies、不会重启 OpenCode。

Atlas 关联：未找到现有 atlas/20-behavior 节点；本次行为应由 executor 在 batch 完成后新增或更新对应行为节点。
