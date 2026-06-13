// tests/plugins/bridge/active-config-loads-bridge.test.ts

import { describe, expect, it } from "bun:test";
import { readFile } from "node:fs/promises";

const CONFIG_PATH = "/root/.config/opencode/opencode.json";
const BRIDGE_ENTRY = "/root/.config/opencode/plugins/askquestion_bridge.js";

interface OpencodeConfig {
  readonly plugin?: readonly string[];
}

async function loadActiveConfig(): Promise<OpencodeConfig> {
  const raw = await readFile(CONFIG_PATH, "utf-8");
  return JSON.parse(raw) as OpencodeConfig;
}

describe("active OpenCode config plugin loading", () => {
  it("declares a plugin array", async () => {
    const cfg = await loadActiveConfig();
    expect(Array.isArray(cfg.plugin)).toBe(true);
    expect((cfg.plugin ?? []).length).toBeGreaterThan(0);
  });

  it("still loads the micode runtime plugin", async () => {
    const cfg = await loadActiveConfig();
    expect(cfg.plugin).toContain("/root/.micode");
  });

  it("loads the notify-only askquestion bridge", async () => {
    const cfg = await loadActiveConfig();
    expect(cfg.plugin).toContain(BRIDGE_ENTRY);
  });
});
