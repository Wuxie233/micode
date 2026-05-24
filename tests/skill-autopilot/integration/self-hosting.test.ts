import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { runAutopilot } from "@/skill-autopilot/runner";
import { config } from "@/utils/config";

let runtimeInstallPath: string;
let originalRuntimeInstallPath: string;

beforeEach(() => {
  runtimeInstallPath = mkdtempSync(join(tmpdir(), "skill-autopilot-runtime-"));
  originalRuntimeInstallPath = config.skillAutopilot.runtimeInstallPath;
  (config.skillAutopilot as { runtimeInstallPath: string }).runtimeInstallPath = runtimeInstallPath;
});

afterEach(() => {
  (config.skillAutopilot as { runtimeInstallPath: string }).runtimeInstallPath = originalRuntimeInstallPath;
  rmSync(runtimeInstallPath, { recursive: true, force: true });
});

describe("self-hosting boundary", () => {
  it("skips when cwd equals the runtime install path", async () => {
    const r = await runAutopilot({
      cwd: runtimeInstallPath,
      projectId: "p",
      issueNumber: 27,
      now: 1,
      resolveProjectId: async () => ({ projectId: "p", source: "git_remote", degraded: false }),
    });
    expect(r.skipped).toBe(true);
    expect(r.skippedReason).toMatch(/runtime install/);
    expect(existsSync(join(runtimeInstallPath, ".opencode/skills/.state.json"))).toBe(false);
  });

  it("skips when cwd is a sub-directory of the runtime install path", async () => {
    const r = await runAutopilot({
      cwd: join(runtimeInstallPath, "src/skill-autopilot"),
      projectId: "p",
      issueNumber: 27,
      now: 1,
      resolveProjectId: async () => ({ projectId: "p", source: "git_remote", degraded: false }),
    });
    expect(r.skipped).toBe(true);
  });
});
