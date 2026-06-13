import { describe, expect, it } from "bun:test";
import {
  buildNotificationMessage,
  inferProjectName,
  isQuestionAskedEvent,
  shouldNotifyOnce,
} from "/root/.config/opencode/askquestion_bridge/notify-helpers.js";

describe("notify-only bridge helpers", () => {
  describe("inferProjectName", () => {
    it("uses last non-empty path segment", () => {
      expect(inferProjectName({ directory: "/root/CODE/micode" })).toBe("micode");
      expect(inferProjectName({ directory: "/root/CODE/micode/" })).toBe("micode");
    });
    it("falls back to OpenCode for empty / missing directory", () => {
      expect(inferProjectName({ directory: "" })).toBe("OpenCode");
      expect(inferProjectName({ directory: undefined })).toBe("OpenCode");
      expect(inferProjectName({ directory: "/" })).toBe("OpenCode");
    });
  });

  describe("isQuestionAskedEvent", () => {
    it("accepts a well-formed question.asked event", () => {
      const event = {
        type: "question.asked",
        properties: { id: "req-1", sessionID: "sess-1", questions: [] },
      };
      expect(isQuestionAskedEvent(event)).toBe(true);
    });
    it("rejects wrong type", () => {
      expect(
        isQuestionAskedEvent({
          type: "question.replied",
          properties: { id: "req-1", sessionID: "sess-1", questions: [] },
        }),
      ).toBe(false);
    });
    it("rejects missing or wrong-shaped properties", () => {
      expect(isQuestionAskedEvent({ type: "question.asked" })).toBe(false);
      expect(
        isQuestionAskedEvent({
          type: "question.asked",
          properties: { id: 1, sessionID: "s", questions: [] },
        }),
      ).toBe(false);
      expect(
        isQuestionAskedEvent({
          type: "question.asked",
          properties: { id: "r", sessionID: "s", questions: "nope" },
        }),
      ).toBe(false);
    });
    it("rejects non-object input", () => {
      expect(isQuestionAskedEvent(null)).toBe(false);
      expect(isQuestionAskedEvent(undefined)).toBe(false);
      expect(isQuestionAskedEvent("question.asked")).toBe(false);
    });
  });

  describe("buildNotificationMessage", () => {
    it("produces a generic Chinese notification with project and count", () => {
      const message = buildNotificationMessage({
        projectName: "micode",
        request: { id: "r", sessionID: "s", questions: [{ header: "h1" }, { header: "h2" }] },
      });
      expect(message).toBe("[micode] OpenCode 有一个 question 等待回答（2 题），请回到 OpenCode 处理。");
    });
    it("does NOT leak question text, header, or option labels", () => {
      const sensitive = "SECRET_API_KEY=sk-redacted-XYZ";
      const message = buildNotificationMessage({
        projectName: "micode",
        request: {
          id: "r",
          sessionID: "s",
          questions: [
            {
              header: sensitive,
              question: sensitive,
              options: [{ label: sensitive, description: sensitive }],
            },
          ],
        },
      });
      expect(message).not.toContain(sensitive);
      expect(message).not.toContain("SECRET");
      expect(message).not.toContain("sk-redacted");
    });
    it("handles a zero-question payload defensively", () => {
      const message = buildNotificationMessage({
        projectName: "OpenCode",
        request: { id: "r", sessionID: "s", questions: [] },
      });
      expect(message).toBe("[OpenCode] OpenCode 有一个 question 等待回答（0 题），请回到 OpenCode 处理。");
    });
  });

  describe("shouldNotifyOnce", () => {
    it("allows the first occurrence of a requestID", () => {
      const result = shouldNotifyOnce({ seen: new Set(), requestID: "req-1" });
      expect(result.notify).toBe(true);
      expect(result.seen.has("req-1")).toBe(true);
    });
    it("suppresses subsequent duplicates", () => {
      const first = shouldNotifyOnce({ seen: new Set(), requestID: "req-1" });
      const second = shouldNotifyOnce({ seen: first.seen, requestID: "req-1" });
      expect(second.notify).toBe(false);
      expect(second.seen).toBe(first.seen);
    });
    it("does not mutate the input Set", () => {
      const seen = new Set(["req-0"]);
      const result = shouldNotifyOnce({ seen, requestID: "req-1" });
      expect(seen.has("req-1")).toBe(false);
      expect(result.seen).not.toBe(seen);
      expect(result.seen.has("req-0")).toBe(true);
      expect(result.seen.has("req-1")).toBe(true);
    });
  });
});
