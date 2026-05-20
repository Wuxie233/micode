import { describe, expect, it } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createCapsuleToken, hashText, renderCapsuleDocument } from "@/agents/context-capsule/format";
import { resolveCapsuleRef } from "@/agents/context-capsule/ref-resolver";
import type { CapsuleRefInput, CapsuleResolveFailureReason } from "@/agents/context-capsule/ref-resolver-types";
import { applySpawnTimeCapsuleGuard } from "@/agents/context-capsule/spawn-time-guard";
import type { ContextCapsuleFrontmatter, ContextCapsuleRef } from "@/agents/context-capsule/types";

const RESOLVER_FAILURE_REASONS = [
  "ref_and_content_conflict",
  "path_outside_allowlist",
  "capsule_file_missing",
  "capsule_file_unreadable",
  "sha_mismatch",
  "token_mismatch",
  "non_capsule_file",
] as const satisfies readonly CapsuleResolveFailureReason[];

const GUARD_FAILURE_REASONS = [
  "secret_detected",
  "size_budget_exceeded",
] as const satisfies readonly CapsuleResolveFailureReason[];

function frontmatter(overrides: Partial<ContextCapsuleFrontmatter> = {}): ContextCapsuleFrontmatter {
  return {
    lifecycle_issue: 112,
    branch: "issue-112-context-capsule-ref",
    head_sha: "abc123",
    worktree: "/root/CODE/issue-112-context-capsule-ref",
    created_at: "2026-05-21T00:00:00.000Z",
    source_files: ["src/agents/context-capsule/ref-resolver.ts"],
    source_hashes: { "src/agents/context-capsule/ref-resolver.ts": "resolver-hash" },
    conversation_anchor: null,
    generated_by: null,
    dispatch_kind: null,
    parent_capsule: null,
    ...overrides,
  };
}

function capsuleDocument(overrides: Partial<ContextCapsuleFrontmatter> = {}, body = "## Capsule\n\n- Confirmed.\n") {
  const fm = frontmatter(overrides);
  const document = renderCapsuleDocument(fm, body);
  return { document, frontmatter: fm };
}

function input(overrides: Partial<CapsuleRefInput> = {}): CapsuleRefInput {
  return {
    path: "",
    sha: "",
    token: "",
    content: "",
    ...overrides,
  };
}

function capsule(content: string, overrides: Partial<ContextCapsuleRef> = {}): ContextCapsuleRef {
  return {
    path: "thoughts/shared/context-capsules/example.md",
    sha: hashText(content),
    token: "capsule-token",
    content,
    ...overrides,
  };
}

function withTempStore(run: (paths: { root: string; store: string }) => void | Promise<void>) {
  return async () => {
    const root = mkdtempSync(join(tmpdir(), "capsule-ref-error-matrix-"));
    const store = join(root, "thoughts/shared/context-capsules");
    mkdirSync(store, { recursive: true });
    try {
      await run({ root, store });
    } finally {
      rmSync(root, { force: true, recursive: true });
    }
  };
}

describe("context capsule ref resolver error matrix", () => {
  it("keeps the resolver and guard failure matrices aligned with the public failure union", () => {
    const covered = new Set<CapsuleResolveFailureReason>([...RESOLVER_FAILURE_REASONS, ...GUARD_FAILURE_REASONS]);
    expect([...covered].sort()).toEqual(
      [
        "capsule_file_missing",
        "capsule_file_unreadable",
        "non_capsule_file",
        "path_outside_allowlist",
        "ref_and_content_conflict",
        "secret_detected",
        "sha_mismatch",
        "size_budget_exceeded",
        "token_mismatch",
      ].sort(),
    );
  });

  it(
    "fails closed for every feasible resolver failure reason",
    withTempStore(async ({ root, store }) => {
      const { document, frontmatter: fm } = capsuleDocument();
      const validPath = join(store, "capsule.md");
      writeFileSync(validPath, document);

      const outsidePath = join(root, "outside.md");
      writeFileSync(outsidePath, document);

      const unreadablePath = join(store, "directory-instead-of-file.md");
      mkdirSync(unreadablePath);

      const nonCapsuleDocument = "## Not a capsule\n";
      const nonCapsulePath = join(store, "non-capsule.md");
      writeFileSync(nonCapsulePath, nonCapsuleDocument);

      const cases: readonly {
        readonly name: string;
        readonly expectedReason: (typeof RESOLVER_FAILURE_REASONS)[number];
        readonly input: CapsuleRefInput;
      }[] = [
        {
          name: "conflicting legacy content",
          expectedReason: "ref_and_content_conflict",
          input: input({
            path: validPath,
            sha: hashText(document),
            token: createCapsuleToken(fm),
            content: "different content",
          }),
        },
        {
          name: "path outside store allowlist",
          expectedReason: "path_outside_allowlist",
          input: input({ path: outsidePath, sha: hashText(document), token: createCapsuleToken(fm) }),
        },
        {
          name: "missing capsule file",
          expectedReason: "capsule_file_missing",
          input: input({ path: join(store, "missing.md"), sha: "sha", token: "token" }),
        },
        {
          name: "unreadable capsule path",
          expectedReason: "capsule_file_unreadable",
          input: input({ path: unreadablePath, sha: "sha", token: "token" }),
        },
        {
          name: "sha mismatch",
          expectedReason: "sha_mismatch",
          input: input({ path: validPath, sha: hashText("other"), token: createCapsuleToken(fm) }),
        },
        {
          name: "token mismatch",
          expectedReason: "token_mismatch",
          input: input({ path: validPath, sha: hashText(document), token: "wrong-token" }),
        },
        {
          name: "non-capsule file",
          expectedReason: "non_capsule_file",
          input: input({ path: nonCapsulePath, sha: hashText(nonCapsuleDocument), token: "token" }),
        },
      ];

      for (const testCase of cases) {
        const result = await resolveCapsuleRef(testCase.input, { workdir: root, capsuleStoreDir: store });
        expect(result, testCase.name).toMatchObject({ ok: false, reason: testCase.expectedReason });
      }
    }),
  );

  it(
    "fails closed for symlink escapes even when the apparent path is inside the store",
    withTempStore(async ({ root, store }) => {
      const { document, frontmatter: fm } = capsuleDocument();
      const outsidePath = join(root, "outside-capsule.md");
      const linkPath = join(store, "linked-capsule.md");
      writeFileSync(outsidePath, document);
      symlinkSync(outsidePath, linkPath);

      const result = await resolveCapsuleRef(
        input({ path: linkPath, sha: hashText(document), token: createCapsuleToken(fm) }),
        {
          workdir: root,
          capsuleStoreDir: store,
        },
      );

      expect(result).toMatchObject({ ok: false, reason: "path_outside_allowlist" });
    }),
  );

  it.each([
    ["authorization_header", "Authorization: Bearer abc123"],
    ["env_secret_assignment", "OPENAI_API_KEY=sk-example-value"],
    ["credential_url", "https://user:password@example.com/private.git"],
    ["raw_log_dump", "BEGIN RAW LOG\n[2026-05-21 00:00:00] DEBUG token=value"],
  ] as const)("fails closed for guarded capsule secret content: %s", (secretReason, content) => {
    const result = applySpawnTimeCapsuleGuard({ capsule: capsule(content) });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe("secret_detected");
      expect(result.detail.reason).toBe(secretReason);
    }
  });

  it("fails closed when capsule content cannot fit the spawn-time size budget", () => {
    const result = applySpawnTimeCapsuleGuard({ capsule: capsule("x".repeat(100 * 1024)) }, { budgetBytes: 256 });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe("size_budget_exceeded");
      expect(result.detail.path).toBe("thoughts/shared/context-capsules/example.md");
    }
  });
});
