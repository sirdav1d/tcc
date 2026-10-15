import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { fileURLToPath } from "node:url";

type Control = { status?: number; delayMs?: number; configuration?: boolean };
type CompletionRequest = { stream?: boolean; response_format?: { json_schema?: { schema?: { properties?: Record<string, unknown> } } } };

export async function startProviderServer(port = 0) {
  const { logisticsExample } = await import(new URL("../../unit/support/level-zero-examples.ts", import.meta.url).href);
  let control: Control = {};
  const server = createServer((request, response) => {
    void handle(request, response).catch(() => sendJson(response, 400, { error: { message: "Invalid synthetic request." } }));
  });

  async function handle(request: IncomingMessage, response: ServerResponse) {
    if (request.url === "/health") return sendJson(response, 200, { ok: true });
    if (request.method !== "POST") return sendJson(response, 405, { error: { message: "POST required." } });
    const body = await readBody(request);
    if (request.url === "/control") {
      control = body as Control;
      return sendJson(response, 200, { ok: true });
    }
    if (request.url !== "/v1/chat/completions") return sendJson(response, 404, { error: { message: "Unknown synthetic endpoint." } });
    if (control.delayMs) await new Promise((resolve) => setTimeout(resolve, control.delayMs));
    if (response.destroyed) return;
    if (control.status) return sendJson(response, control.status, { error: { message: "Controlled synthetic provider failure." } });
    const input = body as CompletionRequest;
    const output = control.configuration && input.response_format?.json_schema?.schema?.properties?.draft
      ? configurationOutput() : logisticsExample;
    complete(response, input, output);
  }

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", resolve);
  });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Synthetic provider did not start.");
  return {
    url: `http://127.0.0.1:${address.port}`,
    close: () => new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
      server.closeAllConnections();
    }),
  };
}

async function readBody(request: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let bytes = 0;
  for await (const chunk of request) {
    bytes += chunk.length;
    if (bytes > 65_536) throw new Error("Synthetic request too large.");
    chunks.push(Buffer.from(chunk));
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function configurationOutput() {
  return {
    draft: {
      market: "Software para logística",
      idealCustomerProfile: "Transportadoras com equipe comercial em expansão",
      productPainPoints: ["Planejamento de rotas em planilhas separadas"],
      commonObjections: ["Migração do processo atual"],
      averageTicket: 1000,
      decisionCriteria: ["Redução de retrabalho"],
    },
    deferredFields: [],
    reply: "O resumo está pronto para sua revisão.",
  };
}

function complete(response: ServerResponse, input: CompletionRequest, output: unknown) {
  const content = JSON.stringify(output);
  const common = { id: "synthetic-completion", created: 1, model: "synthetic" };
  const usage = { prompt_tokens: 70, completion_tokens: 40, total_tokens: 110 };
  if (!input.stream) return sendJson(response, 200, {
    ...common, object: "chat.completion",
    choices: [{ index: 0, message: { role: "assistant", content }, finish_reason: "stop" }], usage,
  });
  response.writeHead(200, { "content-type": "text/event-stream" });
  response.write(`data: ${JSON.stringify({ ...common, object: "chat.completion.chunk", choices: [{ index: 0, delta: { role: "assistant", content }, finish_reason: null }] })}\n\n`);
  response.write(`data: ${JSON.stringify({ ...common, object: "chat.completion.chunk", choices: [{ index: 0, delta: {}, finish_reason: "stop" }], usage })}\n\n`);
  response.end("data: [DONE]\n\n");
}

function sendJson(response: ServerResponse, status: number, body: unknown) {
  if (response.destroyed) return;
  response.writeHead(status, { "content-type": "application/json" });
  response.end(JSON.stringify(body));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const provider = await startProviderServer(Number(process.env.E2E_PROVIDER_PORT ?? 3301));
  process.stdout.write(`Synthetic provider listening on ${provider.url}\n`);
}
