export const SIMULATOR_PATH = "/simulador";

export const SIMULATION_HISTORY_CHARACTER_BUDGET = 16_000;

// Time to read the lead's last message before the diagnosis takes the place of the message field.
export const DIAGNOSIS_DRAWER_DELAY_MS = 1_800;

export const SIMULATION_STREAM_FAILURE_MESSAGE = "Não recebemos a resposta do lead. Atualize a conversa para continuar.";

export const SIMULATION_OPENING_FAILURE_MESSAGE = "A mensagem do lead não chegou. Atualize a conversa para tentar de novo.";

export const SIMULATION_CRM_FAILURE_MESSAGE = "Não conseguimos salvar o CRM, então nada foi enviado. Confira os campos do CRM e tente de novo.";

export const SIMULATION_UNSENT_REPORT_MESSAGE = "Este relatório não foi enviado, porque a conversa mudou em outra aba. Confira a conversa antes de continuar.";
