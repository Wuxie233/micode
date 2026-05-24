---
title: 分层工作流与 Skill 创建路由
tags: [atlas, behavior]
sources:
  - thoughts:thoughts/shared/designs/2026-05-24-layered-workflow-skill-creator-design.md
  - thoughts:thoughts/shared/plans/2026-05-24-layered-workflow-skill-creator.md
  - code:AGENTS.md
  - code:src/agents/global-kernel-boundary.ts
  - code:src/agents/skill-creator-routing.ts
  - code:src/agents/project-scoped-skill-incubation.ts
  - code:src/agents/workflow-self-audit.ts
---
# 分层工作流与 Skill 创建路由

## 用户可见行为

- micode 把工作流规则分为三层：`global=boundary` 常驻安全边界，`skill=method` 按需加载领域方法，`agent=free reasoning` 在边界内自由推理。
- 显式 skill 创建 / 优化 / 封装请求默认走全局 `skill-creator` 方法，而不是让 primary agent 临时手写松散 `SKILL.md`。
- project-scoped skill candidate 只有通过 `repeat-evidence`、`stable-steps`、`trigger-boundary`、`safety-scan`、`basic-verification` 五项质量门槛后，才允许晋升为 project-active；进一步推广到全局 skill 必须满足更强条件并由用户显式确认。
- `workflow-self-audit` 只在常规 agent checkpoint 观察重复 workflow 摩擦，并把它作为 Project Memory lesson、atlas risk、project skill candidate 或终态建议输出；它不是后台 daemon，也不会静默改全局配置。
- primary agent 终态汇报不列「本轮读取的 skill 清单」或 `Skills read:` 等内部 skill 加载过程，只呈现效果、验收、限制和需要用户决策的事项。

## 验收方式

- `bun test tests/agents/skill-creator-routing.test.ts tests/agents/global-kernel-boundary.test.ts tests/agents/workflow-self-audit.test.ts` 应通过。
- `bun test tests/agents/project-skill-promotion-gate.test.ts tests/agents/project-skill-promotion-gate-coverage.test.ts tests/agents/global-promotion-gate.test.ts` 应通过。
- `bun test tests/agents/no-skill-read-list.test.ts tests/agents/no-skill-read-list-coverage.test.ts` 应通过。
- `bun test tests/agents/agents-md-layered-workflow.test.ts tests/agents/agents-md-skill-creator-routing.test.ts tests/agents/agents-md-project-skill-promotion-gate.test.ts` 应通过。

## 边界

- 不引入 micode 自己的 native skill loader、并行 skill scanning 或 runtime skill body 注入。
- 不把 `secret`、`remote write`、`restart`、`force-push`、`destructive` 等 hard-kernel 安全边界下沉成可选 skill。
- 不允许 project skill 静默污染全局 skill；global-promotion 必须由用户确认。

## 链接

- [[头脑风暴到计划到实现工作流]] 是本行为所在的主工作流。
- [[质量门禁]] 承载本行为的 drift-guard tests。
