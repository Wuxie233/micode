import { describe, expect, it } from "bun:test";
import { renderWorkingSetSection, type WorkingSetRenderInput } from "@/agents/context-capsule/working-set";

const empty: WorkingSetRenderInput = {
  freshSnapshots: [],
  staleHints: [],
  priorQueries: [],
  doNotRepeat: [],
  rejectedHypotheses: [],
};

describe("renderWorkingSetSection", () => {
  it("emits all five subsections with 'none' when empty", () => {
    const out = renderWorkingSetSection(empty);
    expect(out).toContain("## Working Set");
    expect(out).toContain("### Source Snapshots\n\n- none");
    expect(out).toContain("### Stale Hints\n\n- none");
    expect(out).toContain("### Prior Queries\n\n- none");
    expect(out).toContain("### Do Not Repeat\n\n- none");
    expect(out).toContain("### Rejected Hypotheses\n\n- none");
  });

  it("renders fresh full-body source snapshot as fenced block with path", () => {
    const out = renderWorkingSetSection({
      ...empty,
      freshSnapshots: [{ path: "src/a.ts", content: "export const a = 1;\n", kind: "full" }],
    });
    expect(out).toContain("```src/a.ts\nexport const a = 1;\n\n```");
  });

  it("renders excerpt snapshot with line-range and summary comment", () => {
    const out = renderWorkingSetSection({
      ...empty,
      freshSnapshots: [
        {
          path: "src/b.ts",
          content: "  return foo();",
          kind: "excerpt",
          lineRange: [12, 14],
          summary: "early return branch",
        },
      ],
    });
    expect(out).toContain('<!-- excerpt lines=12-14 summary="early return branch" -->');
    expect(out).toContain("```src/b.ts\n  return foo();\n```");
  });

  it("renders stale hints with evidence + summary, NEVER inlines content", () => {
    const out = renderWorkingSetSection({
      ...empty,
      staleHints: [
        { path: "src/x.ts", evidence: "hash-mismatch", summary: "old factory function" },
        { path: "src/y.ts", evidence: "missing", summary: undefined },
      ],
    });
    expect(out).toContain("- `src/x.ts` — evidence: hash-mismatch; summary: old factory function");
    expect(out).toContain("- `src/y.ts` — evidence: missing; summary: (none)");
    // negative: should not embed any code fence in stale hints section
    const staleBlock = out.slice(out.indexOf("### Stale Hints"), out.indexOf("### Prior Queries"));
    expect(staleBlock.includes("```")).toBe(false);
  });

  it("renders prior queries / do-not-repeat / rejected hypotheses as bullet lists", () => {
    const out = renderWorkingSetSection({
      ...empty,
      priorQueries: ["grep handler"],
      doNotRepeat: ["re-grep auth"],
      rejectedHypotheses: ["bug not in router"],
    });
    expect(out).toContain("### Prior Queries\n\n- grep handler");
    expect(out).toContain("### Do Not Repeat\n\n- re-grep auth");
    expect(out).toContain("### Rejected Hypotheses\n\n- bug not in router");
  });
});
