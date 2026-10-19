import {
  TENANT_CONFIG_MAX_CONVERSATION_LENGTH,
  TENANT_CONFIG_MAX_MESSAGES,
} from "@/constants/tenant-config";
import type { TenantConfigMessage } from "@/types/tenant-config";

export function compactTenantConfigMessages(messages: TenantConfigMessage[]) {
  const lastUserIndex = messages.findLastIndex((message) => message.role === "user");
  if (lastUserIndex < 0) return [];

  const lastAnswer = messages[lastUserIndex];
  const compacted = [lastAnswer];
  let totalLength = lastAnswer.content.length;

  for (let index = lastUserIndex - 2; index >= 0; index -= 2) {
    const userMessage = messages[index];
    const assistantMessage = messages[index + 1];
    if (userMessage.role !== "user" || assistantMessage.role !== "assistant") break;

    const exchangeLength = userMessage.content.length + assistantMessage.content.length;
    if (compacted.length + 2 > TENANT_CONFIG_MAX_MESSAGES) break;
    if (totalLength + exchangeLength > TENANT_CONFIG_MAX_CONVERSATION_LENGTH) break;

    compacted.unshift(userMessage, assistantMessage);
    totalLength += exchangeLength;
  }

  return compacted;
}
