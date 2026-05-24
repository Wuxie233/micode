import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(__dirname, "..", "..");
const SOURCES = [
  { name: "brainstormer", path: join(ROOT, "src/agents/brainstormer.ts") },
  { name: "commander", path: join(ROOT, "src/agents/commander.ts") },
  { name: "octto", path: join(ROOT, "src/agents/octto.ts") },
] as const;

describe("no-skill-read-list sub-block presence across all 3 primary agents", () => {
  for (const { name, path } of SOURCES) {
    it(`${name} contains exactly one <no-skill-read-list> sub-block inside <effect-first-reporting>`, () => {
      const src = readFileSync(path, "utf-8");
      const efr = src.match(/<effect-first-reporting[\s\S]*?<\/effect-first-reporting>/);
      expect(efr).not.toBeNull();
      const block = efr?.[0] ?? "";
      const opens = block.match(/<no-skill-read-list[\s>]/g) ?? [];
      const closes = block.match(/<\/no-skill-read-list>/g) ?? [];
      expect(opens).toHaveLength(1);
      expect(closes).toHaveLength(1);
    });
  }

  it("brainstormer and commander <no-skill-read-list> sub-blocks are byte-identical", () => {
    const get = (path: string) =>
      readFileSync(path, "utf-8").match(/<no-skill-read-list[\s\S]*?<\/no-skill-read-list>/)?.[0] ?? "";
    const b = get(join(ROOT, "src/agents/brainstormer.ts"));
    const c = get(join(ROOT, "src/agents/commander.ts"));
    expect(b).toBe(c);
  });
});
