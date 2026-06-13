// tests/plugins/bridge/notify-only-policy.test.ts

import { describe, expect, it } from "bun:test";
import { readFile } from "node:fs/promises";

const BRIDGE_PATH = "/root/.config/opencode/plugins/askquestion_bridge.js";

const FORBIDDEN_TOKENS = [
  "remote_ask",
  "question.reply",
  "question.reject",
  "questionClient.question.reply",
  "parseRemoteAskResult",
  "buildRemoteAskPayload",
  "buildQuestionReplyParameters",
  "tryStartRemoteResolve",
  "markRemoteResolved",
] as const;

const REQUIRED_TOKENS = ["send_qq_notification", "question.asked"] as const;

describe("askquestion_bridge.js static policy", () => {
  it("source file is readable from the active OpenCode plugins dir", async () => {
    const content = await readFile(BRIDGE_PATH, "utf-8");
    expect(content.length).toBeGreaterThan(0);
  });

  for (const token of FORBIDDEN_TOKENS) {
    it(`does NOT contain forbidden token: ${token}`, async () => {
      const content = await readFile(BRIDGE_PATH, "utf-8");
      expect(content).not.toContain(token);
    });
  }

  for (const token of REQUIRED_TOKENS) {
    it(`DOES contain required token: ${token}`, async () => {
      const content = await readFile(BRIDGE_PATH, "utf-8");
      expect(content).toContain(token);
    });
  }

  it("does not import @opencode-ai/sdk v2 client for question resolution", async () => {
    const content = await readFile(BRIDGE_PATH, "utf-8");
    // Notify-only bridge has no business importing the v2 question client.
    expect(content).not.toContain("@opencode-ai/sdk/v2/client");
    expect(content).not.toContain("createOpencodeClient");
  });
});
