import { describe, expect, it } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createCapsuleToken, hashText, renderCapsuleDocument } from "@/agents/context-capsule/format";
import { resolveCapsuleRef } from "@/agents/context-capsule/ref-resolver";
import type { CapsuleRefInput } from "@/agents/context-capsule/ref-resolver-types";
import { applySpawnTimeCapsuleGuard } from "@/agents/context-capsule/spawn-time-guard";
import type { ContextCapsuleFrontmatter } from "@/agents/context-capsule/types";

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

function capsuleDocument(body = "## Capsule\n\n- Confirmed.\n") {
  const fm = frontmatter();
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

function withTempStore(run: (paths: { root: string; store: string }) => void | Promise<void>) {
  return async () => {
    const root = mkdtempSync(join(tmpdir(), "capsule-legacy-content-"));
    const store = join(root, "thoughts/shared/context-capsules");
    mkdirSync(store, { recursive: true });
    try {
      await run({ root, store });
    } finally {
      rmSync(root, { force: true, recursive: true });
    }
  };
}

describe("legacy context capsule content compatibility", () => {
  it(
    "keeps matching legacy inline content as source=legacy and preserves the body",
    withTempStore(async ({ root, store }) => {
      const { document, frontmatter: fm } = capsuleDocument(
        "## Legacy capsule\n\n- Inline body stays authoritative.\n",
      );
      const path = join(store, "legacy.md");
      writeFileSync(path, document);

      const resolved = await resolveCapsuleRef(
        input({ path, sha: hashText(document), token: createCapsuleToken(fm), content: document }),
        {
          workdir: root,
          capsuleStoreDir: store,
        },
      );

      expect(resolved.ok).toBe(true);
      if (!resolved.ok) return;
      expect(resolved.source).toBe("legacy");
      expect(resolved.capsule.content).toBe(document);

      const guarded = applySpawnTimeCapsuleGuard({ capsule: resolved.capsule, source: resolved.source });

      expect(guarded.ok).toBe(true);
      if (!guarded.ok) return;
      expect(guarded.capsule.source).toBe("legacy");
      expect(guarded.capsule.content).toBe(document);
    }),
  );

  it(
    "fills ref-only capsule content from disk and marks it as source=ref",
    withTempStore(async ({ root, store }) => {
      const { document, frontmatter: fm } = capsuleDocument("## Ref capsule\n\n- Body comes from disk.\n");
      const path = join(store, "ref.md");
      writeFileSync(path, document);

      const resolved = await resolveCapsuleRef(
        input({ path, sha: hashText(document), token: createCapsuleToken(fm) }),
        {
          workdir: root,
          capsuleStoreDir: store,
        },
      );

      expect(resolved.ok).toBe(true);
      if (!resolved.ok) return;
      expect(resolved.source).toBe("ref");
      expect(resolved.capsule.content).toBe(document);

      const guarded = applySpawnTimeCapsuleGuard({ capsule: resolved.capsule, source: resolved.source });

      expect(guarded.ok).toBe(true);
      if (!guarded.ok) return;
      expect(guarded.capsule.source).toBe("ref");
      expect(guarded.capsule.content).toBe(document);
    }),
  );

  it(
    "allows tainted legacy content to resolve but rejects it at the spawn-time guard",
    withTempStore(async ({ root, store }) => {
      const { document, frontmatter: fm } = capsuleDocument("## Legacy capsule\n\nAuthorization: Bearer abc123\n");
      const path = join(store, "tainted-legacy.md");
      writeFileSync(path, document);

      const resolved = await resolveCapsuleRef(
        input({ path, sha: hashText(document), token: createCapsuleToken(fm), content: document }),
        {
          workdir: root,
          capsuleStoreDir: store,
        },
      );

      expect(resolved.ok).toBe(true);
      if (!resolved.ok) return;
      expect(resolved.source).toBe("legacy");
      expect(resolved.capsule.content).toBe(document);

      const guarded = applySpawnTimeCapsuleGuard({ capsule: resolved.capsule, source: resolved.source });

      expect(guarded.ok).toBe(false);
      if (guarded.ok) return;
      expect(guarded.reason).toBe("secret_detected");
      expect(guarded.detail.reason).toBe("authorization_header");
    }),
  );
});
