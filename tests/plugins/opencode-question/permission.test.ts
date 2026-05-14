import { describe, expect, it } from "bun:test";

import { builtinToolsPermissionFor, questionPermissionFor } from "../../../src/tools/opencode-question/permission";

describe("builtinToolsPermissionFor", () => {
  it("fills all four built-ins as allow when permission is undefined", () => {
    expect(builtinToolsPermissionFor(undefined)).toEqual({
      question: "allow",
      task: "allow",
      todowrite: "allow",
      todoread: "allow",
    });
  });

  it("fills missing built-ins when permission is set but lacks them", () => {
    const input = { edit: "allow" as const, bash: "allow" as const };
    expect(builtinToolsPermissionFor(input)).toEqual({
      edit: "allow",
      bash: "allow",
      question: "allow",
      task: "allow",
      todowrite: "allow",
      todoread: "allow",
    });
  });

  it("preserves a user-supplied question:deny override (user wins)", () => {
    const input = { question: "deny" as const };
    const out = builtinToolsPermissionFor(input);
    expect(out.question).toBe("deny");
    // The other three are still filled.
    expect(out.task).toBe("allow");
    expect(out.todowrite).toBe("allow");
    expect(out.todoread).toBe("allow");
  });

  it("preserves a user-supplied task pattern-map override", () => {
    const userOverride = { "internal-*": "deny", "*": "allow" } as const;
    const input = { task: userOverride };
    const out = builtinToolsPermissionFor(input);
    expect(out.task).toEqual(userOverride);
  });

  it("preserves todowrite:deny when set deliberately", () => {
    const input = { todowrite: "deny" as const };
    const out = builtinToolsPermissionFor(input);
    expect(out.todowrite).toBe("deny");
  });

  it("preserves todoread:ask when set deliberately", () => {
    const input = { todoread: "ask" as const };
    const out = builtinToolsPermissionFor(input);
    expect(out.todoread).toBe("ask");
  });

  it("always returns a new object and does not mutate the input object", () => {
    const input = { edit: "allow" as const };
    const out = builtinToolsPermissionFor(input);
    expect(out).not.toBe(input);
    expect((input as Record<string, unknown>).task).toBeUndefined();
    expect((input as Record<string, unknown>).todowrite).toBeUndefined();
    expect((input as Record<string, unknown>).todoread).toBeUndefined();
    expect((input as Record<string, unknown>).question).toBeUndefined();
  });

  it("returns a new object even when all built-ins are already present", () => {
    const input = {
      question: "allow" as const,
      task: "ask" as const,
      todowrite: "deny" as const,
      todoread: { "safe-*": "allow" as const, "*": "deny" as const },
    };
    const out = builtinToolsPermissionFor(input);
    expect(out).not.toBe(input);
    expect(out).toEqual(input);
  });

  it("does not interfere with unrelated permission keys", () => {
    const input = {
      edit: "allow" as const,
      bash: "allow" as const,
      webfetch: "allow" as const,
      external_directory: "allow" as const,
      read: "allow" as const,
    };
    const out = builtinToolsPermissionFor(input);
    expect(out.edit).toBe("allow");
    expect(out.bash).toBe("allow");
    expect(out.webfetch).toBe("allow");
    expect(out.external_directory).toBe("allow");
    expect(out.read).toBe("allow");
  });
});

describe("questionPermissionFor (legacy wrapper)", () => {
  it("still fills question:allow when input is undefined", () => {
    const out = questionPermissionFor(undefined);
    expect(out.question).toBe("allow");
  });

  it("still preserves a user-supplied question override", () => {
    expect(questionPermissionFor({ question: "deny" }).question).toBe("deny");
  });

  it("now also fills task/todowrite/todoread (broadened semantics)", () => {
    // Documenting the intentional behavior change: callers of the old
    // questionPermissionFor name now also get the three new keys. This is
    // safe because the wrapper delegates to builtinToolsPermissionFor and
    // the project's only caller (src/index.ts) wants all four anyway.
    const out = questionPermissionFor(undefined);
    expect(out.task).toBe("allow");
    expect(out.todowrite).toBe("allow");
    expect(out.todoread).toBe("allow");
  });
});
