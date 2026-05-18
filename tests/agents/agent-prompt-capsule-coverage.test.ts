import { describe, expect, it } from "bun:test";

import { brainstormerAgent } from "@/agents/brainstormer";
import { commanderAgent } from "@/agents/commander";
import { executorAgent } from "@/agents/executor";
import { implementerBackendAgent } from "@/agents/implementer-backend";
import { implementerFrontendCodeAgent } from "@/agents/implementer-frontend-code";
import { implementerFrontendUiAgent } from "@/agents/implementer-frontend-ui";
import { implementerGeneralAgent } from "@/agents/implementer-general";
import { octtoAgent } from "@/agents/octto";
import { plannerAgent } from "@/agents/planner";
import { reviewerAgent } from "@/agents/reviewer";

const METRICS_FIELDS = ["reused_files", "skipped_rereads", "targeted_rereads", "new_searches"];

const COORDINATOR_AGENTS = {
  brainstormer: brainstormerAgent,
  commander: commanderAgent,
  octto: octtoAgent,
  executor: executorAgent,
  planner: plannerAgent,
};

const LEAF_AGENTS = {
  "implementer-frontend-ui": implementerFrontendUiAgent,
  "implementer-frontend-code": implementerFrontendCodeAgent,
  "implementer-backend": implementerBackendAgent,
  "implementer-general": implementerGeneralAgent,
  reviewer: reviewerAgent,
};

describe("capsule contract coverage drift guard", () => {
  describe("metrics fields appear in every coordinator + leaf agent", () => {
    for (const [name, agent] of Object.entries({ ...COORDINATOR_AGENTS, ...LEAF_AGENTS })) {
      for (const field of METRICS_FIELDS) {
        it(`${name} prompt contains ${field}`, () => {
          expect(agent.prompt).toContain(field);
        });
      }
    }
  });

  describe("coordinator agents reference find_reusable_context_capsule or protocol", () => {
    for (const [name, agent] of Object.entries(COORDINATOR_AGENTS)) {
      it(`${name} references capsule tool or protocol`, () => {
        const hasTool = agent.prompt.includes("find_reusable_context_capsule");
        const hasProtocol = agent.prompt.includes("context-capsule-protocol");
        expect(hasTool || hasProtocol).toBe(true);
      });
    }
  });

  describe("leaf agents have targeted-read + Capsule consumption", () => {
    for (const [name, agent] of Object.entries(LEAF_AGENTS)) {
      it(`${name} has targeted-read rule`, () => {
        expect(agent.prompt).toMatch(/targeted[- ]read/i);
      });
      it(`${name} requires Capsule consumption subsection`, () => {
        expect(agent.prompt).toContain("Capsule consumption");
      });
    }
  });

  describe("partial-stale-first-version guard tokens", () => {
    for (const [name, agent] of Object.entries({ ...COORDINATOR_AGENTS, ...LEAF_AGENTS })) {
      it(`${name} forbids stale full-body OR references stale-hint`, () => {
        const hasNeverInject = /never\s+inject\s+stale/i.test(agent.prompt);
        const hasStaleHint = /stale[- ]hint/i.test(agent.prompt);
        // Coordinator must have at least one; leaf must reference stale-hint specifically.
        if (Object.keys(LEAF_AGENTS).includes(name)) {
          expect(hasStaleHint).toBe(true);
        } else {
          expect(hasNeverInject || hasStaleHint).toBe(true);
        }
      });
    }
  });
});
