export interface ResolvedSessionModel {
  readonly providerID: string;
  readonly modelID: string;
  readonly agent: string | undefined;
}

export interface SessionMessagesClient {
  readonly session: {
    readonly messages: (request: {
      readonly path: { readonly id: string };
      readonly query?: { readonly directory?: string };
    }) => Promise<{ readonly data?: readonly unknown[] }>;
  };
}

interface SessionMessageInfo {
  readonly role?: "user" | "assistant";
  readonly providerID?: unknown;
  readonly modelID?: unknown;
  readonly agent?: unknown;
}

interface SessionMessageWithInfo {
  readonly info?: SessionMessageInfo;
}

function isMessageWithInfo(message: unknown): message is SessionMessageWithInfo {
  return typeof message === "object" && message !== null && "info" in message;
}

function getMessageInfo(message: unknown): SessionMessageInfo | undefined {
  if (!isMessageWithInfo(message)) return undefined;
  if (typeof message.info !== "object" || message.info === null) return undefined;
  return message.info;
}

function nonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

function findProviderModel(messages: readonly unknown[]): Pick<ResolvedSessionModel, "providerID" | "modelID"> | null {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const info = getMessageInfo(messages[index]);
    if (info?.role !== "assistant") continue;

    if (nonEmptyString(info.providerID) && nonEmptyString(info.modelID)) {
      return { providerID: info.providerID, modelID: info.modelID };
    }
  }

  return null;
}

function findAgent(messages: readonly unknown[]): string | undefined {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const info = getMessageInfo(messages[index]);
    if (info?.role !== "user") continue;

    if (nonEmptyString(info.agent)) return info.agent;
  }

  return undefined;
}

export async function resolveSessionModel(
  client: SessionMessagesClient,
  sessionId: string,
  directory?: string,
): Promise<ResolvedSessionModel | null> {
  try {
    const response = await client.session.messages({
      path: { id: sessionId },
      ...(directory === undefined ? {} : { query: { directory } }),
    });
    const messages = response.data;
    if (!Array.isArray(messages)) return null;

    const providerModel = findProviderModel(messages);
    if (providerModel === null) return null;

    return { ...providerModel, agent: findAgent(messages) };
  } catch {
    return null;
  }
}
