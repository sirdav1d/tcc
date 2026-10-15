import { createServer, type ServerResponse } from "node:http";
import { pathToFileURL } from "node:url";
import { companyContextFixture } from "./company-context-fixture.mjs";
const example = {
 company: "Acme B2B", contactName: "Marina Alves", contactRole: "Gestora de SDRs", approverRole: "Diretora comercial",
 pain: "SDRs levam três meses para gerar reuniões", impact: "A equipe perde oportunidades durante o treinamento",
 purchaseTrigger: "Precisamos preparar a equipe antes das contratações no próximo trimestre", nextMeeting: "terça às 10h",
};
type Behavior = { delayMs: number; status: number; simulation?: boolean; configuration?: boolean };
export async function startProviderServer(port = 0) {
 let behavior: Behavior = { delayMs: 0, status: 200 };
 let invocations = 0;
 const server = createServer(async (request, response) => {
  if (request.url === "/stats") { response.setHeader("content-type", "application/json"); response.end(JSON.stringify({ invocations })); return; }
  if (request.url === "/health") { response.end("ok"); return; }
  if (request.method !== "POST") { response.writeHead(405).end(); return; }
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.from(chunk));
  try {
   const body = JSON.parse(Buffer.concat(chunks).toString());
   if (request.url === "/control") {
    behavior = { delayMs: Math.min(30_000, Math.max(0, Number(body.delayMs) || 0)), status: body.status === 500 ? 500 : 200, simulation: body.simulation === true, configuration: body.configuration === true };
    response.end("ok"); return;
   }
   if (request.url !== "/v1/chat/completions") { response.writeHead(404).end(); return; }
   invocations += 1;
   await new Promise(resolve => setTimeout(resolve, behavior.delayMs));
   // Configurator and simulator failure paths retain the existing smoke contract.
   const schema = body.response_format?.json_schema?.schema;
   if (behavior.configuration && behavior.status === 200 && schema?.properties?.draft) {
    respond(response, JSON.stringify(companyContextFixture), Boolean(body.stream)); return;
   }
   if (behavior.simulation && behavior.status === 200 && schema?.properties?.leadReplyText) {
    const userPrompt = body.messages.findLast((message: {role:string}) => message.role === "user")?.content;
    const choices = JSON.parse(String(userPrompt).split("# Narrativas autorizadas: selecione um valor literal de cada lista\n").at(-1)!);
    respond(response, JSON.stringify({leadReplyText:choices.leadReplyText[0],feedback:choices.feedback[0]}), Boolean(body.stream)); return;
   }
   if (behavior.status === 500 || !schema?.properties?.company) { response.writeHead(500).end(JSON.stringify({ error: { message: "synthetic failure" } })); return; }
   respond(response, JSON.stringify(example), Boolean(body.stream));
  } catch { response.writeHead(400).end(); }
 });
 await new Promise<void>(resolve => server.listen(port, "127.0.0.1", resolve));
 const address = server.address();
 if (!address || typeof address === "string") throw new Error("Provider bind failed");
 return { url: `http://127.0.0.1:${address.port}`, close: () => new Promise<void>((resolve, reject) => { server.close(error => error ? reject(error) : resolve()); server.closeAllConnections(); }) };
}
function respond(response: ServerResponse, content: string, stream: boolean) {
 const common = { id: "synthetic", created: 1, model: "synthetic" };
 const usage = { prompt_tokens: 30, completion_tokens: 80, total_tokens: 110 };
 if (!stream) { response.setHeader("content-type", "application/json"); response.end(JSON.stringify({ ...common, object: "chat.completion", choices: [{ index: 0, message: { role: "assistant", content }, finish_reason: "stop" }], usage })); return; }
 response.setHeader("content-type", "text/event-stream");
 for (const part of [{ delta: { role: "assistant", content }, finish_reason: null }, { delta: {}, finish_reason: "stop" }]) response.write(`data: ${JSON.stringify({ ...common, object: "chat.completion.chunk", choices: [{ index: 0, ...part }], x_groq: { usage } })}\n\n`);
 response.end("data: [DONE]\n\n");
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
 const provider = await startProviderServer(Number(process.env.E2E_PROVIDER_PORT ?? 3301));
 process.once("SIGTERM", () => { void provider.close(); });
}
