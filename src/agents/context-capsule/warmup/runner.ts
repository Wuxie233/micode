import type { ContextCapsuleRef } from "@/agents/context-capsule/types";
import { buildWarmupPrompt } from "./prompt";
import type { WarmupOutcome } from "./types";

export interface WarmupRunnerInput {
  readonly capsule: ContextCapsuleRef;
  readonly model: { readonly providerId: string; readonly modelId: string };
}

export interface WarmupRunnerDeps {
  readonly now: () => number;
  readonly createSession: () => Promise<{ readonly sessionId: string }>;
  readonly deleteSession: (sessionId: string) => Promise<void>;
  readonly sendPrompt: (prompt: string, sessionId: string) => Promise<string>;
  readonly readCachedTokens: () => number | "unavailable";
  readonly timeoutMs: number;
  readonly sleep: (ms: number) => Promise<void>;
}

export interface WarmupRunnerResult {
  readonly outcome: Extract<WarmupOutcome, "ready" | "non_ready" | "timeout" | "error">;
  readonly latencyMs: number;
  readonly cachedTokens: number | "unavailable";
  /** Diagnostic-only; never surfaced to user reports. */
  readonly errorMessage: string | null;
}

function isReady(text: string): boolean {
  const firstLine = text.split(/\r?\n/).find((line) => line.trim().length > 0) ?? "";
  return firstLine.trim().toLowerCase() === "ready";
}

async function safeDelete(deps: WarmupRunnerDeps, sessionId: string | null): Promise<void> {
  if (sessionId === null) return;
  try {
    await deps.deleteSession(sessionId);
  } catch {
    // Best-effort cleanup; never throw from warmup runner.
  }
}

type TimedResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly reason: "timeout" }
  | { readonly ok: false; readonly reason: "error"; readonly error: unknown };

function withTimeout<T>(promise: Promise<T>, deps: WarmupRunnerDeps): Promise<TimedResult<T>> {
  return new Promise((resolve) => {
    let settled = false;
    const settle = (result: TimedResult<T>): void => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    void deps.sleep(deps.timeoutMs).then(() => settle({ ok: false, reason: "timeout" }));
    promise
      .then((value) => settle({ ok: true, value }))
      .catch((error: unknown) => settle({ ok: false, reason: "error", error }));
  });
}

function extractErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function readCachedTokens(deps: WarmupRunnerDeps): number | "unavailable" {
  try {
    return deps.readCachedTokens();
  } catch {
    return "unavailable";
  }
}

async function resultFromTimedFailure(
  deps: WarmupRunnerDeps,
  sessionId: string | null,
  raced: Extract<TimedResult<string>, { readonly ok: false }>,
  latencyMs: number,
): Promise<WarmupRunnerResult> {
  await safeDelete(deps, sessionId);
  if (raced.reason === "error") {
    return {
      outcome: "error",
      latencyMs,
      cachedTokens: "unavailable",
      errorMessage: extractErrorMessage(raced.error),
    };
  }
  return { outcome: "timeout", latencyMs, cachedTokens: "unavailable", errorMessage: null };
}

export async function runWarmup(input: WarmupRunnerInput, deps: WarmupRunnerDeps): Promise<WarmupRunnerResult> {
  let sessionId: string | null = null;
  const started = deps.now();

  try {
    const shape = buildWarmupPrompt(input.capsule);
    const prompt = `${shape.capsuleBlock}${shape.instruction}`;
    const session = await deps.createSession();
    sessionId = session.sessionId;
    const raced = await withTimeout(deps.sendPrompt(prompt, sessionId), deps);
    const latencyMs = deps.now() - started;

    if (!raced.ok) {
      return resultFromTimedFailure(deps, sessionId, raced, latencyMs);
    }

    await safeDelete(deps, sessionId);
    const ready = isReady(raced.value);
    return {
      outcome: ready ? "ready" : "non_ready",
      latencyMs,
      cachedTokens: ready ? readCachedTokens(deps) : "unavailable",
      errorMessage: null,
    };
  } catch (error) {
    await safeDelete(deps, sessionId);
    const latencyMs = deps.now() - started;
    return { outcome: "error", latencyMs, cachedTokens: "unavailable", errorMessage: extractErrorMessage(error) };
  }
}
