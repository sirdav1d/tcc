import type { AiUsageErrorPayload } from "@/types/ai-usage";

export type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
};

export type StreamState = {
  status: "idle" | "streaming" | "error" | "interrupted";
  message?: string;
  aiUsage?: AiUsageErrorPayload;
};

export type CrmSaveResult = { ok: true; attempt: import("./simulation").AttemptView }
  | { ok: false; code?: string; error?: string; attempt?: import("./simulation").AttemptView | null };

export type ArchivedCrmDraft = { sessionId: string; fields: Partial<import("./domain").CrmState> };

export type WorkspaceAuthority = {
  journey: import("./domain").UserJourney;
  attempt: import("./simulation").AttemptView | null;
};
export type WorkspaceAuthorityHandle = {
  read: () => WorkspaceAuthority & { draft: ArchivedCrmDraft; message: string };
  hydrate: (journey: import("./domain").UserJourney, attempt: import("./simulation").AttemptView) => void;
  prepareDeparture: () => Promise<void>;
  isBusy: () => boolean;
};

export type SimulatorModuleDefinition = {
  levelId: import("./domain").GameLevelId;
  title: string;
  description: string;
  illustration: string;
};
