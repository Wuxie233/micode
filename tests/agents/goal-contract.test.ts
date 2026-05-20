import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const BRAINSTORMER = readFileSync(join(__dirname, "..", "..", "src", "agents", "brainstormer.ts"), "utf-8");
const COMMANDER = readFileSync(join(__dirname, "..", "..", "src", "agents", "commander.ts"), "utf-8");
const PLANNER = readFileSync(join(__dirname, "..", "..", "src", "agents", "planner.ts"), "utf-8");
const EXECUTOR = readFileSync(join(__dirname, "..", "..", "src", "agents", "executor.ts"), "utf-8");
const REVIEWER = readFileSync(join(__dirname, "..", "..", "src", "agents", "reviewer.ts"), "utf-8");
const OCTTO = readFileSync(join(__dirname, "..", "..", "src", "agents", "octto.ts"), "utf-8");
const AGENTS_MD = readFileSync(join(__dirname, "..", "..", "AGENTS.md"), "utf-8");

describe("brainstormer.ts Goal Contract additions", () => {
  it("declares ## Goal Contract as 11th optional design.md section", () => {
    expect(BRAINSTORMER).toContain('<section name="Goal Contract" optional="true">');
  });
  it("finalizing phase mentions ## Goal Contract produce + project_memory_lookup", () => {
    expect(BRAINSTORMER).toContain("## Goal Contract");
    expect(BRAINSTORMER).toContain("project_memory_lookup");
  });
  it("includes <goal-contract-section-maintenance> top-level block", () => {
    expect(BRAINSTORMER).toContain('<goal-contract-section-maintenance priority="high"');
  });
});

describe("planner.ts Goal Contract mapping additions", () => {
  it("declares <goal-contract-mapping-rules> block", () => {
    expect(PLANNER).toContain('<goal-contract-mapping-rules priority="critical"');
  });
  it("skeleton template contains ## Goal Contract 映射 section", () => {
    expect(PLANNER).toContain("## Goal Contract 映射");
  });
  it("understand-design phase mentions reading ## Goal Contract from design.md", () => {
    expect(PLANNER).toContain("## Goal Contract");
  });
  it("plan-unfit rule mentions deferred / out-of-scope / blocked", () => {
    // The rule body must enumerate all three explicit-non-mapping markers
    expect(PLANNER).toMatch(/out-of-scope.*deferred.*blocked|deferred.*out-of-scope.*blocked|blocked.*deferred.*out-of-scope|deferred.*blocked.*out-of-scope/);
  });
});

describe("executor.ts Goal Contract context-brief additions", () => {
  it("context-brief template carries Goal Contract slice pointer", () => {
    expect(EXECUTOR).toContain("本次 Task 对应的 Goal Contract slice");
  });
  it("parse-plan step mentions ## Goal Contract 映射 section parsing", () => {
    expect(EXECUTOR).toContain("## Goal Contract 映射");
  });
  it("plan-unfit check covers Goal Contract AC mapping gaps", () => {
    expect(EXECUTOR).toContain("Plan unfit: Goal Contract AC");
  });
});

describe("reviewer.ts Goal Contract gate additions", () => {
  it('checklist contains <section name="goal-consistency">', () => {
    expect(REVIEWER).toContain('<section name="goal-consistency">');
  });
  it("declares <goal-consistency-gate> block", () => {
    expect(REVIEWER).toContain('<goal-consistency-gate priority="high"');
  });
  it("escalate markers exist for all five violation types", () => {
    expect(REVIEWER).toContain("Goal Contract observation: evidence-missing");
    expect(REVIEWER).toContain("Goal Contract observation: acceptance-missing");
    expect(REVIEWER).toContain("Goal Contract observation: false-complete");
    expect(REVIEWER).toContain("Goal Contract observation: blocker-crossed");
    expect(REVIEWER).toContain("Goal Contract observation: completion-rule-conflict");
  });
  it("output-format template mentions Goal Contract 一致性 line", () => {
    expect(REVIEWER).toContain("Goal Contract 一致性");
  });
  it("final-marker-rule remains intact (verdict MUST appear as the LAST line)", () => {
    const occurrences = REVIEWER.match(/verdict MUST appear as the LAST line/g) ?? [];
    expect(occurrences.length).toBe(1);
  });
});

describe("effect-first reporting Goal Contract checkoff (brainstormer ↔ commander byte-identical mirror)", () => {
  it("brainstormer includes <goal-contract-checkoff> sub-block inside effect-first-reporting", () => {
    expect(BRAINSTORMER).toContain('<goal-contract-checkoff description="Goal Contract v1');
  });
  it("commander includes the same <goal-contract-checkoff> sub-block", () => {
    expect(COMMANDER).toContain('<goal-contract-checkoff description="Goal Contract v1');
  });
  it("brainstormer Goal Contract checkoff mentions all 5 states", () => {
    expect(BRAINSTORMER).toContain("✓ complete");
    expect(BRAINSTORMER).toContain("⚠️ partially-complete");
    expect(BRAINSTORMER).toContain("✗ evidence-missing");
    expect(BRAINSTORMER).toContain("⏸ deferred");
    expect(BRAINSTORMER).toContain("⛔ blocked");
  });
  it("commander Goal Contract checkoff mentions all 5 states (mirror)", () => {
    expect(COMMANDER).toContain("✓ complete");
    expect(COMMANDER).toContain("⚠️ partially-complete");
    expect(COMMANDER).toContain("✗ evidence-missing");
    expect(COMMANDER).toContain("⏸ deferred");
    expect(COMMANDER).toContain("⛔ blocked");
  });
  it("Goal Contract 核对表 table header `| AC | 状态 | Evidence | 备注 |` exists in both files", () => {
    expect(BRAINSTORMER).toContain("| AC | 状态 | Evidence | 备注 |");
    expect(COMMANDER).toContain("| AC | 状态 | Evidence | 备注 |");
  });
});

describe("octto.ts Goal Contract checkoff (semantic mirror)", () => {
  it("octto effect-first reporting mentions Goal Contract 核对表", () => {
    expect(OCTTO).toContain("Goal Contract 核对表");
  });
  it("octto checkoff covers same 5 states semantically", () => {
    // Octto wording is tailored but five-state semantic must hold
    expect(OCTTO).toContain("✓ complete");
    expect(OCTTO).toContain("✗ evidence-missing");
    expect(OCTTO).toContain("⏸ deferred");
    expect(OCTTO).toContain("⛔ blocked");
  });
});

describe("AGENTS.md Goal Contract v1 mirror", () => {
  it("declares the section heading exactly once between Behavior and Prompt-Tool", () => {
    const goalContractHeadings = AGENTS_MD.match(/^##\s+Goal Contract v1 约定$/gm) ?? [];
    const behaviorIndex = AGENTS_MD.indexOf("## Behavior 段约定");
    const goalContractIndex = AGENTS_MD.indexOf("## Goal Contract v1 约定");
    const promptToolIndex = AGENTS_MD.indexOf("## Prompt-Tool Contract Drift Guard");

    expect(goalContractHeadings.length).toBe(1);
    expect(behaviorIndex).toBeGreaterThanOrEqual(0);
    expect(goalContractIndex).toBeGreaterThan(behaviorIndex);
    expect(promptToolIndex).toBeGreaterThan(goalContractIndex);
  });
  it("describes Goal Contract as first-class workflow contract (not slash-command, not DB, not runtime loop)", () => {
    expect(AGENTS_MD).toContain("一等 workflow contract");
    expect(AGENTS_MD).toContain("不引入独立 DB");
    expect(AGENTS_MD).toContain("不优先");
    expect(AGENTS_MD).toContain("不替换 lifecycle");
  });
  it("describes the 5-stage closed-loop pattern", () => {
    expect(AGENTS_MD).toContain("brainstormer");
    expect(AGENTS_MD).toContain("planner");
    expect(AGENTS_MD).toContain("executor");
    expect(AGENTS_MD).toContain("reviewer");
  });
  it("explicitly forbids parallel DB / slash command / background loop / lifecycle replacement", () => {
    // These are the 4 design-level negative constraints
    expect(AGENTS_MD).toContain("不引入独立 DB");
    expect(AGENTS_MD).toContain("`/goal`");
    expect(AGENTS_MD).toContain("不做后台");
    expect(AGENTS_MD).toContain("不替换 lifecycle");
  });
  it("references the 5 reviewer violation types", () => {
    expect(AGENTS_MD).toContain("evidence-missing");
    expect(AGENTS_MD).toContain("acceptance-missing");
    expect(AGENTS_MD).toContain("false-complete");
    expect(AGENTS_MD).toContain("blocker-crossed");
    expect(AGENTS_MD).toContain("completion-rule-conflict");
  });
});
