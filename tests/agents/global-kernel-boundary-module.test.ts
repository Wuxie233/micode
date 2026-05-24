import { describe, expect, it } from "bun:test";

import { GLOBAL_KERNEL_BOUNDARY_PROTOCOL } from "@/agents/global-kernel-boundary";
import { GLOBAL_KERNEL_BOUNDARY_TOKENS } from "@/agents/layered-workflow-constants";

describe("GLOBAL_KERNEL_BOUNDARY_PROTOCOL", () => {
  it("declares a balanced global-kernel-boundary block", () => {
    expect(GLOBAL_KERNEL_BOUNDARY_PROTOCOL).toContain("<global-kernel-boundary");
    expect(GLOBAL_KERNEL_BOUNDARY_PROTOCOL).toContain("</global-kernel-boundary>");
  });

  it("contains every canonical token from layered-workflow-constants", () => {
    for (const token of GLOBAL_KERNEL_BOUNDARY_TOKENS) {
      expect(GLOBAL_KERNEL_BOUNDARY_PROTOCOL).toContain(token);
    }
  });

  it("declares the three-layer split with all three roles", () => {
    expect(GLOBAL_KERNEL_BOUNDARY_PROTOCOL).toContain("global=boundary");
    expect(GLOBAL_KERNEL_BOUNDARY_PROTOCOL).toContain("skill=method");
    expect(GLOBAL_KERNEL_BOUNDARY_PROTOCOL).toContain("agent=free reasoning");
  });

  it("declares that hard-kernel items are never demotable to optional skill", () => {
    expect(GLOBAL_KERNEL_BOUNDARY_PROTOCOL).toContain("never demotable to optional skill");
    expect(GLOBAL_KERNEL_BOUNDARY_PROTOCOL).toContain("always-on");
  });
});
