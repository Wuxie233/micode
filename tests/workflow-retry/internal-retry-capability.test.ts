import { describe, expect, test, vi } from "vitest";

import { probeInternalRetryCapability } from "@/workflow-retry/internal-retry-capability";

describe("probeInternalRetryCapability", () => {
  test("reports unavailable for the current SDK with runtime retry signals only", () => {
    const capability = probeInternalRetryCapability({
      session: {
        prompt: vi.fn(),
        messages: vi.fn(),
        abort: vi.fn(),
      },
    });

    expect(capability.available).toBe(false);
    if (!capability.available) {
      expect(capability.reason).toContain("no caller-facing retry");
      expect(capability.reason).toContain("RetryPart");
      expect(capability.reason).toContain("SessionStatus.retry");
    }
  });

  test("reports unavailable when client.session is missing", () => {
    const capability = probeInternalRetryCapability({});

    expect(capability.available).toBe(false);
    if (!capability.available) expect(capability.reason).toContain("client.session");
  });

  test("reports available when a future caller-facing retry method exists", () => {
    const capability = probeInternalRetryCapability({
      session: {
        retry: vi.fn(),
      },
    });

    expect(capability.available).toBe(true);
    if (capability.available) expect(capability.invoke).toBeTypeOf("function");
  });

  test("reports unavailable when retry is present but not a function", () => {
    const capability = probeInternalRetryCapability({
      session: {
        retry: true,
      },
    });

    expect(capability.available).toBe(false);
    if (!capability.available) expect(capability.reason).toContain("not a function");
  });

  test("invoke forwards session path and directory query", async () => {
    const session = {
      retry: vi.fn().mockResolvedValue({ ok: true }),
    };
    const capability = probeInternalRetryCapability({ session });

    expect(capability.available).toBe(true);
    if (!capability.available) throw new Error(capability.reason);

    await expect(capability.invoke("ses_123", "/tmp/project")).resolves.toEqual({ ok: true });
    expect(session.retry).toHaveBeenCalledWith({
      path: { id: "ses_123" },
      query: { directory: "/tmp/project" },
    });
    expect(session.retry.mock.contexts[0]).toBe(session);
  });

  test("invoke omits query when directory is undefined", async () => {
    const session = {
      retry: vi.fn().mockResolvedValue(undefined),
    };
    const capability = probeInternalRetryCapability({ session });

    expect(capability.available).toBe(true);
    if (!capability.available) throw new Error(capability.reason);

    await capability.invoke("ses_456");
    expect(session.retry).toHaveBeenCalledWith({
      path: { id: "ses_456" },
    });
  });
});
