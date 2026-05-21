import type { PluginInput } from "@opencode-ai/plugin";

import { type AttemptRegistry, createAttemptRegistry } from "@/workflow-retry/attempt-registry";
import { probeInternalRetryCapability } from "@/workflow-retry/internal-retry-capability";
import { WORKFLOW_CONTINUATION_RETRY_POLICY } from "@/workflow-retry/policy";
import { resolveSessionModel, type ResolvedSessionModel } from "@/workflow-retry/session-model-resolver";
import { isRecoverableUpstreamError } from "@/workflow-retry/upstream-predicate";

// Error patterns we can recover from
const RECOVERABLE_ERRORS = {
  TOOL_RESULT_MISSING: "tool_result block(s) missing",
  THINKING_BLOCK_ORDER: "thinking blocks must be at the start",
  THINKING_DISABLED: "thinking is not enabled",
  EMPTY_CONTENT: "content cannot be empty",
  INVALID_TOOL_RESULT: "tool_result must follow tool_use",
} as const;

type RecoverableErrorType = keyof typeof RECOVERABLE_ERRORS;

interface RecoveryState {
  processingErrors: Set<string>;
  recoveryAttempts: Map<string, number>;
  upstreamScheduledAttempts: Map<string, number>;
  upstreamRegistry: AttemptRegistry;
  upstreamTimers: Map<string, Set<ReturnType<typeof setTimeout>>>;
}

const MAX_RECOVERY_ATTEMPTS = 3;
const ABORT_SETTLE_DELAY_MS = 500;
const RECOVERY_TOAST_DURATION_MS = 3000;
const TOAST_FAILURE_DURATION_MS = 5000;
const ERROR_KEY_EXPIRY_MS = 10000;
const UPSTREAM_ATTEMPT_EXPIRY_MS = 60000;
const MS_PER_SECOND = 1000;
const UPSTREAM_ERROR_CLASS = "upstream_error";
const UPSTREAM_RECOVERY_PROMPT =
  "Upstream/provider transient failure detected; resuming this session. " +
  "First check current state — do not repeat any file write, command execution, " +
  "or remote/network mutation that already completed. Continue from the last verified step only.";

function nonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

function extractErrorInfo(error: unknown): { message: string; messageIndex?: number } | null {
  if (!error) return null;

  let errorStr: string;
  if (typeof error === "string") {
    errorStr = error;
  } else if (error instanceof Error) {
    errorStr = error.message;
  } else {
    errorStr = JSON.stringify(error);
  }

  const errorLower = errorStr.toLowerCase();

  // Extract message index if present (e.g., "messages.5" or "message 5")
  const indexMatch = errorStr.match(/messages?[.\s](\d+)/i);
  const messageIndex = indexMatch ? parseInt(indexMatch[1], 10) : undefined;

  return { message: errorLower, messageIndex };
}

function identifyErrorType(errorMessage: string): RecoverableErrorType | null {
  for (const [type, pattern] of Object.entries(RECOVERABLE_ERRORS)) {
    if (errorMessage.includes(pattern.toLowerCase())) {
      return type as RecoverableErrorType;
    }
  }
  return null;
}

interface RecoveryContext {
  ctx: PluginInput;
  state: RecoveryState;
}

async function getSessionMessages(rc: RecoveryContext, sessionID: string): Promise<unknown[]> {
  try {
    const resp = await rc.ctx.client.session.messages({
      path: { id: sessionID },
      query: { directory: rc.ctx.directory },
    });
    return (resp as { data?: unknown[] }).data || [];
  } catch {
    return [];
  }
}

async function abortSession(rc: RecoveryContext, sessionID: string): Promise<void> {
  try {
    await rc.ctx.client.session.abort({
      path: { id: sessionID },
      query: { directory: rc.ctx.directory },
    });
  } catch {
    // Ignore abort errors
  }
}

async function resumeSession(
  rc: RecoveryContext,
  sessionID: string,
  providerID?: string,
  modelID?: string,
  agent?: string,
): Promise<void> {
  try {
    const messages = await getSessionMessages(rc, sessionID);
    const lastUserMsg = [...messages].reverse().find((m) => {
      const msg = m as Record<string, unknown>;
      const info = msg.info as Record<string, unknown> | undefined;
      return info?.role === "user";
    });

    if (!lastUserMsg) return;

    const parts = (lastUserMsg as Record<string, unknown>).parts as Array<{ type: string; text?: string }>;
    const text = parts?.find((p) => p.type === "text")?.text;
    if (!text) return;

    await rc.ctx.client.session.prompt({
      path: { id: sessionID },
      body: {
        parts: [{ type: "text", text: "Continue from where you left off." }],
        ...(providerID && modelID ? { model: { providerID, modelID } } : {}),
        ...(agent ? { agent } : {}),
      },
      query: { directory: rc.ctx.directory },
    });
  } catch {
    // Resume failed - user will need to manually continue
  }
}

function showToast(
  rc: RecoveryContext,
  title: string,
  message: string,
  variant: "info" | "success" | "warning" | "error",
  duration: number,
): void {
  rc.ctx.client.tui.showToast({ body: { title, message, variant, duration } }).catch((_e: unknown) => {
    /* fire-and-forget */
  });
}

async function attemptRecovery(
  rc: RecoveryContext,
  sessionID: string,
  errorType: RecoverableErrorType,
  providerID?: string,
  modelID?: string,
  agent?: string,
): Promise<boolean> {
  const recoveryKey = `${sessionID}:${errorType}`;
  const attempts = rc.state.recoveryAttempts.get(recoveryKey) || 0;

  if (attempts >= MAX_RECOVERY_ATTEMPTS) {
    showToast(
      rc,
      "Recovery Failed",
      `Max attempts reached for ${errorType}. Manual intervention needed.`,
      "error",
      TOAST_FAILURE_DURATION_MS,
    );
    return false;
  }

  rc.state.recoveryAttempts.set(recoveryKey, attempts + 1);
  showToast(
    rc,
    "Session Recovery",
    `Recovering from ${errorType.toLowerCase().replace(/_/g, " ")}...`,
    "warning",
    RECOVERY_TOAST_DURATION_MS,
  );

  await abortSession(rc, sessionID);
  await new Promise((resolve) => setTimeout(resolve, ABORT_SETTLE_DELAY_MS));
  await resumeSession(rc, sessionID, providerID, modelID, agent);

  showToast(rc, "Recovery Complete", "Session resumed. Continuing...", "success", RECOVERY_TOAST_DURATION_MS);
  return true;
}

interface UpstreamRecoveryDeps {
  readonly rc: RecoveryContext;
  readonly sessionID: string;
  readonly providerID?: string;
  readonly modelID?: string;
  readonly agent?: string;
}

function buildUpstreamAttemptKey(sessionID: string): string {
  return WORKFLOW_CONTINUATION_RETRY_POLICY.attemptKey(sessionID, UPSTREAM_ERROR_CLASS);
}

function showUpstreamRetryExhaustedToast(rc: RecoveryContext): void {
  showToast(
    rc,
    "Upstream retry exhausted",
    `Reached ${WORKFLOW_CONTINUATION_RETRY_POLICY.maxAttempts} attempts; manual intervention needed.`,
    "error",
    TOAST_FAILURE_DURATION_MS,
  );
}

function showUpstreamModelUnknownToast(rc: RecoveryContext): void {
  showToast(
    rc,
    "Recovery blocked: model unknown",
    "Cannot safely continue after upstream failure because provider/model could not be resolved.",
    "error",
    TOAST_FAILURE_DURATION_MS,
  );
}

function addPendingUpstreamTimer(state: RecoveryState, sessionID: string, timer: ReturnType<typeof setTimeout>): void {
  const timers = state.upstreamTimers.get(sessionID) ?? new Set<ReturnType<typeof setTimeout>>();
  timers.add(timer);
  state.upstreamTimers.set(sessionID, timers);
}

function removePendingUpstreamTimer(
  state: RecoveryState,
  sessionID: string,
  timer: ReturnType<typeof setTimeout>,
): void {
  const timers = state.upstreamTimers.get(sessionID);
  if (!timers) return;

  timers.delete(timer);
  if (timers.size === 0) state.upstreamTimers.delete(sessionID);
}

function clearPendingUpstreamTimers(state: RecoveryState, sessionID: string): void {
  const timers = state.upstreamTimers.get(sessionID);
  if (!timers) return;

  for (const timer of timers) clearTimeout(timer);
  state.upstreamTimers.delete(sessionID);
}

function buildPromptBody(model: ResolvedSessionModel): {
  parts: Array<{ type: "text"; text: string }>;
  model: { providerID: string; modelID: string };
  agent?: string;
} {
  return {
    parts: [{ type: "text", text: UPSTREAM_RECOVERY_PROMPT }],
    model: { providerID: model.providerID, modelID: model.modelID },
    ...(model.agent ? { agent: model.agent } : {}),
  };
}

async function resolveUpstreamModel(deps: UpstreamRecoveryDeps): Promise<ResolvedSessionModel | null> {
  const hintedProviderID = nonEmptyString(deps.providerID) ? deps.providerID : undefined;
  const hintedModelID = nonEmptyString(deps.modelID) ? deps.modelID : undefined;
  const hintedAgent = nonEmptyString(deps.agent) ? deps.agent : undefined;

  if (hintedProviderID && hintedModelID && hintedAgent) {
    return { providerID: hintedProviderID, modelID: hintedModelID, agent: hintedAgent };
  }

  const resolved = await resolveSessionModel(deps.rc.ctx.client, deps.sessionID, deps.rc.ctx.directory);
  const providerID = hintedProviderID && hintedModelID ? hintedProviderID : resolved?.providerID;
  const modelID = hintedProviderID && hintedModelID ? hintedModelID : resolved?.modelID;
  const agent = hintedAgent ?? resolved?.agent;

  if (!nonEmptyString(providerID) || !nonEmptyString(modelID)) return null;
  return { providerID, modelID, agent };
}

async function handleUpstreamRecoverable(deps: UpstreamRecoveryDeps): Promise<void> {
  const key = buildUpstreamAttemptKey(deps.sessionID);
  if (!deps.rc.state.upstreamRegistry.beginProcessing(key)) return;

  const capability = probeInternalRetryCapability(deps.rc.ctx.client);
  if (capability.available) {
    try {
      await capability.invoke(deps.sessionID, deps.rc.ctx.directory);
    } catch {
      // Do not fall through to continuation prompt within the same attempt.
    } finally {
      deps.rc.state.upstreamRegistry.endProcessing(key);
    }
    return;
  }

  const model = await resolveUpstreamModel(deps);
  if (!model) {
    deps.rc.state.upstreamRegistry.endProcessing(key);
    showUpstreamModelUnknownToast(deps.rc);
    return;
  }

  const scheduledAttempts = deps.rc.state.upstreamScheduledAttempts.get(key) ?? 0;
  if (scheduledAttempts >= WORKFLOW_CONTINUATION_RETRY_POLICY.maxAttempts) {
    deps.rc.state.upstreamRegistry.endProcessing(key);
    showUpstreamRetryExhaustedToast(deps.rc);
    return;
  }
  const attempt = scheduledAttempts + 1;
  deps.rc.state.upstreamScheduledAttempts.set(key, attempt);

  showToast(
    deps.rc,
    "Upstream auto-retry",
    `Will resume session in ${Math.round(WORKFLOW_CONTINUATION_RETRY_POLICY.intervalMs / MS_PER_SECOND)}s (attempt ${attempt}/${WORKFLOW_CONTINUATION_RETRY_POLICY.maxAttempts}).`,
    "warning",
    RECOVERY_TOAST_DURATION_MS,
  );

  const timer = setTimeout(() => {
    removePendingUpstreamTimer(deps.rc.state, deps.sessionID, timer);
    deps.rc.state.upstreamRegistry.endProcessing(key);
    void deps.rc.ctx.client.session
      .prompt({
        path: { id: deps.sessionID },
        body: buildPromptBody(model),
        query: { directory: deps.rc.ctx.directory },
      })
      .catch(() => {
        // Prompt failure is left to the next event cycle.
      });
  }, WORKFLOW_CONTINUATION_RETRY_POLICY.intervalMs);
  addPendingUpstreamTimer(deps.rc.state, deps.sessionID, timer);
}

function cleanupSession(state: RecoveryState, sessionID: string): void {
  clearPendingUpstreamTimers(state, sessionID);
  state.upstreamRegistry.clearSession(sessionID);
  for (const key of state.upstreamScheduledAttempts.keys()) {
    if (key.startsWith(`${sessionID}:`)) state.upstreamScheduledAttempts.delete(key);
  }
  for (const key of state.recoveryAttempts.keys()) {
    if (key.startsWith(`${sessionID}:`)) state.recoveryAttempts.delete(key);
  }
  for (const key of state.processingErrors) {
    if (key.startsWith(`${sessionID}:`)) state.processingErrors.delete(key);
  }
}

function deduplicateError(state: RecoveryState, sessionID: string, errorType: RecoverableErrorType): boolean {
  const errorKey = `${sessionID}:${errorType}`;
  if (state.processingErrors.has(errorKey)) return false;
  state.processingErrors.add(errorKey);
  setTimeout(() => state.processingErrors.delete(errorKey), ERROR_KEY_EXPIRY_MS);
  return true;
}

function classifyError(error: unknown): RecoverableErrorType | null {
  const errorInfo = extractErrorInfo(error);
  if (!errorInfo) return null;
  return identifyErrorType(errorInfo.message);
}

async function handleSessionError(rc: RecoveryContext, props: Record<string, unknown> | undefined): Promise<void> {
  const sessionID = props?.sessionID as string | undefined;
  const error = props?.error;
  if (!sessionID || !error) return;

  if (isRecoverableUpstreamError(error)) {
    await handleUpstreamRecoverable({ rc, sessionID });
    return;
  }

  const errorType = classifyError(error);
  if (!errorType) return;
  if (!deduplicateError(rc.state, sessionID, errorType)) return;

  await attemptRecovery(rc, sessionID, errorType);
}

async function handleMessageError(rc: RecoveryContext, props: Record<string, unknown> | undefined): Promise<void> {
  const info = props?.info as Record<string, unknown> | undefined;
  const sessionID = info?.sessionID as string | undefined;
  const error = info?.error;
  if (!sessionID || !error) return;

  const providerID = info.providerID as string | undefined;
  const modelID = info.modelID as string | undefined;
  const agent = info.agent as string | undefined;

  if (isRecoverableUpstreamError(error)) {
    await handleUpstreamRecoverable({ rc, sessionID, providerID, modelID, agent });
    return;
  }

  const errorType = classifyError(error);
  if (!errorType) return;
  if (!deduplicateError(rc.state, sessionID, errorType)) return;

  await attemptRecovery(rc, sessionID, errorType, providerID, modelID, agent);
}

interface SessionRecoveryHooks {
  event: (input: { event: { type: string; properties?: unknown } }) => Promise<void>;
}

export function createSessionRecoveryHook(ctx: PluginInput): SessionRecoveryHooks {
  const rc: RecoveryContext = {
    ctx,
    state: {
      processingErrors: new Set(),
      recoveryAttempts: new Map(),
      upstreamScheduledAttempts: new Map(),
      upstreamRegistry: createAttemptRegistry({
        maxAttempts: WORKFLOW_CONTINUATION_RETRY_POLICY.maxAttempts,
        expiryMs: UPSTREAM_ATTEMPT_EXPIRY_MS,
      }),
      upstreamTimers: new Map(),
    },
  };

  return {
    event: async ({ event }: { event: { type: string; properties?: unknown } }) => {
      const props = event.properties as Record<string, unknown> | undefined;

      if (event.type === "session.deleted") {
        const sessionInfo = props?.info as { id?: string } | undefined;
        if (sessionInfo?.id) cleanupSession(rc.state, sessionInfo.id);
        return;
      }

      if (event.type === "session.error") await handleSessionError(rc, props);
      if (event.type === "message.updated") await handleMessageError(rc, props);
    },
  };
}
