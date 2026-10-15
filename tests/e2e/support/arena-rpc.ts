import { expect } from "@playwright/test";
import type { TestFixture } from "./fixtures";

/** Execute setup/accepted arena RPCs; rejected-call assertions stay in each scenario. */
export async function arenaRpc(fixture: TestFixture, name: string, input: Record<string, unknown>) {
  const result = await fixture.admin.rpc(name, input);
  expect(result.error, name).toBeNull();
  return result.data;
}
