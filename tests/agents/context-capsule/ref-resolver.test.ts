import { describe, expect, it } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createCapsuleToken, hashText, renderCapsuleDocument } from "@/agents/context-capsule/format";
import { resolveCapsuleRef } from "@/agents/context-capsule/ref-resolver";
import type { CapsuleRefInput } from "@/agents/context-capsule/ref-resolver-types";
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

function withTempStore(run: (paths: { root: string; store: string }) => void | Promise<void>) {
  return async () => {
    const root = mkdtempSync(join(tmpdir(), "capsule-ref-resolver-"));
    const store = join(root, "thoughts/shared/context-capsules");
    mkdirSync(store, { recursive: true });
    try {
      await run({ root, store });
    } finally {
      rmSync(root, { force: true, recursive: true });
    }
  };
}

describe("context capsule ref resolver", () => {
  it(
    "resolves a ref-only capsule from the allowed store",
    withTempStore(async ({ root, store }) => {
      const { document, frontmatter: fm } = capsuleDocument();
      const path = join(store, "capsule.md");
      writeFileSync(path, document);

      const result = await resolveCapsuleRef(input({ path, sha: hashText(document), token: createCapsuleToken(fm) }), {
        workdir: root,
        capsuleStoreDir: store,
      });

      expect(result).toEqual({
        ok: true,
        capsule: { path, sha: hashText(document), token: createCapsuleToken(fm), content: document },
        source: "ref",
        bodyBytes: Buffer.byteLength(document),
      });
    }),
  );

  it(
    "uses matching legacy caller content without reading the file body",
    withTempStore(async ({ root, store }) => {
      const { document, frontmatter: fm } = capsuleDocument();
      const path = join(store, "missing-on-disk.md");

      const result = await resolveCapsuleRef(
        input({ path, sha: hashText(document), token: createCapsuleToken(fm), content: document }),
        {
          workdir: root,
          capsuleStoreDir: store,
        },
      );

      expect(result).toEqual({
        ok: true,
        capsule: { path, sha: hashText(document), token: createCapsuleToken(fm), content: document },
        source: "legacy",
        bodyBytes: Buffer.byteLength(document),
      });
    }),
  );

  it(
    "rejects conflicting legacy caller content",
    withTempStore(async ({ root, store }) => {
      const { document, frontmatter: fm } = capsuleDocument();
      const path = join(store, "capsule.md");
      writeFileSync(path, document);

      const result = await resolveCapsuleRef(
        input({ path, sha: hashText(document), token: createCapsuleToken(fm), content: "different content" }),
        { workdir: root, capsuleStoreDir: store },
      );

      expect(result).toEqual({
        ok: false,
        reason: "ref_and_content_conflict",
        detail: "Input supplied both a ref and non-matching inline content.",
      });
    }),
  );

  it(
    "rejects paths outside the capsule store allowlist",
    withTempStore(async ({ root, store }) => {
      const { document, frontmatter: fm } = capsuleDocument();
      const outside = join(root, "outside.md");
      writeFileSync(outside, document);

      const result = await resolveCapsuleRef(
        input({ path: outside, sha: hashText(document), token: createCapsuleToken(fm) }),
        {
          workdir: root,
          capsuleStoreDir: store,
        },
      );

      expect(result.ok).toBe(false);
      expect(result).toMatchObject({ reason: "path_outside_allowlist" });
    }),
  );

  it(
    "rejects the capsule store directory itself",
    withTempStore(async ({ root, store }) => {
      const result = await resolveCapsuleRef(input({ path: store, sha: "sha", token: "token" }), {
        workdir: root,
        capsuleStoreDir: store,
      });

      expect(result.ok).toBe(false);
      expect(result).toMatchObject({ reason: "path_outside_allowlist" });
    }),
  );

  it(
    "rejects symlink escapes from inside the capsule store",
    withTempStore(async ({ root, store }) => {
      const { document, frontmatter: fm } = capsuleDocument();
      const outside = join(root, "outside-capsule.md");
      const linkPath = join(store, "linked-capsule.md");
      writeFileSync(outside, document);
      symlinkSync(outside, linkPath);

      const result = await resolveCapsuleRef(
        input({ path: linkPath, sha: hashText(document), token: createCapsuleToken(fm) }),
        {
          workdir: root,
          capsuleStoreDir: store,
        },
      );

      expect(result.ok).toBe(false);
      expect(result).toMatchObject({ reason: "path_outside_allowlist" });
    }),
  );

  it(
    "resolves relative paths against workdir before applying the allowlist",
    withTempStore(async ({ root, store }) => {
      const { document, frontmatter: fm } = capsuleDocument();
      const path = join(store, "nested/capsule.md");
      mkdirSync(join(store, "nested"), { recursive: true });
      writeFileSync(path, document);
      const relativePath = path.slice(resolve(root).length + 1);

      const result = await resolveCapsuleRef(
        input({ path: relativePath, sha: hashText(document), token: createCapsuleToken(fm) }),
        {
          workdir: root,
          capsuleStoreDir: store,
        },
      );

      expect(result.ok).toBe(true);
      if (result.ok) expect(result.capsule.path).toBe(resolve(root, relativePath));
    }),
  );

  it(
    "distinguishes a missing capsule file",
    withTempStore(async ({ root, store }) => {
      const missingPath = join(store, "missing.md");

      const result = await resolveCapsuleRef(input({ path: missingPath, sha: "sha", token: "token" }), {
        workdir: root,
        capsuleStoreDir: store,
      });

      expect(result).toEqual({
        ok: false,
        reason: "capsule_file_missing",
        detail: `Capsule file does not exist: ${missingPath}`,
      });
    }),
  );

  it(
    "rejects sha mismatches",
    withTempStore(async ({ root, store }) => {
      const { document, frontmatter: fm } = capsuleDocument();
      const path = join(store, "capsule.md");
      writeFileSync(path, document);

      const result = await resolveCapsuleRef(input({ path, sha: hashText("other"), token: createCapsuleToken(fm) }), {
        workdir: root,
        capsuleStoreDir: store,
      });

      expect(result.ok).toBe(false);
      expect(result).toMatchObject({ reason: "sha_mismatch" });
    }),
  );

  it(
    "rejects token mismatches",
    withTempStore(async ({ root, store }) => {
      const { document } = capsuleDocument();
      const path = join(store, "capsule.md");
      writeFileSync(path, document);

      const result = await resolveCapsuleRef(input({ path, sha: hashText(document), token: "wrong-token" }), {
        workdir: root,
        capsuleStoreDir: store,
      });

      expect(result.ok).toBe(false);
      expect(result).toMatchObject({ reason: "token_mismatch" });
    }),
  );

  it(
    "rejects files without capsule frontmatter",
    withTempStore(async ({ root, store }) => {
      const document = "## Not a capsule\n";
      const path = join(store, "not-capsule.md");
      writeFileSync(path, document);

      const result = await resolveCapsuleRef(input({ path, sha: hashText(document), token: "token" }), {
        workdir: root,
        capsuleStoreDir: store,
      });

      expect(result).toEqual({
        ok: false,
        reason: "non_capsule_file",
        detail: "Capsule file must start with YAML frontmatter.",
      });
    }),
  );
});
