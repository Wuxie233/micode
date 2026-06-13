---
date: 2026-05-16
topic: "lifecycle-pr-body-update-compat-addendum"
issue: 85
scope: lifecycle
contract: none
---

# Issue #85 Addendum: PR Body Update Compatibility

**Goal:** Remove the PR finish blocker caused by GitHub's deprecated `projectCards` GraphQL path during PR body update, while preserving existing PR #88 and continuing the PR finish path.

**Architecture:** Keep the existing PR upsert/reuse behavior and replace only the PR body write command. `gh pr view --json number,url,body` remains the read path because it requests explicit safe fields; `gh pr edit --body` is replaced with a minimal REST update via `gh api --method PATCH repos/{owner}/{repo}/pulls/<number> --raw-field body=<body>` to avoid the `repository.pullRequest.projectCards` GraphQL selection. Body update failure remains non-destructive and blocks before merge with a clear `pr_body_update_failed` note and preserved PR URL.

**Design:** Addendum to `/root/CODE/issue-85-lifecycle/thoughts/shared/designs/2026-05-16-lifecycle-conflict-resolver-response-ux-design.md` and existing issue #85 PR #88 finish recovery decision.

**Contract:** none — lifecycle internal GitHub CLI compatibility only.

**Reviewer coverage:** mandatory for every task. This touches lifecycle finish / PR mutation behavior and must prove no deprecated `projectCards` request is introduced.

---

## 行为承诺映射

| Blocker / Behavior | Covered by tasks | Reviewer policy |
| --- | --- | --- |
| Keep and reuse existing PR #88; do not close or recreate it | 1.1, 2.1 | mandatory: active PR preservation |
| PR body update must not call a `gh pr edit` path that triggers deprecated `projectCards` | 1.1 | mandatory: GitHub compatibility blocker |
| PR body update failure must stop before merge and report `pr_body_update_failed` cleanly | 1.1, 2.1 | mandatory: lifecycle finish safety |
| No force push, no reset hard, no history rewrite, no restart | 1.1, 2.1 | mandatory: hard safety |

---

## Dependency Graph

```
Batch 1 (parallel): 1.1 [PR helper compatibility - no deps]
Batch 2 (parallel): 2.1 [finish regression test - depends on 1.1]
```

---

## Batch 1: PR Helper Compatibility (parallel - 1 implementer)

All tasks in this batch have NO dependencies and run simultaneously.
Tasks: 1.1

### Task 1.1: PR Body Update Uses Minimal REST API
**File:** `src/lifecycle/pr.ts`
**Test:** `tests/lifecycle/pr.test.ts`
**Depends:** none
**Domain:** general
**Atlas-impact:** layer-update

```typescript
import { describe, expect, it } from "bun:test";

import { ISSUE_BODY_MARKERS } from "@/lifecycle/issue-body-markers";
import { postOnceSummaryComment, upsertPullRequest, writeReviewSummaryToPrBody } from "@/lifecycle/pr";
import type { LifecycleRunner, RunResult } from "@/lifecycle/runner";

const OK_EXIT_CODE = 0;
const FAILURE_EXIT_CODE = 1;
const EMPTY_OUTPUT = "";
const CWD = "/cwd";
const BRANCH = "issue/21-x";
const BASE_BRANCH = "main";
const PR_NUMBER = 7;
const CREATED_PR_NUMBER = 8;
const EXISTING_PR_URL = "https://github.com/o/r/pull/7";
const CREATED_PR_URL = "https://github.com/o/r/pull/8";
const SUMMARY_SECTION = "## AI Review Summary";

interface Call {
  readonly bin: "git" | "gh";
  readonly args: readonly string[];
  readonly cwd?: string;
}

interface FakeRunner {
  readonly runner: LifecycleRunner;
  readonly calls: readonly Call[];
}

const ok = (stdout = EMPTY_OUTPUT): RunResult => ({
  stdout,
  stderr: EMPTY_OUTPUT,
  exitCode: OK_EXIT_CODE,
});

const fail = (stderr = "boom"): RunResult => ({
  stdout: EMPTY_OUTPUT,
  stderr,
  exitCode: FAILURE_EXIT_CODE,
});

const fakeRunner = (gh: readonly RunResult[]): FakeRunner => {
  const calls: Call[] = [];
  let index = 0;
  const runner: LifecycleRunner = {
    git: async (args, options) => {
      calls.push({ bin: "git", args, cwd: options?.cwd });
      return ok();
    },
    gh: async (args, options) => {
      calls.push({ bin: "gh", args, cwd: options?.cwd });
      const completed = gh[index] ?? ok();
      index += 1;
      return completed;
    },
  };
  return { runner, calls };
};

describe("upsertPullRequest", () => {
  it("returns the existing PR when gh pr view succeeds", async () => {
    const view = ok(JSON.stringify({ number: PR_NUMBER, url: EXISTING_PR_URL, body: "old" }));
    const { runner, calls } = fakeRunner([view]);

    const outcome = await upsertPullRequest(runner, {
      cwd: CWD,
      branch: BRANCH,
      baseBranch: BASE_BRANCH,
    });

    expect(outcome.kind).toBe("reused");
    expect(outcome.prNumber).toBe(PR_NUMBER);
    expect(outcome.body).toBe("old");
    expect(calls[0]?.args).toEqual(["pr", "view", BRANCH, "--json", "number,url,body"]);
    expect(calls.some((call) => call.args[0] === "pr" && call.args[1] === "create")).toBe(false);
  });

  it("creates a PR when gh pr view fails", async () => {
    const view = fail("no pull requests found");
    const create = ok(`${CREATED_PR_URL}\n`);
    const reread = ok(JSON.stringify({ number: CREATED_PR_NUMBER, url: CREATED_PR_URL, body: "" }));
    const { runner, calls } = fakeRunner([view, create, reread]);

    const outcome = await upsertPullRequest(runner, {
      cwd: CWD,
      branch: BRANCH,
      baseBranch: BASE_BRANCH,
    });

    expect(outcome.kind).toBe("created");
    expect(outcome.prNumber).toBe(CREATED_PR_NUMBER);
    expect(outcome.url).toBe(CREATED_PR_URL);
    expect(calls[1]?.args).toEqual(["pr", "create", "--fill", "--base", BASE_BRANCH, "--head", BRANCH]);
  });

  it("returns failure when pr create fails", async () => {
    const { runner } = fakeRunner([fail(), fail("network")]);

    const outcome = await upsertPullRequest(runner, {
      cwd: CWD,
      branch: BRANCH,
      baseBranch: BASE_BRANCH,
    });

    expect(outcome.kind).toBe("failed");
    expect(outcome.note).toContain("gh_pr_create");
  });
});

describe("writeReviewSummaryToPrBody", () => {
  it("inserts the AI review block and updates PR body through gh api REST PATCH", async () => {
    const view = ok(JSON.stringify({ number: PR_NUMBER, url: "u", body: "Original." }));
    const { runner, calls } = fakeRunner([view, ok()]);

    const outcome = await writeReviewSummaryToPrBody(runner, {
      cwd: CWD,
      branch: BRANCH,
      section: `${SUMMARY_SECTION}\nVerdict: approved`,
    });

    expect(outcome.kind).toBe("updated");
    expect(calls[1]?.args.slice(0, 5)).toEqual(["api", "--method", "PATCH", "repos/{owner}/{repo}/pulls/7", "--raw-field"]);
    expect(calls[1]?.args.at(-1)).toContain("body=");
    const bodyField = calls[1]?.args.at(-1) ?? EMPTY_OUTPUT;
    expect(bodyField).toContain("Original.");
    expect(bodyField).toContain(ISSUE_BODY_MARKERS.AI_REVIEW_BEGIN);
    expect(bodyField).toContain("Verdict: approved");
    expect(bodyField).toContain(ISSUE_BODY_MARKERS.AI_REVIEW_END);
    expect(calls.some((call) => call.args.join(" ").includes("projectCards"))).toBe(false);
    expect(calls.some((call) => call.args[0] === "pr" && call.args[1] === "edit")).toBe(false);
  });

  it("updates the existing AI review block in place", async () => {
    const initial = [
      "Body.",
      "",
      ISSUE_BODY_MARKERS.AI_REVIEW_BEGIN,
      `${SUMMARY_SECTION}\nold`,
      ISSUE_BODY_MARKERS.AI_REVIEW_END,
      "",
    ].join("\n");
    const view = ok(JSON.stringify({ number: PR_NUMBER, url: "u", body: initial }));
    const { runner, calls } = fakeRunner([view, ok()]);

    await writeReviewSummaryToPrBody(runner, {
      cwd: CWD,
      branch: BRANCH,
      section: `${SUMMARY_SECTION}\nnew`,
    });

    const bodyField = calls[1]?.args.at(-1) ?? EMPTY_OUTPUT;
    expect(bodyField.match(/AI Review Summary/g)?.length ?? 0).toBe(1);
    expect(bodyField).toContain("new");
    expect(bodyField).not.toContain("old");
  });

  it("returns failed when REST PR body update fails without attempting merge-like recovery", async () => {
    const view = ok(JSON.stringify({ number: PR_NUMBER, url: "u", body: "" }));
    const { runner, calls } = fakeRunner([view, fail("GraphQL: Projects (classic) is being deprecated")]);

    const outcome = await writeReviewSummaryToPrBody(runner, {
      cwd: CWD,
      branch: BRANCH,
      section: SUMMARY_SECTION,
    });

    expect(outcome.kind).toBe("failed");
    expect(outcome.note).toContain("pr_body_update_failed");
    expect(outcome.note).toContain("Projects (classic) is being deprecated");
    expect(calls.some((call) => call.args[0] === "pr" && call.args[1] === "edit")).toBe(false);
    expect(calls.some((call) => call.args.join(" ").includes("projectCards"))).toBe(false);
  });

  it("returns no_pr when gh pr view fails", async () => {
    const { runner } = fakeRunner([fail()]);

    const outcome = await writeReviewSummaryToPrBody(runner, {
      cwd: CWD,
      branch: BRANCH,
      section: SUMMARY_SECTION,
    });

    expect(outcome.kind).toBe("no_pr");
  });
});

describe("postOnceSummaryComment", () => {
  it("posts a single comment with the marker when the marker is absent", async () => {
    const { runner, calls } = fakeRunner([ok(JSON.stringify([{ body: "unrelated" }])), ok()]);

    const outcome = await postOnceSummaryComment(runner, {
      cwd: CWD,
      branch: BRANCH,
      section: SUMMARY_SECTION,
    });

    expect(outcome.kind).toBe("posted");
    const commentBody = calls[1]?.args[calls[1].args.length - 1] ?? EMPTY_OUTPUT;
    expect(commentBody).toContain(ISSUE_BODY_MARKERS.AI_REVIEW_COMMENT);
    expect(commentBody).toContain(SUMMARY_SECTION);
  });

  it("skips when an AI-review-marked comment already exists", async () => {
    const markerBody = `${ISSUE_BODY_MARKERS.AI_REVIEW_COMMENT}\nold`;
    const { runner, calls } = fakeRunner([ok(JSON.stringify([{ body: markerBody }]))]);

    const outcome = await postOnceSummaryComment(runner, {
      cwd: CWD,
      branch: BRANCH,
      section: SUMMARY_SECTION,
    });

    expect(outcome.kind).toBe("skipped");
    expect(calls.some((call) => call.args[0] === "pr" && call.args[1] === "comment")).toBe(false);
  });

  it("skips when a wrapped comments response contains the marker", async () => {
    const response = { comments: [{ body: `${ISSUE_BODY_MARKERS.AI_REVIEW_COMMENT}\nold` }] };
    const { runner } = fakeRunner([ok(JSON.stringify(response))]);

    const outcome = await postOnceSummaryComment(runner, {
      cwd: CWD,
      branch: BRANCH,
      section: SUMMARY_SECTION,
    });

    expect(outcome.kind).toBe("skipped");
  });

  it("returns failed when comment post fails", async () => {
    const { runner } = fakeRunner([ok("[]"), fail("rate-limit")]);

    const outcome = await postOnceSummaryComment(runner, {
      cwd: CWD,
      branch: BRANCH,
      section: SUMMARY_SECTION,
    });

    expect(outcome.kind).toBe("failed");
    expect(outcome.note).toContain("pr_comment_failed");
  });
});
```

```typescript
import * as v from "valibot";

import { ISSUE_BODY_MARKERS, replaceBetween } from "./issue-body-markers";
import type { LifecycleRunner, RunResult } from "./runner";

const OK_EXIT_CODE = 0;
const PR_URL_PATTERN = /https:\/\/github\.com\/\S+\/pull\/(\d+)/;
const DETAIL_SEPARATOR = ": ";
const OUTPUT_SEPARATOR = " ";
const PR_BODY_UPDATE_FAILED = "pr_body_update_failed";
const PR_COMMENT_FAILED = "pr_comment_failed";
const GH_PR_CREATE_FAILED = "gh_pr_create";
const PR_VIEW_FIELDS = "number,url,body";
const COMMENT_FIELDS = "comments";

const PR_VIEW = ["pr", "view"] as const;
const PR_CREATE = ["pr", "create"] as const;
const PR_COMMENT = ["pr", "comment"] as const;
const GH_API = "api";
const METHOD_FLAG = "--method";
const PATCH_METHOD = "PATCH";
const RAW_FIELD_FLAG = "--raw-field";
const FILL_FLAG = "--fill";
const BASE_FLAG = "--base";
const HEAD_FLAG = "--head";
const JSON_FLAG = "--json";
const BODY_FLAG = "--body";

const PrViewSchema = v.object({
  number: v.number(),
  url: v.string(),
  body: v.optional(v.nullable(v.string())),
});

const CommentSchema = v.object({
  body: v.optional(v.nullable(v.string())),
});

const CommentsSchema = v.array(CommentSchema);
const CommentsWrapperSchema = v.object({
  comments: v.optional(CommentsSchema),
});

interface PrIdentity {
  readonly prNumber: number;
  readonly url: string;
  readonly body: string;
}

export interface UpsertInput {
  readonly cwd: string;
  readonly branch: string;
  readonly baseBranch: string;
}

export type UpsertOutcome =
  | { readonly kind: "reused"; readonly prNumber: number; readonly url: string; readonly body: string }
  | { readonly kind: "created"; readonly prNumber: number; readonly url: string; readonly body: string }
  | { readonly kind: "failed"; readonly note: string };

export interface BodyInjectInput {
  readonly cwd: string;
  readonly branch: string;
  readonly section: string;
}

export type BodyInjectOutcome =
  | { readonly kind: "updated"; readonly prNumber: number }
  | { readonly kind: "no_pr" }
  | { readonly kind: "failed"; readonly note: string };

export interface CommentInput {
  readonly cwd: string;
  readonly branch: string;
  readonly section: string;
}

export type CommentOutcome =
  | { readonly kind: "posted" }
  | { readonly kind: "skipped" }
  | { readonly kind: "no_pr" }
  | { readonly kind: "failed"; readonly note: string };

const succeeded = (run: RunResult): boolean => run.exitCode === OK_EXIT_CODE;

const formatFailure = (label: string, run: RunResult): string => {
  const pieces = [run.stderr.trim(), run.stdout.trim()].filter((piece) => piece.length > 0);
  if (pieces.length > 0) return `${label}${DETAIL_SEPARATOR}${pieces.join(OUTPUT_SEPARATOR)}`;
  return `${label}${DETAIL_SEPARATOR}exit code ${run.exitCode}`;
};

const parseUrl = (stdout: string): PrIdentity | null => {
  const match = PR_URL_PATTERN.exec(stdout);
  if (!match) return null;
  const prNumber = Number.parseInt(match[1] ?? "", 10);
  if (!Number.isSafeInteger(prNumber) || prNumber <= 0) return null;
  return { prNumber, url: match[0], body: "" };
};

const parsePrView = (stdout: string): PrIdentity | null => {
  try {
    const raw: unknown = JSON.parse(stdout);
    const parsed = v.safeParse(PrViewSchema, raw);
    if (!parsed.success) return null;
    return { prNumber: parsed.output.number, url: parsed.output.url, body: parsed.output.body ?? "" };
  } catch {
    return parseUrl(stdout);
  }
};

const ghPrView = async (runner: LifecycleRunner, cwd: string, branch: string): Promise<PrIdentity | null> => {
  const run = await runner.gh([...PR_VIEW, branch, JSON_FLAG, PR_VIEW_FIELDS], { cwd });
  if (!succeeded(run)) return null;
  return parsePrView(run.stdout);
};

const hasCommentMarker = (comments: readonly v.InferOutput<typeof CommentSchema>[]): boolean =>
  comments.some((comment) => (comment.body ?? "").includes(ISSUE_BODY_MARKERS.AI_REVIEW_COMMENT));

const commentAlreadyPosted = (stdout: string): boolean => {
  try {
    const raw: unknown = JSON.parse(stdout);
    const parsed = Array.isArray(raw) ? v.safeParse(CommentsSchema, raw) : v.safeParse(CommentsWrapperSchema, raw);
    if (!parsed.success) return false;
    const comments = Array.isArray(parsed.output) ? parsed.output : (parsed.output.comments ?? []);
    return hasCommentMarker(comments);
  } catch {
    return false;
  }
};

const updatePrBody = async (
  runner: LifecycleRunner,
  cwd: string,
  prNumber: number,
  body: string,
): Promise<RunResult> =>
  runner.gh([GH_API, METHOD_FLAG, PATCH_METHOD, `repos/{owner}/{repo}/pulls/${prNumber}`, RAW_FIELD_FLAG, `body=${body}`], {
    cwd,
  });

export async function upsertPullRequest(runner: LifecycleRunner, input: UpsertInput): Promise<UpsertOutcome> {
  const existing = await ghPrView(runner, input.cwd, input.branch);
  if (existing) return { kind: "reused", ...existing };

  const created = await runner.gh([...PR_CREATE, FILL_FLAG, BASE_FLAG, input.baseBranch, HEAD_FLAG, input.branch], {
    cwd: input.cwd,
  });
  if (!succeeded(created)) return { kind: "failed", note: formatFailure(GH_PR_CREATE_FAILED, created) };

  const fresh = await ghPrView(runner, input.cwd, input.branch);
  if (fresh) return { kind: "created", ...fresh };
  return { kind: "failed", note: formatFailure(GH_PR_CREATE_FAILED, created) };
}

export async function writeReviewSummaryToPrBody(
  runner: LifecycleRunner,
  input: BodyInjectInput,
): Promise<BodyInjectOutcome> {
  const pr = await ghPrView(runner, input.cwd, input.branch);
  if (!pr) return { kind: "no_pr" };

  const nextBody = replaceBetween(
    pr.body,
    ISSUE_BODY_MARKERS.AI_REVIEW_BEGIN,
    ISSUE_BODY_MARKERS.AI_REVIEW_END,
    input.section,
  );
  const edited = await updatePrBody(runner, input.cwd, pr.prNumber, nextBody);
  if (!succeeded(edited)) return { kind: "failed", note: formatFailure(PR_BODY_UPDATE_FAILED, edited) };
  return { kind: "updated", prNumber: pr.prNumber };
}

export async function postOnceSummaryComment(runner: LifecycleRunner, input: CommentInput): Promise<CommentOutcome> {
  const list = await runner.gh([...PR_VIEW, input.branch, JSON_FLAG, COMMENT_FIELDS], { cwd: input.cwd });
  if (!succeeded(list)) return { kind: "no_pr" };
  if (commentAlreadyPosted(list.stdout)) return { kind: "skipped" };

  const body = `${ISSUE_BODY_MARKERS.AI_REVIEW_COMMENT}\n${input.section}`;
  const posted = await runner.gh([...PR_COMMENT, input.branch, BODY_FLAG, body], { cwd: input.cwd });
  if (!succeeded(posted)) return { kind: "failed", note: formatFailure(PR_COMMENT_FAILED, posted) };
  return { kind: "posted" };
}
```

**Implementation notes:** Design requires removing/replacing the PR body update path that triggers deprecated `projectCards`. Implementing body writes as `gh api --method PATCH repos/{owner}/{repo}/pulls/<number> --raw-field body=<body>` because it uses GitHub REST's update-a-pull-request endpoint and does not request GraphQL PR project fields. Preserve `gh pr view --json number,url,body` for identity/body reads because it explicitly requests only safe fields.

**Verify:** `bun test tests/lifecycle/pr.test.ts`
**Commit:** `fix(lifecycle): update PR body through REST api`

---

## Batch 2: Finish Regression (parallel - 1 implementer)

All tasks in this batch depend on Batch 1 completing.
Tasks: 2.1

### Task 2.1: Finish PR Body Failure Regression
**File:** `tests/lifecycle/merge.test.ts`
**Test:** `tests/lifecycle/merge.test.ts`
**Depends:** 1.1 (uses REST PR body update behavior from `src/lifecycle/pr.ts`)
**Domain:** general
**Atlas-impact:** none

```typescript
it("preserves existing PR and blocks merge cleanly when REST body update fails", async () => {
  const runner = createRunner({
    gh: [createPrView("Existing PR #88 body."), createPrView("Existing PR #88 body."), createFailure("permission denied")],
  });

  const outcome = await finishLifecycle(runner, {
    cwd: CWD,
    branch: BRANCH,
    worktree: WORKTREE,
    mergeStrategy: "pr",
    waitForChecks: false,
    baseBranch: "main",
    reviewSummarySection: REVIEW_SUMMARY,
  });

  expect(outcome.merged).toBe(false);
  expect(outcome.prUrl).toBe(PR_URL);
  expect(outcome.note).toContain("pr_body_update_failed");
  expect(outcome.note).toContain("permission denied");
  expect(runner.calls.some((call) => call.bin === "gh" && call.args[1] === "merge")).toBe(false);
  expect(runner.calls.some((call) => call.bin === "gh" && call.args[0] === "pr" && call.args[1] === "create")).toBe(false);
  expect(runner.calls.some((call) => call.bin === "gh" && call.args[0] === "pr" && call.args[1] === "edit")).toBe(false);
  expect(runner.calls.some((call) => call.args.join(" ").includes("projectCards"))).toBe(false);
});
```

```typescript
// Modify existing `tests/lifecycle/merge.test.ts` only.
// Keep the current `blocks merge with pr_body_update_failed when summary injection fails` test.
// Add the test above inside the existing `describe("finishLifecycle", () => { ... })` block near the other PR-path tests.
// The assertions intentionally verify the user-selected recovery route:
// - existing PR is preserved via `outcome.prUrl === PR_URL`;
// - no PR recreate (`gh pr create`) happens;
// - no merge happens after body update failure;
// - no deprecated `projectCards` token appears in any gh call;
// - no `gh pr edit` path remains in the PR body update path.
```

**Implementation notes:** This is a regression test only. It verifies `finishViaPr` continues to fail closed when PR body update fails, but preserves the active PR URL so PR #88 can be reused after the helper fix. It also proves the lifecycle finish path does not close/recreate the PR and does not use the deprecated GraphQL-adjacent `gh pr edit` command.

**Verify:** `bun test tests/lifecycle/merge.test.ts tests/lifecycle/pr.test.ts`
**Commit:** `test(lifecycle): cover PR body update finish blocker`
