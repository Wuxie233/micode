// tests/tools/spawn-agent-args.test.ts
import { describe, expect, it } from "bun:test";

import { INVALID_ARGS_MESSAGE, NO_AGENTS_MESSAGE, normalizeSpawnAgentArgs } from "../../src/tools/spawn-agent-args";

const sampleTask = {
  agent: "implementer-frontend-ui",
  prompt: "Build the login form.",
  description: "Login form scaffolding",
};

const secondTask = {
  agent: "implementer-backend",
  prompt: "Wire the auth endpoint.",
  description: "Auth endpoint wiring",
};

describe("normalizeSpawnAgentArgs", () => {
  describe("accepted shapes", () => {
    it("normalizes canonical wrapped array", () => {
      const outcome = normalizeSpawnAgentArgs({ agents: [sampleTask] });

      expect(outcome.ok).toBe(true);
      if (outcome.ok) {
        expect(outcome.tasks).toEqual([sampleTask]);
      }
    });

    it("normalizes top-level single task object", () => {
      const outcome = normalizeSpawnAgentArgs({ ...sampleTask });

      expect(outcome.ok).toBe(true);
      if (outcome.ok) {
        expect(outcome.tasks).toEqual([sampleTask]);
      }
    });

    it("normalizes wrapped single task object", () => {
      const outcome = normalizeSpawnAgentArgs({ agents: { ...sampleTask } });

      expect(outcome.ok).toBe(true);
      if (outcome.ok) {
        expect(outcome.tasks).toEqual([sampleTask]);
      }
    });

    it("preserves order across multiple canonical tasks", () => {
      const outcome = normalizeSpawnAgentArgs({ agents: [sampleTask, secondTask] });

      expect(outcome.ok).toBe(true);
      if (outcome.ok) {
        expect(outcome.tasks).toEqual([sampleTask, secondTask]);
      }
    });

    it("normalizes wrapped indexed record { agents: { '0': task, '1': task } }", () => {
      const outcome = normalizeSpawnAgentArgs({
        agents: { "0": sampleTask, "1": secondTask },
      });

      expect(outcome.ok).toBe(true);
      if (outcome.ok) {
        expect(outcome.tasks).toEqual([sampleTask, secondTask]);
      }
    });

    it("normalizes wrapped indexed record in numeric (not insertion) order", () => {
      const outcome = normalizeSpawnAgentArgs({
        agents: { "1": secondTask, "0": sampleTask },
      });

      expect(outcome.ok).toBe(true);
      if (outcome.ok) {
        expect(outcome.tasks).toEqual([sampleTask, secondTask]);
      }
    });

    it("normalizes top-level indexed record { '0': task, '1': task } when no agents key", () => {
      const outcome = normalizeSpawnAgentArgs({
        "0": sampleTask,
        "1": secondTask,
      });

      expect(outcome.ok).toBe(true);
      if (outcome.ok) {
        expect(outcome.tasks).toEqual([sampleTask, secondTask]);
      }
    });

    it("preserves optional contextCapsule on tasks", () => {
      const taskWithCapsule = {
        ...sampleTask,
        contextCapsule: {
          path: "thoughts/shared/context-capsules/capsule.md",
          sha: "abc123",
          token: "capsule-token",
          content: "# Working context\n\nDetails for the subagent.",
        },
      };

      const outcome = normalizeSpawnAgentArgs({ agents: [taskWithCapsule] });

      expect(outcome.ok).toBe(true);
      if (outcome.ok) {
        expect(outcome.tasks).toEqual([taskWithCapsule]);
      }
    });

    it("accepts legacy content-bearing contextCapsule payloads", () => {
      const taskWithLegacyCapsule = {
        ...sampleTask,
        contextCapsule: {
          path: "thoughts/shared/context-capsules/capsule.md",
          sha: "abc123",
          token: "capsule-token",
          content: "# Working context\n\nLegacy inline content.",
        },
      };

      const outcome = normalizeSpawnAgentArgs({ agents: [taskWithLegacyCapsule] });

      expect(outcome.ok).toBe(true);
      if (outcome.ok) {
        expect(outcome.tasks).toEqual([taskWithLegacyCapsule]);
      }
    });

    it("accepts ref-only contextCapsule payloads with empty content", () => {
      const taskWithRefOnlyCapsule = {
        ...sampleTask,
        contextCapsule: {
          path: "thoughts/shared/context-capsules/capsule.md",
          sha: "abc123",
          token: "capsule-token",
          content: "",
        },
      };

      const outcome = normalizeSpawnAgentArgs({ agents: [taskWithRefOnlyCapsule] });

      expect(outcome.ok).toBe(true);
      if (outcome.ok) {
        expect(outcome.tasks).toEqual([taskWithRefOnlyCapsule]);
      }
    });

    it("keeps contextCapsule optional", () => {
      const outcome = normalizeSpawnAgentArgs({ agents: [sampleTask] });

      expect(outcome.ok).toBe(true);
      if (outcome.ok) {
        expect(outcome.tasks).toEqual([sampleTask]);
      }
    });

    it("allows empty contextCapsule identity fields at schema layer", () => {
      const taskWithEmptyIdentityCapsule = {
        ...sampleTask,
        contextCapsule: {
          path: "",
          sha: "",
          token: "",
          content: "",
        },
      };

      const outcome = normalizeSpawnAgentArgs({ agents: [taskWithEmptyIdentityCapsule] });

      expect(outcome.ok).toBe(true);
      if (outcome.ok) {
        expect(outcome.tasks).toEqual([taskWithEmptyIdentityCapsule]);
      }
    });
  });

  describe("stringified accepted shapes", () => {
    const stringifiedWrappedArray = JSON.stringify([sampleTask]);
    const stringifiedWrappedSingle = JSON.stringify(sampleTask);
    const stringifiedWrappedTasks = JSON.stringify([sampleTask, secondTask]);
    const stringifiedWrappedRecord = JSON.stringify({ "0": sampleTask, "1": secondTask });
    const stringifiedWrappedObject = JSON.stringify({ agents: [sampleTask] });

    it("normalizes stringified wrapped array { agents: '[task]' }", () => {
      const outcome = normalizeSpawnAgentArgs({ agents: stringifiedWrappedArray });

      expect(outcome.ok).toBe(true);
      if (outcome.ok) {
        expect(outcome.tasks).toEqual([sampleTask]);
      }
    });

    it("normalizes stringified wrapped single task { agents: '{...task}' }", () => {
      const outcome = normalizeSpawnAgentArgs({ agents: stringifiedWrappedSingle });

      expect(outcome.ok).toBe(true);
      if (outcome.ok) {
        expect(outcome.tasks).toEqual([sampleTask]);
      }
    });

    it("preserves order across stringified multi-task array", () => {
      const outcome = normalizeSpawnAgentArgs({ agents: stringifiedWrappedTasks });

      expect(outcome.ok).toBe(true);
      if (outcome.ok) {
        expect(outcome.tasks).toEqual([sampleTask, secondTask]);
      }
    });

    it("normalizes stringified wrapped indexed record", () => {
      const outcome = normalizeSpawnAgentArgs({ agents: stringifiedWrappedRecord });

      expect(outcome.ok).toBe(true);
      if (outcome.ok) {
        expect(outcome.tasks).toEqual([sampleTask, secondTask]);
      }
    });

    it("normalizes top-level stringified array", () => {
      const outcome = normalizeSpawnAgentArgs(stringifiedWrappedArray);

      expect(outcome.ok).toBe(true);
      if (outcome.ok) {
        expect(outcome.tasks).toEqual([sampleTask]);
      }
    });

    it("normalizes top-level stringified wrapped object", () => {
      const outcome = normalizeSpawnAgentArgs(stringifiedWrappedObject);

      expect(outcome.ok).toBe(true);
      if (outcome.ok) {
        expect(outcome.tasks).toEqual([sampleTask]);
      }
    });
  });

  describe("empty inputs", () => {
    it("returns NO_AGENTS_MESSAGE for empty wrapped array", () => {
      const outcome = normalizeSpawnAgentArgs({ agents: [] });

      expect(outcome).toEqual({ ok: false, message: NO_AGENTS_MESSAGE });
    });

    it("rejects stringified empty array { agents: '[]' }", () => {
      const outcome = normalizeSpawnAgentArgs({ agents: "[]" });

      expect(outcome).toEqual({ ok: false, message: NO_AGENTS_MESSAGE });
    });
  });

  describe("invalid task shapes", () => {
    it("rejects canonical task missing description", () => {
      const outcome = normalizeSpawnAgentArgs({
        agents: [{ agent: "implementer-frontend-ui", prompt: "Hello." }],
      });

      expect(outcome).toEqual({ ok: false, message: INVALID_ARGS_MESSAGE });
    });

    it("rejects top-level task missing prompt", () => {
      const outcome = normalizeSpawnAgentArgs({
        agent: "implementer-frontend-ui",
        description: "No prompt.",
      });

      expect(outcome).toEqual({ ok: false, message: INVALID_ARGS_MESSAGE });
    });

    it("rejects task with non-string agent field", () => {
      const outcome = normalizeSpawnAgentArgs({
        agents: [{ agent: 1, prompt: "p", description: "d" }],
      });

      expect(outcome).toEqual({ ok: false, message: INVALID_ARGS_MESSAGE });
    });

    it("rejects task with non-string prompt field", () => {
      const outcome = normalizeSpawnAgentArgs({
        agents: [{ agent: "x", prompt: 7, description: "d" }],
      });

      expect(outcome).toEqual({ ok: false, message: INVALID_ARGS_MESSAGE });
    });

    it("rejects stringified task with wrong field type", () => {
      const outcome = normalizeSpawnAgentArgs({
        agents: JSON.stringify([{ agent: 1, prompt: "p", description: "d" }]),
      });

      expect(outcome).toEqual({ ok: false, message: INVALID_ARGS_MESSAGE });
    });

    it("rejects malformed contextCapsule", () => {
      const outcome = normalizeSpawnAgentArgs({
        agents: [
          {
            ...sampleTask,
            contextCapsule: {
              path: "thoughts/shared/context-capsules/capsule.md",
              sha: "abc123",
              token: "capsule-token",
              content: 42,
            },
          },
        ],
      });

      expect(outcome).toEqual({ ok: false, message: INVALID_ARGS_MESSAGE });
    });

    it("rejects non-object contextCapsule", () => {
      const outcome = normalizeSpawnAgentArgs({
        agents: [{ ...sampleTask, contextCapsule: "capsule-token" }],
      });

      expect(outcome).toEqual({ ok: false, message: INVALID_ARGS_MESSAGE });
    });
  });

  describe("invalid containers", () => {
    it("rejects { agents: string }", () => {
      const outcome = normalizeSpawnAgentArgs({ agents: "implementer" });

      expect(outcome).toEqual({ ok: false, message: INVALID_ARGS_MESSAGE });
    });

    it("rejects null", () => {
      const outcome = normalizeSpawnAgentArgs(null);

      expect(outcome).toEqual({ ok: false, message: INVALID_ARGS_MESSAGE });
    });

    it("rejects undefined", () => {
      const outcome = normalizeSpawnAgentArgs(undefined);

      expect(outcome).toEqual({ ok: false, message: INVALID_ARGS_MESSAGE });
    });

    it("rejects number primitive", () => {
      const outcome = normalizeSpawnAgentArgs(42);

      expect(outcome).toEqual({ ok: false, message: INVALID_ARGS_MESSAGE });
    });

    it("rejects string primitive", () => {
      const outcome = normalizeSpawnAgentArgs("implementer");

      expect(outcome).toEqual({ ok: false, message: INVALID_ARGS_MESSAGE });
    });

    it("rejects empty record", () => {
      const outcome = normalizeSpawnAgentArgs({});

      expect(outcome).toEqual({ ok: false, message: INVALID_ARGS_MESSAGE });
    });

    it("rejects malformed JSON { agents: '[' }", () => {
      const outcome = normalizeSpawnAgentArgs({ agents: "[" });

      expect(outcome).toEqual({ ok: false, message: INVALID_ARGS_MESSAGE });
    });

    it("rejects stringified non-array non-object { agents: '\"implementer\"' }", () => {
      const outcome = normalizeSpawnAgentArgs({ agents: JSON.stringify("implementer") });

      expect(outcome).toEqual({ ok: false, message: INVALID_ARGS_MESSAGE });
    });
  });

  describe("ambiguous payloads", () => {
    it("agents key wins over top-level fields when agents is invalid", () => {
      const outcome = normalizeSpawnAgentArgs({
        ...sampleTask,
        agents: "bad",
      });

      expect(outcome).toEqual({ ok: false, message: INVALID_ARGS_MESSAGE });
    });

    it("agents key wins over top-level fields when agents is valid", () => {
      const outcome = normalizeSpawnAgentArgs({
        agent: "top",
        prompt: "top prompt",
        description: "top description",
        agents: [secondTask],
      });

      expect(outcome.ok).toBe(true);
      if (outcome.ok) {
        expect(outcome.tasks).toEqual([secondTask]);
      }
    });
  });

  describe("never throws", () => {
    const cases: ReadonlyArray<readonly [string, unknown]> = [
      ["null", null],
      ["undefined", undefined],
      ["number", 42],
      ["string", "implementer"],
      ["empty record", {}],
      ["empty wrapped array", { agents: [] }],
      ["bad agents container", { agents: "bad" }],
      ["wrong field type", { agents: [{ agent: 1, prompt: "p", description: "d" }] }],
      ["stringified bad json", { agents: "[" }],
      ["stringified plain text", { agents: "implementer" }],
      ["top-level stringified bad json", "["],
    ];

    for (const [label, input] of cases) {
      it(`does not throw for ${label}`, () => {
        expect(() => normalizeSpawnAgentArgs(input)).not.toThrow();
      });
    }
  });
});
