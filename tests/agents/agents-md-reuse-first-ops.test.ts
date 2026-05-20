import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const AGENTS_MD = readFileSync(join(__dirname, "..", "..", "AGENTS.md"), "utf-8");

describe("AGENTS.md Reuse-First Ops Preflight section (issue #110)", () => {
  it("section exists with the canonical heading", () => {
    expect(AGENTS_MD).toMatch(/^##\s+Reuse-First Ops Preflight/m);
  });

  it("names both entry points (executor-direct and investigator)", () => {
    // Check inside the section body, not just the heading or unrelated mentions.
    const sectionMatch = AGENTS_MD.match(
      /##\s+Reuse-First Ops Preflight[\s\S]*?(?=\n##\s+|$)/,
    );
    expect(sectionMatch).not.toBeNull();
    const section = sectionMatch?.[0] ?? "";
    expect(section).toContain("executor-direct");
    expect(section).toContain("investigator");
  });

  it("names project_memory_lookup and atlas_lookup as preflight tools", () => {
    const sectionMatch = AGENTS_MD.match(
      /##\s+Reuse-First Ops Preflight[\s\S]*?(?=\n##\s+|$)/,
    );
    const section = sectionMatch?.[0] ?? "";
    expect(section).toContain("project_memory_lookup");
    expect(section).toContain("atlas_lookup");
  });

  it("names the failed-match vocabulary", () => {
    const sectionMatch = AGENTS_MD.match(
      /##\s+Reuse-First Ops Preflight[\s\S]*?(?=\n##\s+|$)/,
    );
    const section = sectionMatch?.[0] ?? "";
    expect(section).toContain("Project Memory observation: stale-suspected");
  });

  it("lists all five Project Memory ops prose fields", () => {
    const sectionMatch = AGENTS_MD.match(
      /##\s+Reuse-First Ops Preflight[\s\S]*?(?=\n##\s+|$)/,
    );
    const section = sectionMatch?.[0] ?? "";
    expect(section).toContain("applies_when");
    expect(section).toContain("evidence_pointer");
    expect(section).toContain("safe_recheck_command");
    expect(section).toContain("invalidation_triggers");
    expect(section).toContain("last_verified_at");
  });

  it("explicitly preserves leaf-agent brief-first boundary", () => {
    const sectionMatch = AGENTS_MD.match(
      /##\s+Reuse-First Ops Preflight[\s\S]*?(?=\n##\s+|$)/,
    );
    const section = sectionMatch?.[0] ?? "";
    expect(section).toMatch(/brief-first|role-of-leaf-agents|不下沉到 leaf/);
  });

  it("explicitly preserves destructive / restart / commit / push / deploy authorization", () => {
    const sectionMatch = AGENTS_MD.match(
      /##\s+Reuse-First Ops Preflight[\s\S]*?(?=\n##\s+|$)/,
    );
    const section = sectionMatch?.[0] ?? "";
    // At least one of these must be named.
    expect(section).toMatch(/destructive|restart|commit|push|deploy/);
    expect(section).toMatch(/授权|authorization/i);
  });

  it("explicitly preserves mutation / reviewer targeted-read", () => {
    const sectionMatch = AGENTS_MD.match(
      /##\s+Reuse-First Ops Preflight[\s\S]*?(?=\n##\s+|$)/,
    );
    const section = sectionMatch?.[0] ?? "";
    expect(section).toMatch(/targeted-read/);
  });

  it("names the four prompt single-source files for drift guard", () => {
    const sectionMatch = AGENTS_MD.match(
      /##\s+Reuse-First Ops Preflight[\s\S]*?(?=\n##\s+|$)/,
    );
    const section = sectionMatch?.[0] ?? "";
    expect(section).toContain("src/agents/executor-direct.ts");
    expect(section).toContain("src/agents/investigator.ts");
    expect(section).toContain("src/agents/project-memory-protocol.ts");
    expect(section).toContain("src/agents/atlas-mental-model.ts");
  });

  it("explicitly declares no new byte-identical mirror is introduced", () => {
    const sectionMatch = AGENTS_MD.match(
      /##\s+Reuse-First Ops Preflight[\s\S]*?(?=\n##\s+|$)/,
    );
    const section = sectionMatch?.[0] ?? "";
    expect(section).toMatch(/不引入新 byte-identical mirror|markdown-only 镜像/);
  });
});
