/**
 * Capability probe for a true OpenCode caller-facing internal retry endpoint.
 *
 * Current SDK/runtime notes:
 *   - `RetryPart` and `SessionStatus.retry` are runtime signals exposed in stream
 *     payloads / status state.
 *   - They do not provide a plugin-callable retry/regenerate method today.
 *
 * This small adapter lets session-recovery prefer a future `client.session.retry`
 * API when it exists, while explicitly reporting why the current SDK must degrade
 * to same-model continuation prompts.
 */

type SessionRetryRequest = {
  readonly path: { readonly id: string };
  readonly query?: { readonly directory: string };
};

type SessionRetryMethod = (request: SessionRetryRequest) => Promise<unknown> | unknown;

export type InternalRetryCapability =
  | {
      readonly available: true;
      readonly invoke: (sessionID: string, directory?: string) => Promise<unknown>;
    }
  | {
      readonly available: false;
      readonly reason: string;
    };

export function probeInternalRetryCapability(client: unknown): InternalRetryCapability {
  if (!client || typeof client !== "object") {
    return {
      available: false,
      reason: "client.session is unavailable; no caller-facing retry method can be probed.",
    };
  }

  const session = (client as { session?: unknown }).session;
  if (!session || typeof session !== "object") {
    return {
      available: false,
      reason: "client.session is unavailable; no caller-facing retry method can be probed.",
    };
  }

  const retry = (session as { retry?: unknown }).retry;
  if (retry === undefined) {
    return {
      available: false,
      reason:
        "no caller-facing retry method found on client.session; current SDK exposes RetryPart/SessionStatus.retry as runtime signals only, so session-recovery must degrade to same-model continuation.",
    };
  }

  if (typeof retry !== "function") {
    return {
      available: false,
      reason: "client.session.retry is present but not a function; cannot use internal retry.",
    };
  }

  const retryMethod = retry as SessionRetryMethod;
  return {
    available: true,
    invoke: (sessionID: string, directory?: string): Promise<unknown> => {
      const request: SessionRetryRequest = directory
        ? { path: { id: sessionID }, query: { directory } }
        : { path: { id: sessionID } };
      return Promise.resolve(retryMethod.call(session, request));
    },
  };
}
