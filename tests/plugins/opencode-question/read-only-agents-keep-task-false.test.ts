import { describe, expect, it } from "bun:test";
import type { AgentConfig } from "@opencode-ai/sdk";

import { architectureQualityInspectorAgent } from "../../../src/agents/architecture-quality-inspector";
import { artifactSearcherAgent } from "../../../src/agents/artifact-searcher";
import { codebaseAnalyzerAgent } from "../../../src/agents/codebase-analyzer";
import { codebaseLocatorAgent } from "../../../src/agents/codebase-locator";
import { criticAgent } from "../../../src/agents/critic";
import { executorDirectAgent } from "../../../src/agents/executor-direct";
import { investigatorAgent } from "../../../src/agents/investigator";
import { ledgerCreatorAgent } from "../../../src/agents/ledger-creator";
import {
  antiPatternDetectorAgent,
  codeClustererAgent,
  constraintReviewerAgent,
  constraintWriterAgent,
  conventionExtractorAgent,
  dependencyMapperAgent,
  domainExtractorAgent,
  exampleExtractorAgent,
  mindmodelPatternDiscovererAgent,
  stackDetectorAgent,
} from "../../../src/agents/mindmodel";
import { patternFinderAgent } from "../../../src/agents/pattern-finder";
import { productManagerAgent } from "../../../src/agents/product-manager";
import { reviewerAgent } from "../../../src/agents/reviewer";
import { rubricReviewerAgent } from "../../../src/agents/rubric-reviewer";
import { softwareArchitectAgent } from "../../../src/agents/software-architect";
import { uxDesignerAgent } from "../../../src/agents/ux-designer";

// Agents that MUST carry `tools: { task: false }`. Adding to this list is
// allowed; REMOVING from it requires a project memory + AGENTS.md update
// because it changes a documented project rule (issue-53 / issue-57).
const READ_ONLY_AGENTS: Array<readonly [string, AgentConfig]> = [
  ["reviewer", reviewerAgent],
  ["critic", criticAgent],
  ["codebase-locator", codebaseLocatorAgent],
  ["codebase-analyzer", codebaseAnalyzerAgent],
  ["pattern-finder", patternFinderAgent],
  ["investigator", investigatorAgent],
  ["executor-direct", executorDirectAgent],
  ["ledger-creator", ledgerCreatorAgent],
  ["artifact-searcher", artifactSearcherAgent],
  ["product-manager", productManagerAgent],
  ["software-architect", softwareArchitectAgent],
  ["ux-designer", uxDesignerAgent],
  ["architecture-quality-inspector", architectureQualityInspectorAgent],
  ["rubric-reviewer", rubricReviewerAgent],
  ["mm-stack-detector", stackDetectorAgent],
  ["mm-pattern-discoverer", mindmodelPatternDiscovererAgent],
  ["mm-example-extractor", exampleExtractorAgent],
  ["mm-dependency-mapper", dependencyMapperAgent],
  ["mm-convention-extractor", conventionExtractorAgent],
  ["mm-domain-extractor", domainExtractorAgent],
  ["mm-code-clusterer", codeClustererAgent],
  ["mm-anti-pattern-detector", antiPatternDetectorAgent],
  ["mm-constraint-writer", constraintWriterAgent],
  ["mm-constraint-reviewer", constraintReviewerAgent],
];

describe("read-only agents keep `tools: { task: false }`", () => {
  for (const [name, agent] of READ_ONLY_AGENTS) {
    it(`${name} disables the built-in task tool`, () => {
      const tools = (agent as { tools?: Record<string, unknown> }).tools;
      expect(tools, `${name}.tools must be defined`).toBeDefined();
      expect(tools!.task, `${name}.tools.task must be false`).toBe(false);
    });
  }
});
