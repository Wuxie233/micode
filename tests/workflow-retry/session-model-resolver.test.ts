import { describe, expect, test } from "vitest";
import { resolveSessionModel, type SessionMessagesClient } from "@/workflow-retry/session-model-resolver";

function createClient(messages: readonly unknown[] | undefined): SessionMessagesClient {
  return {
    session: {
      messages: async () => ({ data: messages }),
    },
  };
}

describe("resolveSessionModel", () => {
  test("returns most recent assistant provider/model and most recent user agent", async () => {
    const client = createClient([
      { info: { role: "assistant", providerID: "anthropic", modelID: "claude" } },
      { info: { role: "user", agent: "commander" } },
      { info: { role: "assistant", providerID: "openai", modelID: "gpt-5.5" } },
      { info: { role: "user", agent: "brainstormer" } },
    ]);

    await expect(resolveSessionModel(client, "ses_123")).resolves.toEqual({
      providerID: "openai",
      modelID: "gpt-5.5",
      agent: "brainstormer",
    });
  });

  test("returns null when no assistant has both providerID and modelID", async () => {
    const client = createClient([
      { info: { role: "assistant", providerID: "openai" } },
      { info: { role: "assistant", modelID: "gpt-5.5" } },
      { info: { role: "user", agent: "brainstormer" } },
    ]);

    await expect(resolveSessionModel(client, "ses_123")).resolves.toBeNull();
  });

  test("returns null when no messages", async () => {
    const client = createClient([]);

    await expect(resolveSessionModel(client, "ses_123")).resolves.toBeNull();
  });

  test("returns provider/model with undefined agent when no user message has agent", async () => {
    const client = createClient([
      { info: { role: "user" } },
      { info: { role: "assistant", providerID: "openai", modelID: "gpt-5.5" } },
    ]);

    await expect(resolveSessionModel(client, "ses_123")).resolves.toEqual({
      providerID: "openai",
      modelID: "gpt-5.5",
      agent: undefined,
    });
  });

  test("returns null on client error", async () => {
    const client: SessionMessagesClient = {
      session: {
        messages: async () => {
          throw new Error("boom");
        },
      },
    };

    await expect(resolveSessionModel(client, "ses_123")).resolves.toBeNull();
  });

  test("returns null when response data is undefined", async () => {
    const client = createClient(undefined);

    await expect(resolveSessionModel(client, "ses_123")).resolves.toBeNull();
  });

  test("ignores empty-string providerID/modelID", async () => {
    const client = createClient([
      { info: { role: "assistant", providerID: "openai", modelID: "gpt-5.5" } },
      { info: { role: "assistant", providerID: "", modelID: "gpt-5.5" } },
      { info: { role: "assistant", providerID: "openai", modelID: "" } },
    ]);

    await expect(resolveSessionModel(client, "ses_123")).resolves.toEqual({
      providerID: "openai",
      modelID: "gpt-5.5",
      agent: undefined,
    });
  });
});
