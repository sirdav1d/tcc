import { expect, type Page } from "@playwright/test";

type LocalAdminCredentials = {
  email: string;
  password: string;
};

export type SimulationUiOutcome = {
  evaluation: {
    gameOver: boolean;
    levelCompleted: boolean;
    modelUsed?: string;
    leadReplyText: string;
    telemetryVerbs: string[];
    evidenceIds: string[];
  };
  journey: {
    bossFightsUnlocked: Record<number, boolean>;
    consecutiveSimulationWins: number;
    completedLevels: number[];
    currentLevel: number;
    phase: string;
    recoveryWinsNeeded: number;
  };
};

export async function signInAsLocalAdmin(page: Page, credentials: LocalAdminCredentials) {
  await page.goto("/auth?next=/dashboard");
  const form = page.locator("form").first();
  await form.getByLabel("Email").fill(credentials.email);
  await form.getByLabel("Senha").fill(credentials.password);
  await form.getByRole("button", { name: /Entrar/ }).click();
  await page.waitForURL((url) => url.pathname === "/dashboard" || url.pathname === "/sdr");
}

export async function scheduleCloserFromUi(page: Page, scheduledAt: string) {
  await page.goto("/sdr");
  await startSimulationFromUi(page);
  await page.getByLabel("Agenda com closer").fill(scheduledAt);
  await page.getByLabel("Agenda com closer").blur();
}

export async function startSimulationFromUi(page: Page) {
  await page.getByRole("button", { name: "Iniciar simulação", exact: true }).click();
  await expect(page.getByLabel("Mensagem ao lead")).toBeEnabled();
}

export async function sendSimulationMessageFromUi(
  page: Page,
  message: string
): Promise<SimulationUiOutcome> {
  const responsePromise = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return url.pathname === "/api/simulations/message" && response.request().method() === "POST";
  });

  await page.getByLabel("Mensagem ao lead").fill(message);
  await page.getByRole("button", { name: "Enviar mensagem" }).click();
  const response = await responsePromise;
  const body = await response.text();

  if (!response.ok()) {
    throw new Error(`Simulation request failed with ${response.status()}: ${body}`);
  }

  expect(response.headers()["content-type"]).toContain("text/event-stream");
  await expect(page.getByText(message, { exact: true }).last()).toBeVisible();
  await expect(page.getByLabel("Mensagem ao lead")).toHaveValue("");
  return parseSseEvent(body, "final") as SimulationUiOutcome;
}

function parseSseEvent(body: string, eventName: string) {
  const block = body
    .split(/\n\n/)
    .find((item) => item.split("\n").some((line) => line.trim() === `event: ${eventName}`));

  if (!block) {
    throw new Error(`Evento SSE ${eventName} não encontrado em: ${body}`);
  }

  const data = block
    .split("\n")
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.replace(/^data:\s?/, ""))
    .join("\n");

  return JSON.parse(data);
}
