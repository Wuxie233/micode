import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const AGENTS_MD = readFileSync(join(__dirname, "..", "..", "AGENTS.md"), "utf-8");

function extractSection(markdown: string, heading: string): string {
  const start = markdown.indexOf(`## ${heading}`);
  expect(start, `missing section: ${heading}`).toBeGreaterThanOrEqual(0);

  const rest = markdown.slice(start);
  const next = rest.slice(1).search(/\n##\s+/);
  return next === -1 ? rest : rest.slice(0, next + 1);
}

describe("project AGENTS.md: Working-set Context Capsule section", () => {
  const section = extractSection(AGENTS_MD, "Working-set Context Capsule (v4)");

  it("contains the canonical heading and describes the working-set boundary", () => {
    expect(section).toContain("## Working-set Context Capsule (v4)");
    expect(section).toContain("working-set");
    expect(section).toContain("Context Capsule");
    expect(section).toContain("not durable knowledge");
  });

  it("lists the working-set context payload fields", () => {
    expect(section).toContain("source snapshots");
    expect(section).toContain("source hashes");
    expect(section).toContain("prior targeted reads");
    expect(section).toContain("prior searches");
    expect(section).toContain("do-not-repeat hints");
    expect(section).toContain("rejected hypotheses");
  });

  it("documents the context-rich-first default for safe project source context", () => {
    expect(section).toContain("context-rich-first");
    expect(section).toContain("宁多不少");
    expect(section).toContain("hash-matched");
    expect(section).toContain("project-relevant");
    expect(section).toContain("secret-safe");
    expect(section).toContain("large copied file content");
  });

  it("allows read-only hash-matched sufficient snapshots to skip exact rereads", () => {
    expect(section).toMatch(/read[- ]only|只读/);
    expect(section).toMatch(/hash[- ]matched|哈希匹配/);
    expect(section).toMatch(/sufficient|足够/);
    expect(section).toMatch(/skip|跳过/);
  });

  it("requires targeted reads before mutation and reviewer approval", () => {
    expect(section).toMatch(
      /Mutation implementers MUST targeted-read|mutation.*targeted-read|变更.*targeted read|编辑前.*targeted/,
    );
    expect(section).toMatch(/Reviewers MUST targeted-read|reviewer.*targeted-read|评审.*targeted/);
  });

  it("documents stale-hint handling without trusting stale content", () => {
    expect(section).toContain("stale hints");
    expect(section).toMatch(/targeted reread|定向重读/);
    expect(section).toMatch(/not.*trust stale|不要.*信任.*stale|不能.*信任.*过期/);
  });

  it("records Capsule Reuse Metrics fields", () => {
    expect(section).toContain("Capsule Reuse Metrics");
    expect(section).toContain("reused_files");
    expect(section).toContain("skipped_rereads");
    expect(section).toContain("targeted_rereads");
    expect(section).toContain("new_searches");
  });

  it("keeps explicit non-goals and drift guard boundaries", () => {
    expect(section).toMatch(/no automatic cache controller|不引入.*cache controller/);
    expect(section).toMatch(/no stale full bodies|不存.*full bodies|不保存.*全文/);
    expect(section).toMatch(/unbounded dumps|raw logs|Authorization headers/);
    expect(section).toMatch(/no resume_subagent\/lifecycle changes|不改.*resume_subagent.*lifecycle/);
    expect(section).toContain("Drift guard");
    expect(section).toContain("tests/agents/agents-md-context-capsule-working-set.test.ts");
  });
});
