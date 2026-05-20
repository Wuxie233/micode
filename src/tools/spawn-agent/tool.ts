import { join } from "node:path";
import type { PluginInput, ToolDefinition } from "@opencode-ai/plugin";
import { type ToolContext, tool } from "@opencode-ai/plugin/tool";

import { applyContextCapsulePrefix } from "@/agents/context-capsule/injector";
import { resolveCapsuleRef } from "@/agents/context-capsule/ref-resolver";
import { applySpawnTimeCapsuleGuard } from "@/agents/context-capsule/spawn-time-guard";
import { DEFAULT_CONTEXT_CAPSULE_DIRECTORY } from "@/agents/context-capsule/store";
import {
  assembleWarmupMetrics,
  decideWarmup,
  runWarmup,
  type WarmupMetrics,
  type WarmupRunnerResult,
  type WarmupSkipReason,
  WarmupStaleError,
  type WarmupTargetModel,
  WarmupUnsafeError,
} from "@/agents/context-capsule/warmup";
import { dumpRawArgs, isDebugDumpEnabled } from "@/tools/diagnostics";
import { sequenceSchema } from "@/tools/sequence";
import { type AgentTask, normalizeSpawnAgentArgs } from "@/tools/spawn-agent-args";
import { config } from "@/utils/config";
import { extractErrorMessage } from "@/utils/errors";
import { createInternalSession, deleteInternalSession } from "@/utils/internal-session";
import { log } from "@/utils/logger";
import { type ModelReference, resolveModelReference } from "@/utils/model-selection";
import {
  type AmbiguousKind,
  type ClassifyResult,
  classifySpawnError,
  INTERNAL_CLASSES,
  type InternalClass,
} from "./classify";
import { buildDiagnosticLine, type DiagnosticFields } from "./diagnostics";
import { formatSpawnResults } from "./format";
import { evaluateFence, FENCE_DECISIONS, type FenceResult } from "./generation-fence";
import { buildSpawnRunningTitle } from "./naming";
import { readAssistantText, readAssistantTextWithRetry, type SessionMessagesResponse } from "./read-guard";
import type { PreservedRegistry } from "./registry";
import { retryOnTransient } from "./retry";
import { createSpawnSessionRegistry, type SpawnSessionRegistry } from "./spawn-session-registry";
import { deriveTaskIdentity, type TaskIdentity } from "./task-identity";
import { SPAWN_OUTCOMES, type SpawnResult } from "./types";
import type { VerifyMarkerInput } from "./verifier";
import { VERIFIER_DECISIONS, type VerifierResult } from "./verifier-types";

type ExtendedContext = ToolContext & {
  sessionID?: string;
  metadata?: (input: { title?: string; metadata?: Record<string, unknown> }) => void;
};

interface NamedAgent {
  readonly name?: string;
}

interface CallerSession {
  readonly agent?: string;
  readonly agentName?: string;
}

interface CallerContext {
  readonly agent?: string | NamedAgent;
  readonly agentName?: string;
  readonly session?: CallerSession;
  readonly sessionInfo?: CallerSession;
}

export interface AgentSessionResult {
  readonly sessionId: string;
  readonly output: string;
}

export type ExecuteAgentSession = (ctx: PluginInput, task: AgentTask) => Promise<AgentSessionResult>;

export interface SpawnAgentToolOptions {
  readonly registry: PreservedRegistry;
  readonly spawnRegistry?: SpawnSessionRegistry;
  readonly verifier?: (input: VerifyMarkerInput) => Promise<VerifierResult | null>;
  readonly executeAgentSession?: ExecuteAgentSession;
  readonly availableModels?: ReadonlySet<string>;
  readonly retrySleep?: (ms: number) => Promise<void>;
  readonly retryNow?: () => number;
}

interface ResolvedSpawnAgentToolOptions extends SpawnAgentToolOptions {
  readonly spawnRegistry: SpawnSessionRegistry;
}

const EMPTY_MODELS: ReadonlySet<string> = new Set<string>();
const MODEL_UNAVAILABLE_PREFIX = "Model override is not available";

type ResolvedModel =
  | { readonly ok: true; readonly model: ModelReference | null }
  | { readonly ok: false; readonly message: string };

export type ResolvedTaskCapsule =
  | {
      readonly ok: true;
      readonly contextCapsule: NonNullable<AgentTask["contextCapsule"]> | null;
      readonly source: "ref" | "legacy" | "none";
    }
  | { readonly ok: false; readonly message: string };

function resolveTaskModel(task: AgentTask, available: ReadonlySet<string>): ResolvedModel {
  if (!task.model) return { ok: true, model: null };
  const model = resolveModelReference(task.model, available);
  if (model) return { ok: true, model };
  return { ok: false, message: `${MODEL_UNAVAILABLE_PREFIX}: ${task.model}` };
}

function createDefaultSpawnRegistry(): SpawnSessionRegistry {
  return createSpawnSessionRegistry({
    maxResumes: config.subagent.maxResumesPerSession,
    ttlHours: config.subagent.failedSessionTtlHours,
    runningTtlMs: config.subagent.spawnRegistryRunningTtlMs,
  });
}

function resolveOptions(options: SpawnAgentToolOptions): ResolvedSpawnAgentToolOptions {
  if (options.spawnRegistry) return { ...options, spawnRegistry: options.spawnRegistry };
  return { ...options, spawnRegistry: createDefaultSpawnRegistry() };
}

interface ProgressState {
  completed: number;
  readonly total: number;
  readonly startTime: number;
}

interface AttemptValue {
  readonly sessionId: string | null;
  readonly output: string;
  readonly error: string | null;
  readonly classification: ClassifyResult;
}

interface AttemptResult {
  readonly class: InternalClass;
  readonly value: AttemptValue;
}

interface SettledAttempt extends AttemptResult {
  readonly retries: number;
  readonly budgetExhausted: boolean;
}

const VERIFIER_VERDICTS = {
  FINAL: "final",
  NARRATIVE: "narrative",
  FALLBACK: "fallback",
} as const;

type VerifierVerdict = (typeof VERIFIER_VERDICTS)[keyof typeof VERIFIER_VERDICTS];

const MS_PER_SECOND = 1000;
const FAILURE_HEADER = "## spawn_agent Failed";
const TOOL_NAME = "spawn-agent";
const MODEL_OVERRIDE_EVENT = "spawn_agent.model_override";
const DIAGNOSTICS_EVENT = "spawn-agent.diagnostics";
const UNKNOWN_CALLER = "unknown";
const UNKNOWN_SESSION_ID = "unknown-session";
const DEFAULT_PARENT_SESSION_ID = "";
const EMPTY_OUTPUT_REASON_PREFIX = "empty assistant output after";
const TRANSIENT_RETRY_BUDGET_EXHAUSTED = "transient retry budget exhausted";
const CAPSULE_WARMUP_FORCE_ENV = "MICODE_CAPSULE_WARMUP_FORCE";
const CACHED_TOKENS_KEYS = new Set(["cached_tokens", "cachedTokens"]);
const CACHED_TOKENS_SEARCH_DEPTH = 4;
const CAPSULE_SHA_TITLE_LENGTH = 8;

const TOOL_DESCRIPTION = `Spawn subagents to execute tasks in PARALLEL.
All agents in the array run concurrently via Promise.allSettled.

Canonical shape: { agents: [{ agent, prompt, description, model? }, ...] }.
Use model when the user asks to temporarily route a subagent to another model.
This is an explicit LLM-controlled per-call override, not a config rewrite.
model should be provider/model, or a configured model alias if unambiguous.
If model cannot be resolved, that spawned task fails before creating a subagent.
You SHOULD always use the canonical array form. As a fallback, the tool
also accepts a single task object under \`agents\`
({ agents: { agent, prompt, description } }), which will be wrapped into
an array of one. Invalid or empty inputs return a stable failure message
instead of throwing.

Example:
spawn_agent({
  agents: [
    {agent: "mm-stack-detector", prompt: "...", description: "Detect stack"},
    {agent: "mm-dependency-mapper", prompt: "...", description: "Map deps"}
  ]
})

Primary-agent caller policy:
Default primary agents (brainstormer/commander/octto) should use the Task tool.
brainstormer is the only primary caller currently allowed to use spawn_agent.
Call it only when the user's latest message contains a concrete model literal token such as claude, opus, sonnet, gpt, gemini, haiku, o1, or o3.
If that condition is not met, abort this tool call and use Task instead.
This is a transitional escape hatch and will be removed once Task supports a model parameter.`;

const TASK_MODEL_DESCRIPTION = "Optional provider/model override for this spawned agent";
const contextCapsuleSchema = tool.schema.object({
  path: tool.schema.string(),
  sha: tool.schema.string(),
  token: tool.schema.string(),
  content: tool.schema.string(),
});
const taskObjectSchema = tool.schema.object({
  agent: tool.schema.string().describe("Agent name to spawn"),
  prompt: tool.schema.string().describe("Full prompt/instructions for the agent"),
  description: tool.schema.string().describe("Short human-readable description"),
  model: tool.schema.string().optional().describe(TASK_MODEL_DESCRIPTION),
  contextCapsule: contextCapsuleSchema
    .optional()
    .describe("Optional immutable context capsule prefix for the spawned user prompt"),
});

type AgentsSchema = ReturnType<typeof sequenceSchema>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function updateProgress(toolCtx: ExtendedContext, progress: ProgressState | undefined, status: string): void {
  if (!toolCtx.metadata || !progress) return;
  const elapsed = ((Date.now() - progress.startTime) / MS_PER_SECOND).toFixed(0);
  toolCtx.metadata({
    title: `[${progress.completed}/${progress.total}] ${status} (${elapsed}s)`,
  });
}

function nonEmpty(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function getAgentName(value: string | NamedAgent | undefined): string | null {
  const direct = nonEmpty(value);
  if (direct !== null) return direct;
  if (typeof value !== "object" || value === null) return null;
  return nonEmpty(value.name);
}

function getCaller(ctx: PluginInput): string {
  const caller = ctx as CallerContext;
  return (
    nonEmpty(caller.agentName) ??
    getAgentName(caller.agent) ??
    nonEmpty(caller.session?.agentName) ??
    nonEmpty(caller.session?.agent) ??
    nonEmpty(caller.sessionInfo?.agentName) ??
    nonEmpty(caller.sessionInfo?.agent) ??
    UNKNOWN_CALLER
  );
}

function logModelOverride(ctx: PluginInput, task: AgentTask, model: ModelReference): void {
  try {
    log.info(
      MODEL_OVERRIDE_EVENT,
      JSON.stringify({
        caller: getCaller(ctx),
        target_agent: task.agent,
        provider_id: model.providerID,
        model_id: model.modelID,
      }),
    );
  } catch {
    // Logging must never change spawn execution.
  }
}

function buildEmptyReadReason(totalAttempts: number): string {
  return `${EMPTY_OUTPUT_REASON_PREFIX} ${totalAttempts} read attempt(s)`;
}

function formatUnknownDetail(detail: unknown): string {
  if (typeof detail === "string") return detail;
  try {
    return JSON.stringify(detail);
  } catch {
    return String(detail);
  }
}

function taskWithResolvedCapsule(task: AgentTask, capsule: NonNullable<AgentTask["contextCapsule"]> | null): AgentTask {
  if (capsule === null) {
    const { contextCapsule: _contextCapsule, ...withoutCapsule } = task;
    return withoutCapsule;
  }
  return { ...task, contextCapsule: capsule };
}

export async function resolveTaskCapsule(ctx: PluginInput, task: AgentTask): Promise<ResolvedTaskCapsule> {
  if (!task.contextCapsule) return { ok: true, contextCapsule: null, source: "none" };

  const resolved = await resolveCapsuleRef(task.contextCapsule, {
    workdir: ctx.directory,
    capsuleStoreDir: join(ctx.directory, DEFAULT_CONTEXT_CAPSULE_DIRECTORY),
  });
  if (!resolved.ok) {
    return { ok: false, message: `capsule ref resolve failed: ${resolved.reason} (${resolved.detail})` };
  }

  const guarded = applySpawnTimeCapsuleGuard({ capsule: resolved.capsule, source: resolved.source });
  if (!guarded.ok) {
    return {
      ok: false,
      message: `capsule spawn-time guard failed: ${guarded.reason} (${formatUnknownDetail(guarded.detail)})`,
    };
  }

  const { source: _source, ...contextCapsule } = guarded.capsule;
  return { ok: true, contextCapsule, source: resolved.source };
}

function formatSeconds(ms: number): string {
  return `${(ms / MS_PER_SECOND).toFixed(1)}s`;
}

function buildBudgetExhaustedMessage(settled: SettledAttempt): string {
  const lastError = settled.value.error ?? settled.value.classification.reason;
  return `Transient retry budget exhausted after ${formatSeconds(
    config.subagent.transientRetryBudgetMs,
  )}; last transient error: ${lastError}. The subagent did not complete, but this is recoverable: resume or retry later.`;
}

function createTransientBudgetExhaustedAttempt(settled: SettledAttempt): SettledAttempt {
  return {
    ...settled,
    class: INTERNAL_CLASSES.TASK_ERROR,
    value: {
      ...settled.value,
      classification: {
        class: INTERNAL_CLASSES.TASK_ERROR,
        reason: TRANSIENT_RETRY_BUDGET_EXHAUSTED,
        ambiguousKind: INTERNAL_CLASSES.TASK_ERROR,
      },
      error: buildBudgetExhaustedMessage(settled),
    },
  };
}

function normalizeBudgetExhaustion(settled: SettledAttempt): SettledAttempt {
  if (!settled.budgetExhausted) return settled;
  if (settled.class !== INTERNAL_CLASSES.TRANSIENT) return settled;
  return createTransientBudgetExhaustedAttempt(settled);
}

function getStatus(error: unknown): number | null {
  if (!isRecord(error)) return null;
  if (typeof error.status === "number") return error.status;
  if (typeof error.statusCode === "number") return error.statusCode;
  if (!isRecord(error.response)) return null;
  return typeof error.response.status === "number" ? error.response.status : null;
}

function getSessionId(error: unknown): string | null {
  if (!isRecord(error)) return null;
  return typeof error.sessionId === "string" ? error.sessionId : null;
}

function createSessionError(error: unknown, sessionId: string | null): Error & { sessionId?: string; status?: number } {
  const wrapped: Error & { sessionId?: string; status?: number } = new Error(extractErrorMessage(error));
  const status = getStatus(error);
  if (sessionId !== null) wrapped.sessionId = sessionId;
  if (status !== null) wrapped.status = status;
  return wrapped;
}

function buildPromptBody(
  task: AgentTask,
  model: ModelReference | null,
): { parts: { type: "text"; text: string }[]; agent: string; model?: ModelReference } {
  const base = {
    // v2 unchanged: spawn-agent runtime is opaque to capsule shape.
    // Primary agents (commander / brainstormer / octto) own the find / build cycle and pass the
    // ContextCapsuleRef via task.contextCapsule.
    // conversation_anchor / dispatch_kind / generated_by / parent_capsule live inside ref
    // content/frontmatter; tool never inspects them.
    parts: [{ type: "text" as const, text: applyContextCapsulePrefix(task.prompt, task.contextCapsule) }],
    agent: task.agent,
  };
  return model ? { ...base, model } : base;
}

async function readSessionAssistantText(ctx: PluginInput, sessionId: string): Promise<string> {
  const messagesResp = (await ctx.client.session.messages({
    path: { id: sessionId },
    query: { directory: ctx.directory },
  })) as SessionMessagesResponse;
  return readAssistantText(messagesResp.data ?? []);
}

async function readGuardedAssistantOutput(ctx: PluginInput, sessionId: string): Promise<string> {
  const firstOutput = await readSessionAssistantText(ctx, sessionId);
  const guard = await readAssistantTextWithRetry(
    firstOutput,
    () => readSessionAssistantText(ctx, sessionId),
    config.subagent.readGuard,
  );
  if (guard.exhausted) throw new Error(buildEmptyReadReason(1 + guard.extraReads));
  return guard.output;
}

async function executeAgentSessionWith(
  ctx: PluginInput,
  task: AgentTask,
  available: ReadonlySet<string>,
  parentSessionId: string,
  onCreated: (sessionId: string) => void,
): Promise<AgentSessionResult> {
  const resolved = resolveTaskModel(task, available);
  if (!resolved.ok) throw new Error(resolved.message);
  if (resolved.model !== null) logModelOverride(ctx, task, resolved.model);

  let sessionId: string | null = null;
  try {
    const session = await createInternalSession({
      ctx,
      title: buildSpawnRunningTitle({ agent: task.agent, description: task.description }),
      parentSessionId,
    });
    sessionId = session.sessionId;
    onCreated(sessionId);

    await ctx.client.session.prompt({
      path: { id: sessionId },
      body: buildPromptBody(task, resolved.model),
      query: { directory: ctx.directory },
    });

    return { sessionId, output: await readGuardedAssistantOutput(ctx, sessionId) };
  } catch (error) {
    throw createSessionError(error, sessionId);
  }
}

async function classifyThrown(
  ctx: PluginInput,
  task: AgentTask,
  error: unknown,
  onTransientSession: (sessionId: string) => void,
): Promise<AttemptResult> {
  const sessionId = getSessionId(error);
  const classification = classifySpawnError({ thrown: error, httpStatus: getStatus(error), agent: task.agent });
  if (classification.class === INTERNAL_CLASSES.TRANSIENT) {
    await deleteInternalSession({ ctx, sessionId, agent: "spawn-agent.transient" });
    if (sessionId !== null) onTransientSession(sessionId);
  }
  return {
    class: classification.class,
    value: {
      sessionId,
      output: "",
      error: nonEmpty(extractErrorMessage(error)) ?? classification.reason,
      classification,
    },
  };
}

async function runAttempt(
  ctx: PluginInput,
  task: AgentTask,
  runSession: ExecuteAgentSession,
  onTransientSession: (sessionId: string) => void,
): Promise<AttemptResult> {
  try {
    const session = await runSession(ctx, task);
    const classification = classifySpawnError({ assistantText: session.output, agent: task.agent });
    return { class: classification.class, value: { ...session, error: classification.reason, classification } };
  } catch (error) {
    return classifyThrown(ctx, task, error, onTransientSession);
  }
}

function getParentSessionId(toolCtx: ExtendedContext): string {
  return nonEmpty(toolCtx.sessionID) ?? DEFAULT_PARENT_SESSION_ID;
}

function createSuccessResult(task: AgentTask, elapsedMs: number, output: string): SpawnResult {
  return { outcome: SPAWN_OUTCOMES.SUCCESS, description: task.description, agent: task.agent, elapsedMs, output };
}

function createHardFailureResult(task: AgentTask, elapsedMs: number, value: AttemptValue): SpawnResult {
  return {
    outcome: SPAWN_OUTCOMES.HARD_FAILURE,
    description: task.description,
    agent: task.agent,
    elapsedMs,
    error: value.error ?? value.output,
  };
}

function createReviewChangesResult(task: AgentTask, elapsedMs: number, output: string): SpawnResult {
  return {
    outcome: SPAWN_OUTCOMES.REVIEW_CHANGES_REQUESTED,
    description: task.description,
    agent: task.agent,
    elapsedMs,
    output,
  };
}

function readIssueOutput(value: AttemptValue): string {
  const output = value.output.trim();
  if (output.length > 0) return value.output;
  return value.error ?? value.classification.reason;
}

function createTaskIssueResult(
  task: AgentTask,
  elapsedMs: number,
  outcome: AmbiguousKind,
  value: AttemptValue,
): SpawnResult {
  return {
    outcome,
    description: task.description,
    agent: task.agent,
    elapsedMs,
    output: readIssueOutput(value),
  };
}

function buildIdentity(task: AgentTask, ownerSessionId: string): TaskIdentity {
  return deriveTaskIdentity({
    agent: task.agent,
    description: task.description,
    prompt: task.prompt,
    ownerSessionId,
  });
}

function buildClassifierField(settled: SettledAttempt): string {
  const retries = settled.retries > 0 ? ` retries=${settled.retries}` : "";
  const budget = settled.budgetExhausted
    ? ` budget_exhausted=true transient_budget_ms=${config.subagent.transientRetryBudgetMs}`
    : "";
  return `${settled.class}: ${settled.value.classification.reason}${retries}${budget}`;
}

function buildFenceField(fence: FenceResult): string {
  if (fence.conflictSessionId === null) return fence.decision;
  return `${fence.decision}:${fence.conflictSessionId}`;
}

function attachDiagnostics(task: AgentTask, result: SpawnResult, fields: DiagnosticFields): SpawnResult {
  const diagnostics = buildDiagnosticLine(fields);
  const withDiagnostics: SpawnResult = diagnostics.length > 0 ? { ...result, diagnostics } : result;
  logSpawnDiagnostics(task, withDiagnostics, fields, diagnostics);
  return withDiagnostics;
}

function logSpawnDiagnostics(
  task: AgentTask,
  result: SpawnResult,
  fields: DiagnosticFields,
  diagnostics: string,
): void {
  try {
    log.info(
      DIAGNOSTICS_EVENT,
      JSON.stringify({ task: task.description, agent: task.agent, ...fields, diagnostics, outcome: result.outcome }),
    );
  } catch {
    // Diagnostics must never change spawn execution.
  }
}

function blockedFenceResult(task: AgentTask, fence: FenceResult, started: number): SpawnResult {
  const conflictSessionId = fence.conflictSessionId ?? UNKNOWN_SESSION_ID;
  return {
    outcome: SPAWN_OUTCOMES.BLOCKED,
    description: task.description,
    agent: task.agent,
    elapsedMs: Date.now() - started,
    output: `Generation fence: ${fence.decision}; conflict session ${conflictSessionId}`,
  };
}

function registerRunning(
  registry: SpawnSessionRegistry,
  task: AgentTask,
  sessionId: string,
  ownerSessionId: string,
  identity: TaskIdentity,
): void {
  registry.registerRunning({
    sessionId,
    agent: task.agent,
    description: task.description,
    ownerSessionId,
    runId: identity.runId,
    generation: identity.generation,
    taskIdentity: identity.taskIdentity,
  });
}

async function runVerifier(
  verifier: SpawnAgentToolOptions["verifier"],
  settled: { readonly value: AttemptValue },
  _ambiguousKind: AmbiguousKind,
): Promise<VerifierVerdict> {
  const marker = settled.value.classification.markerHit;
  if (!verifier || !marker) return VERIFIER_VERDICTS.FALLBACK;
  try {
    const verdict = await verifier({ assistantText: settled.value.output, marker });
    if (verdict === null) return VERIFIER_VERDICTS.FALLBACK;
    if (verdict.decision === VERIFIER_DECISIONS.FINAL) return VERIFIER_VERDICTS.FINAL;
    return VERIFIER_VERDICTS.NARRATIVE;
  } catch {
    return VERIFIER_VERDICTS.FALLBACK;
  }
}

async function finalizeIssueSession(
  ctx: PluginInput,
  task: AgentTask,
  options: ResolvedSpawnAgentToolOptions,
  elapsedMs: number,
  value: AttemptValue,
  outcome: AmbiguousKind,
  allowMissingSession = false,
): Promise<SpawnResult> {
  if (value.sessionId === null && !allowMissingSession) return createHardFailureResult(task, elapsedMs, value);
  await cleanupSession(ctx, task, options, value.sessionId);
  return createTaskIssueResult(task, elapsedMs, outcome, value);
}

async function handleVerification(
  ctx: PluginInput,
  task: AgentTask,
  options: ResolvedSpawnAgentToolOptions,
  settled: SettledAttempt,
  elapsedMs: number,
): Promise<{ readonly result: SpawnResult; readonly verifier: string }> {
  const ambiguousKind = settled.value.classification.ambiguousKind;
  if (!ambiguousKind) {
    options.spawnRegistry.complete(settled.value.sessionId ?? UNKNOWN_SESSION_ID);
    await deleteInternalSession({ ctx, sessionId: settled.value.sessionId, agent: task.agent });
    return { result: createSuccessResult(task, elapsedMs, settled.value.output), verifier: "fallback" };
  }
  const verifier = await runVerifier(options.verifier, settled, ambiguousKind);
  if (verifier === VERIFIER_VERDICTS.FINAL) {
    const result = await finalizeIssueSession(ctx, task, options, elapsedMs, settled.value, ambiguousKind);
    return { result, verifier };
  }
  options.spawnRegistry.complete(settled.value.sessionId ?? UNKNOWN_SESSION_ID);
  await deleteInternalSession({ ctx, sessionId: settled.value.sessionId, agent: task.agent });
  return { result: createSuccessResult(task, elapsedMs, settled.value.output), verifier };
}

function evaluateTaskFence(
  options: ResolvedSpawnAgentToolOptions,
  ownerSessionId: string,
  identity: TaskIdentity,
): FenceResult {
  return evaluateFence(options.spawnRegistry, {
    ownerSessionId,
    runId: identity.runId,
    generation: identity.generation,
    taskIdentity: identity.taskIdentity,
  });
}

async function runSpawnAttempt(
  ctx: PluginInput,
  task: AgentTask,
  options: ResolvedSpawnAgentToolOptions,
  ownerSessionId: string,
  identity: TaskIdentity,
): Promise<SettledAttempt> {
  let registeredSessionId: string | null = null;
  const onCreated = (sessionId: string): void => {
    if (registeredSessionId === sessionId) return;
    registerRunning(options.spawnRegistry, task, sessionId, ownerSessionId, identity);
    registeredSessionId = sessionId;
  };
  const onTransientSession = (sessionId: string): void => {
    options.spawnRegistry.complete(sessionId);
    if (registeredSessionId === sessionId) registeredSessionId = null;
  };
  const available = options.availableModels ?? EMPTY_MODELS;
  const runSession =
    options.executeAgentSession ??
    ((c: PluginInput, t: AgentTask) => executeAgentSessionWith(c, t, available, ownerSessionId, onCreated));
  const settled = await retryOnTransient(() => runAttempt(ctx, task, runSession, onTransientSession), {
    retries: config.subagent.transientRetries,
    backoffMs: config.subagent.transientBackoffMs,
    retryBudgetMs: config.subagent.transientRetryBudgetMs,
    sleep: options.retrySleep,
    now: options.retryNow,
  });
  if (settled.value.sessionId !== null && registeredSessionId !== settled.value.sessionId)
    onCreated(settled.value.sessionId);
  return normalizeBudgetExhaustion(settled);
}

async function cleanupSession(
  ctx: PluginInput,
  task: AgentTask,
  options: ResolvedSpawnAgentToolOptions,
  sessionId: string | null,
): Promise<void> {
  options.spawnRegistry.complete(sessionId ?? UNKNOWN_SESSION_ID);
  await deleteInternalSession({ ctx, sessionId, agent: task.agent });
}

async function finalizeSettled(
  ctx: PluginInput,
  task: AgentTask,
  options: ResolvedSpawnAgentToolOptions,
  settled: SettledAttempt,
  elapsedMs: number,
  fields: DiagnosticFields,
): Promise<SpawnResult> {
  if (settled.class === INTERNAL_CLASSES.NEEDS_VERIFICATION) {
    const verified = await handleVerification(ctx, task, options, settled, elapsedMs);
    return attachDiagnostics(task, verified.result, { ...fields, verifier: verified.verifier });
  }
  if (settled.class === INTERNAL_CLASSES.REVIEW_CHANGES_REQUESTED) {
    await cleanupSession(ctx, task, options, settled.value.sessionId);
    return attachDiagnostics(task, createReviewChangesResult(task, elapsedMs, settled.value.output), fields);
  }
  if (settled.class === INTERNAL_CLASSES.SUCCESS) {
    await cleanupSession(ctx, task, options, settled.value.sessionId);
    return attachDiagnostics(task, createSuccessResult(task, elapsedMs, settled.value.output), fields);
  }
  if (settled.class === INTERNAL_CLASSES.TASK_ERROR || settled.class === INTERNAL_CLASSES.BLOCKED) {
    const result = await finalizeIssueSession(
      ctx,
      task,
      options,
      elapsedMs,
      settled.value,
      settled.class,
      settled.budgetExhausted,
    );
    return attachDiagnostics(task, result, fields);
  }
  await cleanupSession(ctx, task, options, settled.value.sessionId);
  return attachDiagnostics(task, createHardFailureResult(task, elapsedMs, settled.value), fields);
}

async function runAgent(
  ctx: PluginInput,
  task: AgentTask,
  toolCtx: ExtendedContext,
  options: ResolvedSpawnAgentToolOptions,
  progress?: ProgressState,
): Promise<SpawnResult> {
  const started = Date.now();
  updateProgress(toolCtx, progress, `Running ${task.agent}...`);
  const parentSessionId = getParentSessionId(toolCtx);
  const identity = buildIdentity(task, parentSessionId);
  const fence = evaluateTaskFence(options, parentSessionId, identity);
  if (fence.decision !== FENCE_DECISIONS.LAUNCH) {
    const result = blockedFenceResult(task, fence, started);
    return attachDiagnostics(task, result, { fence: buildFenceField(fence) });
  }
  const settled = await runSpawnAttempt(ctx, task, options, parentSessionId, identity);
  if (settled.budgetExhausted) {
    if (progress) updateProgress(toolCtx, progress, `${task.agent} retry budget exhausted`);
    else toolCtx.metadata?.({ title: `${task.agent} retry budget exhausted` });
  }
  const elapsedMs = Date.now() - started;
  const fields: DiagnosticFields = { classifier: buildClassifierField(settled), fence: buildFenceField(fence) };
  return finalizeSettled(ctx, task, options, settled, elapsedMs, fields);
}

function createRejectedResult(task: AgentTask, started: number, error: unknown): SpawnResult {
  return {
    outcome: SPAWN_OUTCOMES.HARD_FAILURE,
    description: task.description,
    agent: task.agent,
    elapsedMs: Date.now() - started,
    error: extractErrorMessage(error),
  };
}

async function runParallelAgents(
  ctx: PluginInput,
  agents: readonly AgentTask[],
  extCtx: ExtendedContext,
  options: ResolvedSpawnAgentToolOptions,
): Promise<string> {
  const started = Date.now();
  const progress: ProgressState = { completed: 0, total: agents.length, startTime: started };

  extCtx.metadata?.({ title: `Running ${agents.length} agents in parallel...` });

  const runWithProgress = async (task: AgentTask): Promise<SpawnResult> => {
    try {
      return await runAgent(ctx, task, extCtx, options, progress);
    } finally {
      progress.completed += 1;
      const elapsed = ((Date.now() - started) / MS_PER_SECOND).toFixed(0);
      extCtx.metadata?.({ title: `[${progress.completed}/${agents.length}] ${task.agent} done (${elapsed}s)` });
    }
  };

  const settled = await Promise.allSettled(agents.map(runWithProgress));
  const results = settled.map((outcome, index) => {
    if (outcome.status === "fulfilled") return outcome.value;
    return createRejectedResult(agents[index], started, outcome.reason);
  });

  const totalTime = ((Date.now() - started) / MS_PER_SECOND).toFixed(1);
  extCtx.metadata?.({ title: `${agents.length} agents completed in ${totalTime}s` });
  return formatSpawnResults(results);
}

interface WarmupBeforeFanoutConfig {
  readonly enabled: boolean;
  readonly fanoutThreshold: number;
  readonly capsuleBytesThreshold: number;
  readonly timeoutMs: number;
  readonly failOpen: boolean;
  readonly recordCachedTokens: boolean;
}

type WarmupRecognizedError = Extract<WarmupSkipReason, "capsule_stale" | "capsule_unsafe">;

interface WarmupEvaluationContext {
  readonly perTaskShas: readonly string[];
  readonly capsuleRef: NonNullable<AgentTask["contextCapsule"]> | null;
  readonly capsuleRefsBySha: Readonly<Record<string, NonNullable<AgentTask["contextCapsule"]>>>;
  readonly targetModel: WarmupTargetModel | null;
  readonly perTaskProviders: readonly string[];
}

export interface WarmupBeforeFanoutDeps {
  readonly config: WarmupBeforeFanoutConfig;
  readonly explicitRequest: boolean;
  readonly resolveTargetModel: (tasks: readonly AgentTask[]) => WarmupTargetModel | null;
  readonly resolvePerTaskProviders: (tasks: readonly AgentTask[]) => readonly string[];
  readonly runRunner: (input: {
    readonly capsule: NonNullable<AgentTask["contextCapsule"]>;
    readonly model: WarmupTargetModel;
    readonly timeoutMs: number;
  }) => Promise<WarmupRunnerResult>;
  readonly resolveTaskCapsule?: (task: AgentTask) => Promise<ResolvedTaskCapsule>;
  readonly now: () => number;
  readonly recognizeError?: (e: unknown) => WarmupRecognizedError | null;
}

function formatWarmupDiagnostic(m: WarmupMetrics): string {
  if (!m.attempted) return `Capsule warmup: skipped (${m.skipReason ?? "unknown"})`;
  const latency = m.latencyMs === "unavailable" ? "n/a" : `${m.latencyMs}ms`;
  const cached = m.cachedTokens === "unavailable" ? "n/a" : String(m.cachedTokens);
  return `Capsule warmup: attempted outcome=${m.outcome} latency=${latency} cached_tokens=${cached} fanout=${m.fanoutSize}`;
}

function getWarmupCapsule(tasks: readonly AgentTask[]): {
  readonly perTaskShas: readonly string[];
  readonly sharedSha: string;
  readonly capsuleRef: NonNullable<AgentTask["contextCapsule"]> | null;
  readonly hasMissingCapsule: boolean;
} {
  const perTaskShas = tasks.map((t) => t.contextCapsule?.sha ?? "");
  const hasMissingCapsule = perTaskShas.some((sha) => sha.length === 0);
  const sharedSha = perTaskShas.find((s) => s.length > 0) ?? "";
  const capsuleRef = hasMissingCapsule
    ? null
    : (tasks.find((t) => t.contextCapsule?.sha === sharedSha)?.contextCapsule ?? null);
  return { perTaskShas, sharedSha, capsuleRef, hasMissingCapsule };
}

function shouldEmitWarmupDiagnostic(deps: WarmupBeforeFanoutDeps, metrics: WarmupMetrics): boolean {
  if (!deps.config.enabled) return false;
  return metrics.skipReason !== "disabled";
}

function buildWarmupDecision(
  tasks: readonly AgentTask[],
  deps: WarmupBeforeFanoutDeps,
  context: WarmupEvaluationContext,
  recognized: WarmupRecognizedError | null,
): ReturnType<typeof decideWarmup> {
  return decideWarmup({
    enabled: deps.config.enabled,
    explicitRequest: deps.explicitRequest,
    fanoutThreshold: deps.config.fanoutThreshold,
    capsuleBytesThreshold: deps.config.capsuleBytesThreshold,
    fanoutSize: tasks.length,
    capsuleRefsBySha: context.capsuleRefsBySha,
    perTaskShas: context.perTaskShas,
    targetModel: context.targetModel,
    perTaskProviders: context.perTaskProviders,
    capsuleStale: recognized === "capsule_stale",
    capsuleUnsafe: recognized === "capsule_unsafe",
  });
}

function buildWarmupSkip(
  tasks: readonly AgentTask[],
  deps: WarmupBeforeFanoutDeps,
  recognized: WarmupRecognizedError,
  context: WarmupEvaluationContext,
): WarmupMetrics {
  const decision = buildWarmupDecision(tasks, deps, context, recognized);
  return assembleWarmupMetrics({
    decision,
    runnerResult: null,
    capsule: context.capsuleRef,
    model: context.targetModel,
    fanoutSize: tasks.length,
  });
}

function buildWarmupContext(tasks: readonly AgentTask[], deps: WarmupBeforeFanoutDeps): WarmupEvaluationContext {
  const { perTaskShas, sharedSha, capsuleRef, hasMissingCapsule } = getWarmupCapsule(tasks);
  return {
    perTaskShas,
    capsuleRef,
    capsuleRefsBySha: !hasMissingCapsule && capsuleRef ? { [sharedSha]: capsuleRef } : {},
    targetModel: deps.resolveTargetModel(tasks),
    perTaskProviders: deps.resolvePerTaskProviders(tasks),
  };
}

function buildWarmupOutcome(
  tasks: readonly AgentTask[],
  deps: WarmupBeforeFanoutDeps,
  context: WarmupEvaluationContext,
  decision: ReturnType<typeof decideWarmup>,
  runnerResult: WarmupRunnerResult | null,
): { metrics: WarmupMetrics; diagnosticLine: string | null } {
  const metrics = assembleWarmupMetrics({
    decision,
    runnerResult,
    capsule: context.capsuleRef,
    model: context.targetModel,
    fanoutSize: tasks.length,
  });
  const diagnosticLine = shouldEmitWarmupDiagnostic(deps, metrics) ? formatWarmupDiagnostic(metrics) : null;
  return { metrics, diagnosticLine };
}

function buildDefensiveWarmupSkip(
  tasks: readonly AgentTask[],
  deps: WarmupBeforeFanoutDeps,
  context: WarmupEvaluationContext,
): { metrics: WarmupMetrics; diagnosticLine: string | null } {
  const skipReason: WarmupSkipReason = context.capsuleRef === null ? "no_capsule" : "no_target_model";
  return buildWarmupOutcome(tasks, deps, context, { verdict: "skip", skipReason }, null);
}

function recognizedWarmupSkipOutcome(
  tasks: readonly AgentTask[],
  deps: WarmupBeforeFanoutDeps,
  context: WarmupEvaluationContext,
  recognized: WarmupRecognizedError,
): { metrics: WarmupMetrics; diagnosticLine: string } {
  const metrics = buildWarmupSkip(tasks, deps, recognized, context);
  return { metrics, diagnosticLine: formatWarmupDiagnostic(metrics) };
}

function errorWarmupResult(error: unknown): WarmupRunnerResult {
  return {
    outcome: "error",
    latencyMs: 0,
    cachedTokens: "unavailable",
    errorMessage: extractErrorMessage(error),
  };
}

async function runWarmupAttempt(
  tasks: readonly AgentTask[],
  deps: WarmupBeforeFanoutDeps,
  context: WarmupEvaluationContext,
  decision: ReturnType<typeof decideWarmup>,
): Promise<{ metrics: WarmupMetrics; diagnosticLine: string | null }> {
  if (context.capsuleRef === null || context.targetModel === null)
    return buildDefensiveWarmupSkip(tasks, deps, context);
  try {
    const runner = await deps.runRunner({
      capsule: context.capsuleRef,
      model: context.targetModel,
      timeoutMs: deps.config.timeoutMs,
    });
    const recognized = runner.outcome === "error" ? (deps.recognizeError?.(runner.errorMessage) ?? null) : null;
    if (recognized !== null) return recognizedWarmupSkipOutcome(tasks, deps, context, recognized);
    return buildWarmupOutcome(tasks, deps, context, decision, runner);
  } catch (error) {
    const recognized = deps.recognizeError?.(error) ?? null;
    if (recognized !== null) return recognizedWarmupSkipOutcome(tasks, deps, context, recognized);
    return buildWarmupOutcome(tasks, deps, context, decision, errorWarmupResult(error));
  }
}

export async function runWarmupBeforeFanoutForTest(
  tasks: readonly AgentTask[],
  deps: WarmupBeforeFanoutDeps,
): Promise<{ metrics: WarmupMetrics; diagnosticLine: string | null }> {
  const effectiveTasks: AgentTask[] = [];
  for (const task of tasks) {
    const resolved = deps.resolveTaskCapsule
      ? await deps.resolveTaskCapsule(task)
      : { ok: true as const, contextCapsule: task.contextCapsule ?? null, source: "none" as const };
    if (!resolved.ok) throw new Error(resolved.message);
    effectiveTasks.push(taskWithResolvedCapsule(task, resolved.contextCapsule));
  }

  const context = buildWarmupContext(effectiveTasks, deps);
  const decision = buildWarmupDecision(effectiveTasks, deps, context, null);

  if (decision.verdict === "skip") {
    return buildWarmupOutcome(effectiveTasks, deps, context, decision, null);
  }

  return runWarmupAttempt(effectiveTasks, deps, context, decision);
}

function toWarmupTargetModel(model: ModelReference): WarmupTargetModel {
  return { providerId: model.providerID, modelId: model.modelID };
}

function resolveDefaultWarmupModel(available: ReadonlySet<string>): WarmupTargetModel | null {
  const fallback = resolveModelReference(config.model.default, available);
  return fallback === null ? null : toWarmupTargetModel(fallback);
}

function resolveWarmupTargetModel(
  tasks: readonly AgentTask[],
  available: ReadonlySet<string>,
): WarmupTargetModel | null {
  const resolved = tasks.map((task) => resolveTaskModel(task, available));
  if (resolved.some((model) => !model.ok)) return null;
  const explicit = resolved.find((model) => model.ok && model.model !== null);
  if (explicit?.ok && explicit.model !== null) return toWarmupTargetModel(explicit.model);
  return resolveDefaultWarmupModel(available);
}

function resolveWarmupProviders(tasks: readonly AgentTask[], available: ReadonlySet<string>): readonly string[] {
  const fallback = resolveDefaultWarmupModel(available);
  return tasks.map((task) => {
    const resolved = resolveTaskModel(task, available);
    if (!resolved.ok) return "";
    return resolved.model?.providerID ?? fallback?.providerId ?? "";
  });
}

function readCachedTokensFromUnknown(value: unknown, depth = 0): number | "unavailable" {
  if (depth > CACHED_TOKENS_SEARCH_DEPTH || !isRecord(value)) return "unavailable";
  for (const [key, nested] of Object.entries(value)) {
    if (CACHED_TOKENS_KEYS.has(key) && typeof nested === "number") return nested;
  }
  for (const nested of Object.values(value)) {
    const found = readCachedTokensFromUnknown(nested, depth + 1);
    if (found !== "unavailable") return found;
  }
  return "unavailable";
}

function recognizeWarmupError(error: unknown): WarmupRecognizedError | null {
  if (error instanceof WarmupStaleError) return "capsule_stale";
  if (error instanceof WarmupUnsafeError) return "capsule_unsafe";
  const message = extractErrorMessage(error);
  if (message.includes("WarmupStaleError")) return "capsule_stale";
  if (message.includes("WarmupUnsafeError")) return "capsule_unsafe";
  if (message.includes("stale-hint") || message.includes("warmup requires a fresh capsule")) return "capsule_stale";
  if (message.includes("safety post-check") || message.includes("forbidden token")) return "capsule_unsafe";
  return null;
}

function logWarmupMetrics(metrics: WarmupMetrics, diagnosticLine: string | null): void {
  try {
    log.info(
      DIAGNOSTICS_EVENT,
      JSON.stringify({ warmup: metrics, ...(diagnosticLine === null ? {} : { diagnostics: diagnosticLine }) }),
    );
  } catch {
    // Warmup diagnostics must never change spawn execution.
  }
}

function createWarmupRunner(ctx: PluginInput, extCtx: ExtendedContext): WarmupBeforeFanoutDeps["runRunner"] {
  return async ({ capsule, model, timeoutMs }) => {
    let promptResponse: unknown = null;
    return runWarmup(
      { capsule, model },
      {
        now: () => Date.now(),
        createSession: () =>
          createInternalSession({
            ctx,
            title: `Warmup capsule ${capsule.sha.slice(0, CAPSULE_SHA_TITLE_LENGTH)}`,
            parentSessionId: getParentSessionId(extCtx),
          }),
        deleteSession: (sessionId) => deleteInternalSession({ ctx, sessionId, agent: "spawn-agent.warmup" }),
        sendPrompt: async (prompt, sessionId) => {
          promptResponse = await ctx.client.session.prompt({
            path: { id: sessionId },
            body: {
              parts: [{ type: "text" as const, text: prompt }],
              model: { providerID: model.providerId, modelID: model.modelId },
            },
            query: { directory: ctx.directory },
          });
          return readGuardedAssistantOutput(ctx, sessionId);
        },
        readCachedTokens: () =>
          config.subagent.capsuleWarmup.recordCachedTokens
            ? readCachedTokensFromUnknown(promptResponse)
            : "unavailable",
        timeoutMs,
        sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
      },
    );
  };
}

function createWarmupDeps(
  ctx: PluginInput,
  extCtx: ExtendedContext,
  options: ResolvedSpawnAgentToolOptions,
): WarmupBeforeFanoutDeps {
  const available = options.availableModels ?? EMPTY_MODELS;
  return {
    config: config.subagent.capsuleWarmup,
    explicitRequest: process.env[CAPSULE_WARMUP_FORCE_ENV] === "1",
    resolveTargetModel: (tasks) => resolveWarmupTargetModel(tasks, available),
    resolvePerTaskProviders: (tasks) => resolveWarmupProviders(tasks, available),
    runRunner: createWarmupRunner(ctx, extCtx),
    now: () => Date.now(),
    recognizeError: recognizeWarmupError,
  };
}

async function runWarmupBeforeFanout(
  ctx: PluginInput,
  tasks: readonly AgentTask[],
  extCtx: ExtendedContext,
  options: ResolvedSpawnAgentToolOptions,
): Promise<{ metrics: WarmupMetrics; diagnosticLine: string | null }> {
  const outcome = await runWarmupBeforeFanoutForTest(tasks, createWarmupDeps(ctx, extCtx, options));
  if (outcome.diagnosticLine !== null) logWarmupMetrics(outcome.metrics, outcome.diagnosticLine);
  return outcome;
}

const dispatchTasks = async (
  ctx: PluginInput,
  tasks: readonly AgentTask[],
  extCtx: ExtendedContext,
  options: ResolvedSpawnAgentToolOptions,
): Promise<string> => {
  const effectiveTasks: AgentTask[] = [];
  for (const task of tasks) {
    const capsule = await resolveTaskCapsule(ctx, task);
    if (!capsule.ok) return `${FAILURE_HEADER}\n\n${capsule.message}`;
    effectiveTasks.push(taskWithResolvedCapsule(task, capsule.contextCapsule));
  }

  if (effectiveTasks.length === 1) {
    const onlyTask = effectiveTasks[0];
    extCtx.metadata?.({ title: `Running ${onlyTask.agent}...` });
    const result = await runAgent(ctx, onlyTask, extCtx, options);
    return formatSpawnResults([result]);
  }
  const warmup = await runWarmupBeforeFanout(ctx, effectiveTasks, extCtx, options);
  const output = await runParallelAgents(ctx, effectiveTasks, extCtx, options);
  return warmup.diagnosticLine === null ? output : `${output}\n\n${warmup.diagnosticLine}`;
};

function logDumpPath(path: string | null): string {
  return path === null ? "" : ` Raw args dumped to ${path}.`;
}

export function buildAgentsSchema(): AgentsSchema {
  return sequenceSchema(taskObjectSchema).describe(
    "Tasks to spawn. Canonical: array of {agent, prompt, description}. A single task object or an indexed record is also accepted.",
  );
}

export function buildArgsShape(): { agents: AgentsSchema } {
  return { agents: buildAgentsSchema() };
}

export function createSpawnAgentTool(ctx: PluginInput, options: SpawnAgentToolOptions): ToolDefinition {
  const resolvedOptions = resolveOptions(options);
  return tool({
    description: TOOL_DESCRIPTION,
    args: { agents: buildAgentsSchema() },
    execute: async (args, toolCtx) => {
      const extCtx = toolCtx as ExtendedContext;
      if (isDebugDumpEnabled()) dumpRawArgs(TOOL_NAME, args);
      const outcome = normalizeSpawnAgentArgs(args);
      if (!outcome.ok) {
        const dumped = dumpRawArgs(TOOL_NAME, args);
        return `${FAILURE_HEADER}\n\n${outcome.message}${logDumpPath(dumped)}`;
      }
      return dispatchTasks(ctx, outcome.tasks, extCtx, resolvedOptions);
    },
  });
}
