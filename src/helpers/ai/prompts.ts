import { SIMULATION_HISTORY_CHARACTER_BUDGET } from "@/constants/simulation";

export function recentHistory(history: Array<{ role: "user" | "assistant"; content: string }>) {
  let size = 0;
  const selected = [];
  for (const message of history.toReversed()) {
    if (size + message.content.length > SIMULATION_HISTORY_CHARACTER_BUDGET) break;
    selected.push(message); size += message.content.length;
  }
  return selected.reverse();
}
