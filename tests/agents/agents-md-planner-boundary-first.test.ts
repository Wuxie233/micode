import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const AGENTS_MD = readFileSync(join(__dirname, "..", "..", "AGENTS.md"), "utf-8");

const PLANNER_BOUNDARY_SECTION =
  AGENTS_MD.match(/^## Planner Boundary-First Task Contract[\s\S]*?(?=^## |\Z)/m)?.[0] ?? "";

describe("project AGENTS.md: Planner Boundary-First Task Contract section", () => {
  it("contains the canonical section heading", () => {
    expect(AGENTS_MD).toContain("## Planner Boundary-First Task Contract");
    expect(PLANNER_BOUNDARY_SECTION).not.toBe("");
  });

  it("documents the three mandatory coupling/reuse task fields", () => {
    expect(PLANNER_BOUNDARY_SECTION).toContain("Coupling surface");
    expect(PLANNER_BOUNDARY_SECTION).toContain("Reused wheels");
    expect(PLANNER_BOUNDARY_SECTION).toContain("New wheel justification");
    expect(PLANNER_BOUNDARY_SECTION).toContain("no new wheel");
  });

  it("states boundary-first precedence outranks file-count parallelism", () => {
    expect(PLANNER_BOUNDARY_SECTION).toContain("semantic / coupling / reuse / contract boundaries");
    expect(PLANNER_BOUNDARY_SECTION).toContain("one-file");
    expect(PLANNER_BOUNDARY_SECTION).toContain("maximum-parallelism");
    expect(PLANNER_BOUNDARY_SECTION).toMatch(/MUST.*batch|合并为同一 task/);
  });

  it("documents executor context-brief propagation and plan-unfit blocking", () => {
    expect(PLANNER_BOUNDARY_SECTION).toContain("<context-brief><confirmed>");
    expect(PLANNER_BOUNDARY_SECTION).toContain("Plan unfit: missing <field>");
    expect(PLANNER_BOUNDARY_SECTION).toContain("不允许 implementer / reviewer 凭猜测补全");
  });

  it("documents reviewer coupling/reuse enforcement categories and mandatory surfaces", () => {
    expect(PLANNER_BOUNDARY_SECTION).toContain("<coupling-reuse-review>");
    expect(PLANNER_BOUNDARY_SECTION).toContain("surface-crossed");
    expect(PLANNER_BOUNDARY_SECTION).toContain("wheel-bypassed");
    expect(PLANNER_BOUNDARY_SECTION).toContain("undeclared-wheel");
    expect(PLANNER_BOUNDARY_SECTION).toContain("wheel-scope-exceeded");
    expect(PLANNER_BOUNDARY_SECTION).toContain("plan-unfit");
    expect(PLANNER_BOUNDARY_SECTION).toContain("mandatory-reviewer-surfaces");
  });

  it("keeps the scope limited to prompt/mirror/tests and avoids runtime-flow expansion", () => {
    expect(PLANNER_BOUNDARY_SECTION).toContain("prompt / AGENTS.md 镜像 / 对应 drift-guard test");
    expect(PLANNER_BOUNDARY_SECTION).toContain("不动 `spawn_agent` runtime");
    expect(PLANNER_BOUNDARY_SECTION).toContain("不动 batch-first parallel fan-out");
    expect(PLANNER_BOUNDARY_SECTION).toContain("不动 Promise.allSettled 执行语义");
    expect(PLANNER_BOUNDARY_SECTION).toContain("No executor/planner/reviewer flow changes");
  });

  it("references the current or planned drift guard tests without stale field-count wording", () => {
    expect(PLANNER_BOUNDARY_SECTION).toContain("tests/agents/planner-boundary-first.test.ts");
    expect(PLANNER_BOUNDARY_SECTION).toContain("tests/agents/executor-boundary-context-brief.test.ts");
    expect(PLANNER_BOUNDARY_SECTION).toContain("tests/agents/reviewer-coupling-reuse.test.ts");
    expect(PLANNER_BOUNDARY_SECTION).toContain("tests/agents/agents-md-planner-boundary-first.test.ts");
    expect(PLANNER_BOUNDARY_SECTION).toMatch(/现有\/计划中的 grep-based 测试|existing\/planned grep-based tests/);

    expect(AGENTS_MD).not.toContain(
      "不引入新 task 字段（plan task 仍是 File / Test / Depends / Domain / Atlas-impact）",
    );
  });
});
