// @vitest-environment node
import { afterEach, expect, it } from "vitest";
import { createGroq } from "@ai-sdk/groq";
import { generateText, Output, streamText } from "ai";
import { startProviderServer } from "../e2e/support/provider-server";
import { levelZeroExampleSchema } from "../../src/lib/validation/level-zero-examples";
import { tenantConfigExtractionSchema } from "@/lib/validation/onboarding";
let provider: Awaited<ReturnType<typeof startProviderServer>>;
afterEach(async () => { if (provider) await provider.close(); });
it("requires an explicit configuration mode before generating a company draft", async () => {
 provider = await startProviderServer();
 const model = createGroq({ baseURL: `${provider.url}/v1`, apiKey: "synthetic" })("synthetic");
 const options = { model, output: Output.object({ schema: tenantConfigExtractionSchema }), prompt: "fixture", maxRetries: 0 };
 await expect(generateText(options)).rejects.toThrow();
 await fetch(`${provider.url}/control`, { method: "POST", body: JSON.stringify({ configuration: true }) });
 const result = await generateText(options);
 expect(tenantConfigExtractionSchema.safeParse(result.output).success).toBe(true);
 expect(result.usage.totalTokens).toBe(110);
 await fetch(`${provider.url}/control`, { method: "POST", body: JSON.stringify({}) });
 await expect(generateText(options)).rejects.toThrow();
});
it("serves synthetic structured output through the real SDK HTTP protocol", async () => {
 provider = await startProviderServer();
 const model = createGroq({ baseURL: `${provider.url}/v1`, apiKey: "synthetic" })("synthetic");
 const result = await generateText({ model, output: Output.object({ schema: levelZeroExampleSchema }), prompt: "fixture", maxRetries: 0 });
 expect(levelZeroExampleSchema.safeParse(result.output).success).toBe(true);
 expect(result.usage.totalTokens).toBe(110);
 const stream = streamText({ model, output: Output.object({ schema: levelZeroExampleSchema }), prompt: "fixture", maxRetries: 0 });
 expect(levelZeroExampleSchema.safeParse(await stream.output).success).toBe(true);
});
it("supports controlled provider failure and request cancellation", async () => {
 provider = await startProviderServer();
 const model = createGroq({ baseURL: `${provider.url}/v1`, apiKey: "synthetic" })("synthetic");
 await fetch(`${provider.url}/control`, { method: "POST", body: JSON.stringify({ status: 500 }) });
 await expect(generateText({ model, prompt: "fixture", maxRetries: 0 })).rejects.toThrow();
 await fetch(`${provider.url}/control`, { method: "POST", body: JSON.stringify({ delayMs: 300 }) });
 await expect(generateText({ model, output: Output.object({ schema: levelZeroExampleSchema }), prompt: "fixture", maxRetries: 0, abortSignal: AbortSignal.timeout(20) })).rejects.toThrow();
});
