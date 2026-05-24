// tests/agents/no-skill-read-list.test.ts
import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { NO_SKILL_READ_LIST_TOKENS } from "@/agents/layered-workflow-constants";

const ROOT = join(__dirname, "..", "..");
const SOURCES = [
  { name: "brainstormer", path: join(ROOT, "src/agents/brainstormer.ts") },
  { name: "commander", path: join(ROOT, "src/agents/commander.ts") },
  { name: "octto", path: join(ROOT, "src/agents/octto.ts") },
] as const;

const FORBIDDEN_LISTING_PATTERN_ANCHOR_GROUPS = [
  {
    name: "本轮 skill read/load/reference listing",
    anchors: [/本轮[\s\S]{0,80}skill[\s\S]{0,80}(读|加载|引用)/i],
  },
  {
    name: "Skills read/loaded/consulted label",
    anchors: [/Skills\??[\s\S]{0,60}(read\|loaded\|consulted|read|loaded|consulted)/i],
  },
  {
    name: "读取 skills label",
    anchors: [/读取[\s\S]{0,80}skills?/i],
  },
  {
    name: "已读 skill 列表 label",
    anchors: [/已读[\s\S]{0,40}skill[\s\S]{0,40}列表/i],
  },
] as const;

function effectFirstBlock(source: string): string {
  return source.match(/<effect-first-reporting[\s\S]*?<\/effect-first-reporting>/)?.[0] ?? "";
}

describe("no-skill-read-list positive presence inside <effect-first-reporting>", () => {
  for (const { name, path } of SOURCES) {
    it(`${name} <effect-first-reporting> contains the required <${NO_SKILL_READ_LIST_TOKENS.requiredBlockTag}> sub-block`, () => {
      const block = effectFirstBlock(readFileSync(path, "utf-8"));
      expect(block).toContain(`<${NO_SKILL_READ_LIST_TOKENS.requiredBlockTag}`);
      expect(block).toContain(`</${NO_SKILL_READ_LIST_TOKENS.requiredBlockTag}>`);
    });
  }
});

describe("no-skill-read-list negative-listing semantics inside <no-skill-read-list>", () => {
  for (const { name, path } of SOURCES) {
    it(`${name} <no-skill-read-list> sub-block declares the negative-listing rule semantically`, () => {
      const block = effectFirstBlock(readFileSync(path, "utf-8"));
      const sub = block.match(/<no-skill-read-list[\s\S]*?<\/no-skill-read-list>/)?.[0] ?? "";
      expect(sub).not.toBe("");

      // The sub-block must explicitly state the negative-listing rule.
      // We check semantic presence (forbidden listing patterns are MENTIONED
      // as forbidden), not absence in the source itself (since the source
      // intentionally DESCRIBES the forbidden patterns for the agent to
      // recognize them).
      expect(sub).toMatch(/(禁止|不应|不要|never|forbidden)[\s\S]{0,80}(skill|读取)/i);
      expect(sub).toMatch(/listing|清单|列表/);
    });
  }
});

describe("no-skill-read-list forbidden listing patterns are documented in the protocol", () => {
  it("keeps one semantic anchor group per canonical forbidden listing regex pattern", () => {
    expect(FORBIDDEN_LISTING_PATTERN_ANCHOR_GROUPS).toHaveLength(
      NO_SKILL_READ_LIST_TOKENS.forbiddenListingPatterns.length,
    );
  });

  for (const { name, path } of SOURCES) {
    it(`${name} sub-block documents at least 2 distinct canonical forbidden listing regex pattern categories`, () => {
      const block = effectFirstBlock(readFileSync(path, "utf-8"));
      const sub = block.match(/<no-skill-read-list[\s\S]*?<\/no-skill-read-list>/)?.[0] ?? "";
      // We don't require the regex source verbatim in the sub-block; we
      // require that at least 2 DISTINCT canonical forbidden pattern
      // categories are recognizably documented. Counting anchor groups avoids
      // false positives where one broad anchor is counted repeatedly.
      const documentedGroups = FORBIDDEN_LISTING_PATTERN_ANCHOR_GROUPS.filter(({ anchors }) =>
        anchors.some((anchor) => anchor.test(sub)),
      );

      expect(documentedGroups.length).toBeGreaterThanOrEqual(2);
    });
  }
});
