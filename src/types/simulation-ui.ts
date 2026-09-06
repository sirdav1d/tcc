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
