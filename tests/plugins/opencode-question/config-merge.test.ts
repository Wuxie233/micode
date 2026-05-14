import { afterEach, describe, expect, it } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { PluginInput } from "@opencode-ai/plugin";

import { OpenCodeConfigPlugin as plugin } from "../../../src/index";
import { stopSharedServer } from "../../../src/octto/session/server";

const PREFIX = "micode-question-config-merge-";
const BUILTIN_TOOL_IDS = ["question", "task", "todowrite", "todoread"] as const;

type PermissionRule = "allow" | "ask" | "deny";
type PermissionValue = PermissionRule | Record<string, PermissionRule>;

interface FakeOpencodeConfig {
  permission?: Record<string, PermissionValue>;
  agent?: Record<string, unknown>;
  mcp?: Record<string, unknown>;
  command?: Record<string, unknown>;
  tools?: Record<string, unknown>;
}

let tempRoots: string[] = [];

function createCtx(directory: string): PluginInput {
  return {
    directory,
    client: {
      session: {
        create: async () => ({ data: { id: "test-session" } }),
        prompt: async () => ({ data: { parts: [] } }),
        delete: async () => ({ data: { id: "test-session" } }),
        messages: async () => ({ data: [] }),
        abort: async () => ({ data: { id: "test-session" } }),
        summarize: async () => ({ data: { id: "test-session" } }),
      },
      tui: {
        showToast: async () => undefined,
      },
    },
  } as unknown as PluginInput;
}

async function runConfigHook(initial: FakeOpencodeConfig): Promise<{
  config: FakeOpencodeConfig;
  hooks: Awaited<ReturnType<typeof plugin>>;
}> {
  const tempRoot = mkdtempSync(join(tmpdir(), PREFIX));
  tempRoots.push(tempRoot);
  const hooks = await plugin(createCtx(tempRoot));
  if (!hooks.config) throw new Error("plugin did not register a config hook");
  await hooks.config(initial as Parameters<NonNullable<typeof hooks.config>>[0]);
  return { config: initial, hooks };
}

afterEach(async () => {
  await stopSharedServer();
  for (const tempRoot of tempRoots) {
    rmSync(tempRoot, { recursive: true, force: true });
  }
  tempRoots = [];
});

describe("micode plugin config hook: built-in permission wiring", () => {
  it("sets all built-in tool permissions to 'allow' when input config has no permission map", async () => {
    const { config } = await runConfigHook({});

    for (const id of BUILTIN_TOOL_IDS) {
      expect(config.permission?.[id]).toBe("allow");
    }
  });

  it("sets all built-in tool permissions to 'allow' when absent and preserves unrelated keys", async () => {
    const { config } = await runConfigHook({ permission: { read: "allow" } });

    for (const id of BUILTIN_TOOL_IDS) {
      expect(config.permission?.[id]).toBe("allow");
    }
    expect(config.permission?.read).toBe("allow");
  });

  it("preserves user-supplied question: 'deny'", async () => {
    const { config } = await runConfigHook({ permission: { question: "deny" } });

    expect(config.permission?.question).toBe("deny");
  });

  it("preserves user-supplied question pattern-map", async () => {
    const patternRules = { "secret-*": "deny", "*": "allow" } as const;
    const { config } = await runConfigHook({ permission: { question: patternRules } });

    expect(config.permission?.question).toEqual(patternRules);
  });

  it("preserves each user-supplied built-in explicit override", async () => {
    const { config } = await runConfigHook({
      permission: {
        question: "deny",
        task: "ask",
        todowrite: "deny",
        todoread: "ask",
      },
    });

    expect(config.permission?.question).toBe("deny");
    expect(config.permission?.task).toBe("ask");
    expect(config.permission?.todowrite).toBe("deny");
    expect(config.permission?.todoread).toBe("ask");
  });

  it("preserves multiple built-in overrides while filling missing built-ins", async () => {
    const { config } = await runConfigHook({
      permission: {
        question: "deny",
        todowrite: "ask",
        read: "allow",
      },
    });

    expect(config.permission?.question).toBe("deny");
    expect(config.permission?.task).toBe("allow");
    expect(config.permission?.todowrite).toBe("ask");
    expect(config.permission?.todoread).toBe("allow");
    expect(config.permission?.read).toBe("allow");
  });

  it("preserves user-supplied task pattern-map", async () => {
    const patternRules = { "subagent-*": "allow", "unsafe-*": "deny" } as const;
    const { config } = await runConfigHook({ permission: { task: patternRules } });

    expect(config.permission?.question).toBe("allow");
    expect(config.permission?.task).toEqual(patternRules);
    expect(config.permission?.todowrite).toBe("allow");
    expect(config.permission?.todoread).toBe("allow");
  });

  it("keeps existing edit/bash/webfetch/external_directory allow rules", async () => {
    const { config } = await runConfigHook({ permission: {} });

    expect(config.permission?.edit).toBe("allow");
    expect(config.permission?.bash).toBe("allow");
    expect(config.permission?.webfetch).toBe("allow");
    expect(config.permission?.external_directory).toBe("allow");
  });

  it("does not add duplicate built-in keys to returned plugin tools", async () => {
    const { hooks } = await runConfigHook({ permission: {} });

    for (const id of BUILTIN_TOOL_IDS) {
      expect(Object.hasOwn(hooks.tool ?? {}, id)).toBe(false);
    }
  });
});
