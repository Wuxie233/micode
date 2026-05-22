import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const COMMANDER_SOURCE = readFileSync(join(__dirname, "..", "..", "src", "agents", "commander.ts"), "utf-8");
const BRAINSTORMER_SOURCE = readFileSync(join(__dirname, "..", "..", "src", "agents", "brainstormer.ts"), "utf-8");

const effectFirstBlock = (source: string): string =>
  source.match(/<effect-first-reporting[\s\S]*?<\/effect-first-reporting>/)?.[0] ?? "";
const decisionCentricBlock = (source: string): string =>
  source.match(/<decision-centric-reporting[\s\S]*?<\/decision-centric-reporting>/)?.[0] ?? "";

describe("decision-centric reporting prompt rule", () => {
  for (const [name, source] of [
    ["commander", COMMANDER_SOURCE],
    ["brainstormer", BRAINSTORMER_SOURCE],
  ] as const) {
    it(`${name} declares a decision-centric-reporting sub-block inside effect-first-reporting`, () => {
      const effectFirst = effectFirstBlock(source);
      const decisionCentric = decisionCentricBlock(source);

      expect(effectFirst).not.toBe("");
      expect(decisionCentric).not.toBe("");
      expect(effectFirst).toContain(decisionCentric);
    });

    it(`${name} places the sub-block after 预期表现 and before 你可以怎么验收`, () => {
      const effectFirst = effectFirstBlock(source);
      const expectedOpen = effectFirst.indexOf('<section name="预期表现">');
      const expectedClose = effectFirst.indexOf("</section>", expectedOpen);
      const decisionOpen = effectFirst.indexOf("<decision-centric-reporting");
      const acceptanceOpen = effectFirst.indexOf('<section name="你可以怎么验收">');

      expect(expectedOpen).toBeGreaterThan(-1);
      expect(expectedClose).toBeGreaterThan(expectedOpen);
      expect(decisionOpen).toBeGreaterThan(expectedClose);
      expect(decisionOpen).toBeLessThan(acceptanceOpen);
    });
  }

  it("commander and brainstormer sub-blocks are byte-identical", () => {
    expect(decisionCentricBlock(COMMANDER_SOURCE)).not.toBe("");
    expect(decisionCentricBlock(COMMANDER_SOURCE)).toBe(decisionCentricBlock(BRAINSTORMER_SOURCE));
  });

  it("requires the 用户判断点 content fields and omission path", () => {
    const body = decisionCentricBlock(COMMANDER_SOURCE);

    expect(body).toContain("用户判断点");
    expect(body).toContain("判断点 | 默认推荐 | 不干预后果 | 影响判断的信息");
    expect(body).toContain("用户需要判断什么");
    expect(body).toContain("默认推荐");
    expect(body).toContain("不干预的后果");
    expect(body).toContain("影响判断的关键信息");
    expect(body).toContain("没有非平凡判断点时省略本子结构");
  });

  it("keeps decision-centric reporting as an effect-first content sub-rule", () => {
    const body = decisionCentricBlock(COMMANDER_SOURCE);

    expect(body).toContain("effect-first");
    expect(body).toContain("不引入新 section 标题");
    expect(body).toContain("byte-identical");
    expect(body).toContain("纯查询、纯状态、单一 yes/no 确认类终态可以跳过");
  });
});
