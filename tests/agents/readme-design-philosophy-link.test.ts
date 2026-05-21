import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const README_MD = readFileSync(join(__dirname, "..", "..", "README.md"), "utf-8");

describe("README Design Philosophy Driven Workflow v1 link", () => {
  it("documents the Design Philosophy Driven Workflow v1 feature", () => {
    expect(README_MD).toContain("### Design Philosophy Driven Workflow v1");
  });

  it("links to the AGENTS mirror and design document", () => {
    expect(README_MD).toContain(
      "[`AGENTS.md` 的 `Design Philosophy Driven Workflow v1` 段](./AGENTS.md)",
    );
    expect(README_MD).toContain(
      "[`2026-05-21-design-philosophy-driven-workflow-v1-design.md`](./thoughts/shared/designs/2026-05-21-design-philosophy-driven-workflow-v1-design.md)",
    );
  });
});
