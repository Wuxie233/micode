import { describe, expect, test } from "bun:test";
import { promises as fs } from "node:fs";
import { resolve } from "node:path";

const ATLAS = resolve(__dirname, "..", "..", "atlas");

async function read(rel: string): Promise<string> {
  return fs.readFile(resolve(ATLAS, rel), "utf8");
}

describe("Atlas nodes for bounded upstream continuation retry", () => {
  test("10-impl/workflow-retry.md documents internal retry and same-model fallback boundaries", async () => {
    const text = await read("10-impl/workflow-retry.md");
    expect(text).toMatch(/title:\s*工作流 Continuation Retry|title:\s*Workflow Continuation Retry/);
    expect(text).toMatch(/upstream-predicate|policy|attempt-registry/);
    expect(text).toMatch(/internal-retry-capability/);
    expect(text).toMatch(/session-model-resolver/);
    expect(text).toMatch(/body\.model/);
    expect(text).toMatch(/session\.messages|message history|消息历史/);
    expect(text).toMatch(/same-model|同模型/);
    expect(text).toMatch(/cross-model|跨模型/);
    expect(text).toMatch(/fail closed|失败关闭/);
    expect(text).toMatch(/built-in Task.*executor-direct|executor-direct.*built-in Task/);
    expect(text).toMatch(/session-recovery/);
    expect(text).toMatch(/session\.error|message\.updated|hook event/);
    expect(text).toMatch(/20/);
    expect(text).toMatch(/30/);
    expect(text).toMatch(/45/);
  });

  test("20-behavior/bounded-upstream-continuation-retry.md captures behavior commitments", async () => {
    const text = await read("20-behavior/bounded-upstream-continuation-retry.md");
    expect(text).toMatch(/upstream_error/);
    expect(text).toMatch(/internal retry|内部重试/);
    expect(text).toMatch(/continuation|continue|继续/);
    expect(text).toMatch(/same-model|同模型/);
    expect(text).toMatch(/cross-model|跨模型/);
    expect(text).toMatch(/body\.model/);
    expect(text).toMatch(/fail closed|失败关闭/);
    expect(text).toMatch(/session\.error/);
    expect(text).toMatch(/message\.updated/);
    expect(text).toMatch(/hook event|hook 事件/);
    expect(text).toMatch(/Octto/);
    expect(text).toMatch(/lifecycle/);
    expect(text).toMatch(/resume_subagent/);
    expect(text).toMatch(/20/);
    expect(text).toMatch(/30/);
  });

  test("hooks-pipeline.md updated to document session-recovery upstream branch", async () => {
    const text = await read("10-impl/hooks-pipeline.md");
    expect(text.toLowerCase()).toMatch(/upstream|continuation/);
    expect(text).toMatch(/session\.error/);
    expect(text).toMatch(/message\.updated/);
    expect(text).toMatch(/body\.model/);
    expect(text).toMatch(/fail closed|失败关闭/);
  });

  test("octto-session-system.md documents auto-resume fail-closed retry", async () => {
    const text = await read("10-impl/octto-session-system.md");
    expect(text.toLowerCase()).toMatch(/upstream|continuation/);
    expect(text).toMatch(/body\.model/);
    expect(text).toMatch(/same-model|同模型/);
    expect(text).toMatch(/fail closed|失败关闭/);
  });
});
