import { readFile, realpath } from "node:fs/promises";
import { isAbsolute, relative, resolve } from "node:path";
import { createCapsuleToken, hashText } from "./format";
import type { CapsuleRefInput, ResolvedCapsuleRefError, ResolvedCapsuleRefResult } from "./ref-resolver-types";
import { DEFAULT_CONTEXT_CAPSULE_DIRECTORY, parseContextCapsuleDocument } from "./store";

function error(reason: ResolvedCapsuleRefError["reason"], detail: string): ResolvedCapsuleRefError {
  return { ok: false, reason, detail };
}

function resolveAgainstWorkdir(path: string, workdir: string): string {
  return isAbsolute(path) ? resolve(path) : resolve(workdir, path);
}

function isInsideDirectory(path: string, directory: string): boolean {
  const relativePath = relative(directory, path);
  return relativePath !== "" && !relativePath.startsWith("..") && !isAbsolute(relativePath);
}

function validateAllowedPath(path: string, storeDirectory: string): ResolvedCapsuleRefError | null {
  if (isInsideDirectory(path, storeDirectory)) return null;
  return error("path_outside_allowlist", `Capsule path must be inside capsule store: ${path}`);
}

async function validateCanonicalAllowedPath(
  capsulePath: string,
  storeDirectory: string,
): Promise<ResolvedCapsuleRefError | null> {
  let canonicalStoreDirectory: string;
  let canonicalCapsulePath: string;

  try {
    canonicalStoreDirectory = await realpath(storeDirectory);
  } catch (realpathError) {
    if (isMissingFile(realpathError))
      return error("capsule_file_missing", `Capsule file does not exist: ${capsulePath}`);
    return error("capsule_file_unreadable", `Capsule file is not readable: ${capsulePath}`);
  }

  try {
    canonicalCapsulePath = await realpath(capsulePath);
  } catch (realpathError) {
    if (isMissingFile(realpathError))
      return error("capsule_file_missing", `Capsule file does not exist: ${capsulePath}`);
    return error("capsule_file_unreadable", `Capsule file is not readable: ${capsulePath}`);
  }

  return validateAllowedPath(canonicalCapsulePath, canonicalStoreDirectory);
}

function hasCapsuleFrontmatter(content: string): boolean {
  return content.startsWith("---\n") && content.indexOf("\n---", "---\n".length) !== -1;
}

function validateCapsuleContent(content: string, input: CapsuleRefInput): ResolvedCapsuleRefError | null {
  if (!hasCapsuleFrontmatter(content))
    return error("non_capsule_file", "Capsule file must start with YAML frontmatter.");

  const actualSha = hashText(content);
  if (actualSha !== input.sha)
    return error("sha_mismatch", `Capsule sha mismatch: expected ${input.sha}, got ${actualSha}`);

  const { frontmatter } = parseContextCapsuleDocument(content);
  const actualToken = createCapsuleToken(frontmatter);
  if (actualToken !== input.token) {
    return error("token_mismatch", `Capsule token mismatch: expected ${input.token}, got ${actualToken}`);
  }

  return null;
}

function isMissingFile(errorValue: unknown): boolean {
  return Boolean(errorValue && typeof errorValue === "object" && "code" in errorValue && errorValue.code === "ENOENT");
}

function resolveLegacyCapsuleContent(input: CapsuleRefInput, capsulePath: string): ResolvedCapsuleRefResult {
  if (hashText(input.content) !== input.sha) {
    return error("ref_and_content_conflict", "Input supplied both a ref and non-matching inline content.");
  }

  const contentError = validateCapsuleContent(input.content, input);
  if (contentError) return contentError;

  return {
    ok: true,
    capsule: { path: capsulePath, sha: input.sha, token: input.token, content: input.content },
    source: "legacy",
    bodyBytes: Buffer.byteLength(input.content),
  };
}

export interface ResolveCapsuleRefOptions {
  readonly workdir: string;
  readonly capsuleStoreDir?: string;
}

export async function resolveCapsuleRef(
  input: CapsuleRefInput,
  options: ResolveCapsuleRefOptions,
): Promise<ResolvedCapsuleRefResult> {
  const workdir = resolve(options.workdir);
  const storeDirectory = resolveAgainstWorkdir(options.capsuleStoreDir ?? DEFAULT_CONTEXT_CAPSULE_DIRECTORY, workdir);
  const capsulePath = resolveAgainstWorkdir(input.path, workdir);
  const pathError = validateAllowedPath(capsulePath, storeDirectory);
  if (pathError) return pathError;

  if (input.content.length > 0) {
    return resolveLegacyCapsuleContent(input, capsulePath);
  }

  const canonicalPathError = await validateCanonicalAllowedPath(capsulePath, storeDirectory);
  if (canonicalPathError) return canonicalPathError;

  let content: string;
  try {
    content = await readFile(capsulePath, "utf-8");
  } catch (readError) {
    if (isMissingFile(readError)) return error("capsule_file_missing", `Capsule file does not exist: ${capsulePath}`);
    return error("capsule_file_unreadable", `Capsule file is not readable: ${capsulePath}`);
  }

  const contentError = validateCapsuleContent(content, input);
  if (contentError) return contentError;

  return {
    ok: true,
    capsule: { path: capsulePath, sha: input.sha, token: input.token, content },
    source: "ref",
    bodyBytes: Buffer.byteLength(content),
  };
}
