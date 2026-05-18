---
date: 2026-05-19
topic: "Agent-driven working-set Context Capsule reuse"
status: validated
---

## 承诺清单 / Commitments

- 目标是“减少 agent 读文件的次数”，尤其减少同一对话 A→B 连续任务中对已确认工作集文件的重复 exact reread。
- 方案必须保持 agent-driven：不要死机制堆智能；工具只提供证据、快照、护栏和可报告指标，是否复用、重读或新搜索由 agent 根据任务语义决定。
- 用户接受完整文件上下文或大段上下文直接进入 Context Capsule，只要它服务于减少重复读取并保留可验证边界。
- Hash 比对通过时，read-only agent 可以信任 capsule source snapshot，减少 exact reread；hash 不通过、缺失或任务引入新证据时，agent 应 targeted reread。
- Mutation / reviewer 路径仍必须在 editing / reviewing 前 targeted read 相关文件，不能因为 capsule 存在而跳过必要的写前或审前读取。
- 终态报告必须可衡量地呈现复用证据：复用文件、跳过 reread、targeted reread、新搜索。

## Problem Statement

当前 Context Capsule v3 已能在同一 lifecycle / conversation / branch / worktree 边界内提供可复用上下文引用，但主要保存 path + hash 等元信息，不保存足够的文件正文、摘录或工作集证据。因此 capsule 即使判定 fresh，也经常只能告诉 agent “这些文件曾经被确认过”，却不能让后续 read-only agent 直接利用内容完成判断，导致 B 任务仍重复读取 A 任务刚读过的文件。

本设计要解决的不是构建一个自动缓存控制器，而是让 capsule 变成 agent-readable working-set artifact：它携带足够的 source snapshot / excerpt、prior queries、do-not-repeat、rejected hypotheses 和 freshness evidence，让 agent 能在明确护栏下少读文件，同时在需要时主动 targeted reread 或新搜索。

## Constraints

- 不引入自动 cache controller，不让工具替 agent 做语义判断；工具只输出 evidence、freshness、snapshot、stale hint、report metrics。
- Capsule 可包含完整文件上下文或大段上下文，但必须面向 agent 阅读，而不是只面向机器缓存命中。
- Hash matched 的 source snapshot 只给 read-only agent 提供“可以信任并减少 exact reread”的依据，不改变 mutation / reviewer 的强制 targeted read 规则。
- Partial stale 第一版避免注入 stale full bodies：当 hash 不通过或 capsule 部分失效时，只给 agent stale hints、受影响路径和旧摘要，要求 targeted reread 相关文件。
- Prompt contract 覆盖必须完整：planner、commander、brainstormer、octto、executor、Task、spawn_agent 都需要知道如何消费、传递或报告 capsule reuse。
- 报告需要可度量，至少区分 reused files、skipped rereads、targeted rereads、new searches，避免只写“使用了 capsule”的空泛结论。
- 设计保持高层，不在本阶段落代码、不指定具体实现细节到函数级。

## Approach

选择方案：agent-readable working-set artifact，而不是 automatic cache controller。

Context Capsule 继续由工具层负责构建、查找和 freshness evidence，但 capsule body 需要从“只有路径和 hash 的索引”升级为“agent 可直接阅读的工作集上下文包”。它可以包含 hash-matched source snapshots / excerpts、上一次任务确认过的事实、prior queries、do-not-repeat、rejected hypotheses、以及 stale / missing / out-of-scope 提示。

后续 agent 的默认行为是：先读 capsule，判断当前任务是否被 capsule 覆盖；如果 read-only 且 hash matched 且内容足够，就复用 snapshot 并跳过 exact reread；如果内容不足、hash 不匹配、路径缺失、任务要求 mutation / review，或出现新证据需求，就 targeted reread 相关文件；如果问题超出 capsule 工作集，再进行新搜索。

Discovery / Adversarial synthesis 采纳点：

- 当前 v3 stores only path+hash, not body，导致 fresh but low reuse。
- Capsule body 需要 source snapshots / excerpts，才能真正减少后续读取。
- Capsule 需要 do-not-repeat / prior queries / rejected hypotheses，但这些只是 agent 判断材料，不是硬性禁止搜索。
- Prompt contract 必须覆盖 planner / commander / brainstormer / octto / executor / Task / spawn_agent，避免某些入口不知道 capsule 存在或误用。
- Partial stale 第一版不注入 stale full bodies，只给 stale hints 并要求 targeted reread。
- 终态报告要展示 reused files、skipped rereads、targeted rereads、new searches。

## Architecture

整体架构分为三层：

1. Capsule discovery layer：根据 lifecycle / conversation / branch / worktree 查找最新可复用 capsule，并计算 source freshness evidence。
2. Working-set capsule layer：在 capsule body 内呈现 agent-readable 内容，包括 source snapshots / excerpts、confirmed facts、prior queries、do-not-repeat、rejected hypotheses、source hash 状态和 partial stale hints。
3. Agent contract layer：各入口 prompt 明确消费规则、传递规则和报告规则，让 agent 自主决定 reuse / targeted reread / new search。

关键边界是：freshness evidence 只回答“source 是否还是同一个内容”，不回答“当前任务是否足够使用这些内容”。后者由 agent 结合任务目标、角色和风险判断。read-only agent 可以在 hash matched 且 coverage sufficient 时少读；mutation / reviewer agent 必须在相关文件上 targeted read 后才能编辑或评审。

## Components

- Working-set Context Capsule：保存当前任务的可复用工作集正文或大段摘录、路径、hash、摘要、确认事实和适用边界。
- Source snapshot / excerpt：面向 agent 阅读的文件内容材料；hash matched 时可作为 read-only 判断依据。
- Freshness evidence：每个 source 的 hash match / mismatch / missing / unknown 状态，用于决定是否可复用或需要 targeted reread。
- Stale hints：当 partial stale 出现时，只暴露受影响路径、旧摘要和重读建议，不把 stale full body 直接注入 agent 上下文。
- Prior query / do-not-repeat / rejected hypothesis block：记录上一轮已经查过、已经排除或不值得重复的方向，减少重复搜索；但 agent 可在新证据出现时覆盖该建议。
- Prompt contract coverage：planner、commander、brainstormer、octto、executor、Task、spawn_agent 的提示词都需要说明 capsule 的读取、信任边界、强制重读边界和终态报告字段。
- Reuse metrics：记录或汇总 reused files、skipped rereads、targeted rereads、new searches，供终态报告呈现。

## Data Flow

1. A 任务完成时，agent / 工具根据实际工作集构建 Context Capsule，写入 source snapshots / excerpts、source hash、confirmed facts、prior queries、do-not-repeat、rejected hypotheses 和适用边界。
2. B 任务开始时，入口 agent 查找同 lifecycle / conversation / branch / worktree 下最新可复用 capsule，并读取 freshness evidence。
3. Agent 对照当前任务判断 capsule coverage：若任务目标、文件范围和证据需求被覆盖，则优先复用；若只覆盖一部分，则复用 matched 部分，对缺口 targeted reread 或新搜索。
4. 对 hash matched 且内容足够的 read-only 文件，agent 可信任 snapshot，跳过 exact reread，并在报告中计入 skipped rereads。
5. 对 hash mismatch / missing / unknown / stale hinted 的文件，agent 不使用旧 full body，改为 targeted reread 并更新判断。
6. 对 mutation / reviewer 任务，即使 capsule 命中，也必须在 edit / review 前 targeted read 相关文件。
7. 终态报告汇总复用证据：哪些文件复用、哪些 reread 被跳过、哪些文件 targeted reread、哪些问题触发新搜索。

## Error Handling

- 找不到 capsule：agent 走现有读取 / 搜索流程，并报告 Capsule status 为 none 或 skipped，而不是报错阻塞。
- Capsule 过期或 hash 不匹配：不注入 stale full bodies；agent 根据 stale hints targeted reread 受影响文件。
- Capsule 内容不足：agent 不假装已验证，应针对缺口读取文件或搜索，并在报告中说明 capsule 只部分复用。
- Capsule 与当前任务角色冲突：mutation / reviewer 优先遵循强制 targeted read 规则；capsule 只作为背景上下文。
- Prior query / do-not-repeat 与新证据冲突：agent 可以重新搜索，但要在报告中说明为什么覆盖旧建议。
- Metrics 无法完整统计：报告 cannot-assess 或 partial，而不是伪造 skipped reread 数量。
- Prompt contract 漏覆盖某入口：该入口应保守退化为现有读取行为，不能依赖未说明的 capsule 语义。

## Testing Strategy

- 单元层验证 capsule body 能携带 source snapshots / excerpts、freshness evidence、prior queries、do-not-repeat、rejected hypotheses 和 stale hints。
- Prompt drift guard 验证 planner / commander / brainstormer / octto / executor / Task / spawn_agent 都包含 capsule reuse contract、mutation / reviewer targeted read 边界、partial stale 处理和 metrics report 要求。
- Freshness 行为测试覆盖 hash matched、hash mismatch、missing source、partial stale 四类状态。
- Read-only reuse 测试验证：hash matched 且 snapshot sufficient 时，B read-only agent 可避免 exact reread，并报告 skipped rereads。
- Mutation / reviewer 边界测试验证：即使命中 capsule，也必须 targeted read before editing / reviewing。
- 终态报告测试验证 reused files、skipped rereads、targeted rereads、new searches 字段存在且能区分部分复用与完全复用。
- 回归测试验证找不到 capsule 或 capsule 不足时，不阻塞任务，只退化到现有读取 / 搜索流程。

## Open Questions

- Full body 与 excerpt 的默认选择阈值是否需要工具层建议，还是完全由构建 capsule 的 agent 自决。
- Metrics 是否只在终态报告中自然语言呈现，还是需要结构化字段供后续工具读取。
- Prior queries / rejected hypotheses 的保留周期是否跟随 capsule lifecycle，还是需要跨 lifecycle 的 Project Memory 升级规则。
- 多个可复用 capsule 同时命中时，第一版是否只选择最新一个，还是允许 agent 合并多个 capsule 的工作集。

## Behavior

- A→B 同一 conversation / lifecycle / branch / worktree 下，B 开始时应优先看到并评估 A 产生的 working-set Context Capsule。
- 当 B 是 read-only subagent，且 capsule 覆盖的文件 hash matched、snapshot / excerpt 足够回答问题时，B 应避免 reread 这些 exact files，直接基于 capsule source snapshot 判断。
- 当 B 遇到 stale / missing / hash mismatch / new-evidence 文件时，只 targeted reread 相关文件，不因为局部失效而重新扫完整工作集。
- 当 B 是 mutation / reviewer 任务时，用户应看到它仍然会在 editing / reviewing 前 targeted read 相关文件，capsule 只减少背景重复读取，不跳过安全边界。
- 终态报告应暴露复用证据：哪些文件被 reused、哪些 rereads 被 skipped、哪些文件发生 targeted reread、是否进行了 new searches。
- 验收方式：连续发起 A→B 两个相关任务，B 的报告中能看到 capsule reuse evidence；改动某个 source 后再发起 B，只看到该文件 targeted reread；发起 reviewer / mutation 任务时仍能看到 targeted read before editing / reviewing。

Atlas 关联：未找到现有 atlas/20-behavior 节点；本次行为应由 executor 在 batch 完成后新增或更新对应行为节点。
