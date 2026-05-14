import { afterEach, describe, expect, it, spyOn } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { PluginInput } from "@opencode-ai/plugin";

import { OpenCodeConfigPlugin } from "../../../src/index";
import { stopSharedServer } from "../../../src/octto/session/server";
import { config } from "../../../src/utils/config";

const INDEX_PATH = "src/index.ts";
const FORBIDDEN_IDS = ["question", "task", "todowrite", "todoread"] as const;
const LEGACY_WRAPPERS = [
  "createQuestionTool",
  "registerQuestionTool",
  "createTaskTool",
  "registerTaskTool",
  "createTodoTool",
  "registerTodoTool",
] as const;
const PREFIX = "micode-no-duplicate-builtin-tools-";
const SESSION_ID = "no-duplicate-builtin-tools-session";

const originalPersistedSessionsDir = config.octto.persistedSessionsDir;
let tempRoot: string | undefined;

function restorePersistedSessionsDir(): void {
  Object.defineProperty(config.octto, "persistedSessionsDir", {
    configurable: true,
    value: originalPersistedSessionsDir,
    writable: true,
  });
}

function setPersistedSessionsDir(baseDir: string): void {
  Object.defineProperty(config.octto, "persistedSessionsDir", {
    configurable: true,
    value: join(baseDir, "sessions"),
    writable: true,
  });
}

function createCtx(directory: string): PluginInput {
  return {
    directory,
    client: {
      session: {
        create: async () => ({ data: { id: SESSION_ID } }),
        prompt: async () => ({ data: { parts: [] } }),
        delete: async () => ({ data: { id: SESSION_ID } }),
        messages: async () => ({ data: [] }),
        abort: async () => ({ data: { id: SESSION_ID } }),
        summarize: async () => ({ data: { id: SESSION_ID } }),
      },
      tui: {
        showToast: async () => undefined,
      },
    },
  } as unknown as PluginInput;
}

afterEach(async () => {
  await stopSharedServer();
  restorePersistedSessionsDir();
  if (!tempRoot) return;
  rmSync(tempRoot, { recursive: true, force: true });
  tempRoot = undefined;
});

describe("micode plugin: no duplicate upstream built-in tool registrations", () => {
  it("src/index.ts does not contain inline `<id>: tool.define` for protected built-in ids", async () => {
    const content = await readFile(INDEX_PATH, "utf-8");

    for (const id of FORBIDDEN_IDS) {
      // Matches both `question:` and `"question":` shaped keys when paired with tool.define.
      const re = new RegExp(`["']?${id}["']?\\s*:\\s*tool\\.define\\b`);
      expect(content).not.toMatch(re);
    }
  });

  it("plugin factory's returned tool object does not include protected built-in ids", async () => {
    tempRoot = mkdtempSync(join(tmpdir(), PREFIX));
    setPersistedSessionsDir(tempRoot);
    const logSpy = spyOn(console, "log").mockImplementation(() => {});
    const warnSpy = spyOn(console, "warn").mockImplementation(() => {});

    try {
      const plugin = await OpenCodeConfigPlugin(createCtx(tempRoot));
      const keys = Object.keys(plugin.tool ?? {});

      for (const id of FORBIDDEN_IDS) {
        expect(keys).not.toContain(id);
      }
    } finally {
      logSpy.mockRestore();
      warnSpy.mockRestore();
    }
  });

  it("legacy wrapper factories/registrars are not present in src/index.ts", async () => {
    const content = await readFile(INDEX_PATH, "utf-8");

    for (const wrapper of LEGACY_WRAPPERS) {
      expect(content).not.toMatch(new RegExp(`${wrapper}\\b`));
    }
  });
});
