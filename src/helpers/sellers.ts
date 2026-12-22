import { formatDuration, intervalToDuration } from "date-fns";
import { ptBR } from "date-fns/locale/pt-BR";
import { SELLERS_PAGE_SIZE, SELLER_SCORE_BAND_MINIMUMS, SELLER_SCORE_MESSAGES, SELLER_SCORE_MIN_ATTEMPTS, SELLER_SCORE_TIME_MS, SELLER_SCORE_WEIGHTS } from "@/constants/sellers";
import { ANALYTICS_TIME_ZONE } from "@/constants/analytics";
import { LEVELS } from "@/constants/levels";
import type { Seller, SellerActionResult, SellerDialogState, SellerQuery, SellerScore, SellerScoreBand, TeamScore, TeamScoreBand } from "@/types/sellers";
import type { OverviewSeller } from "@/types/overview";
import type { GameLevelId } from "@/types/domain";

const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").trim();
const ordering = {
  active: (a: Seller, b: Seller) => b.attempts - a.attempts || a.name.localeCompare(b.name, "pt-BR"),
  recent: (a: Seller, b: Seller) => (b.lastTrainingAt ?? "").localeCompare(a.lastTrainingAt ?? "") || a.name.localeCompare(b.name, "pt-BR"),
  name: (a: Seller, b: Seller) => a.name.localeCompare(b.name, "pt-BR"),
};

export function sellerPage(sellers: Seller[], query: SellerQuery) {
  const search = normalize(query.search);
  const filtered = sellers.filter((seller) => normalize(seller.name).includes(search) && (query.stage === "all" || String(seller.currentLevel) === query.stage)).toSorted(ordering[query.sort]);
  const total = filtered.length;
  const lastPage = Math.max(1, Math.ceil(total / SELLERS_PAGE_SIZE));
  const page = Math.max(1, Math.min(query.page, lastPage));
  const start = (page - 1) * SELLERS_PAGE_SIZE;
  return { items: filtered.slice(start, start + SELLERS_PAGE_SIZE), total, lastPage, page, start };
}

export function applySellerMutation(sellers: Seller[], state: NonNullable<SellerDialogState>, result: Extract<SellerActionResult, { ok: true }>) {
  if (state.type === "delete") return sellers.filter((seller) => seller.id !== state.seller.id);
  const saved = result.seller;
  if (!saved) return sellers;
  const existing = sellers.find((seller) => seller.id === saved.id || (result.mode === "demo" && seller.email.toLowerCase() === saved.email?.toLowerCase()));
  if (existing) return sellers.map((seller) => seller.id === existing.id ? { ...seller, ...saved, id: existing.id } : seller);
  if (!saved.email) return sellers;
  return [...sellers, { ...saved, email: saved.email, currentLevel: 0, attempts: 0, averageMessages: null, averageActiveMs: null, winRate: null, lastTrainingAt: null, overall: null }];
}

export function sellerInitials(name: string) { return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase(); }
export function sellerStage(level: number) { return LEVELS[level as GameLevelId]?.title.split(": ")[1] ?? "Fundamentos"; }
export function sellerPercent(value: number | null) { return value === null ? "—" : `${value}%`; }
export function sellerDuration(ms: number | null) {
  if (ms === null) return "—";
  const { hours = 0, minutes = 0, seconds = 0 } = intervalToDuration({ start: 0, end: ms });
  return formatDuration({ minutes: hours * 60 + minutes, seconds }, { locale: ptBR }) || "0 segundos";
}
export function sellerLastTraining(value: string | null) {
  if (!value) return "Ainda não treinou";
  return new Intl.DateTimeFormat("pt-BR", { timeZone: ANALYTICS_TIME_ZONE, day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(value)).replaceAll(" de ", " ").replaceAll(".", "");
}

export function sellerCompactDuration(ms: number | null) {
  if (ms === null) return "—";
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60), seconds = totalSeconds % 60;
  if (!minutes) return `${seconds}s`;
  return seconds ? `${minutes}min ${seconds}s` : `${minutes}min`;
}

export function sellerScore(seller: Pick<OverviewSeller, "attempts" | "winRate" | "averageMessages" | "averageActiveMs">): SellerScore | null {
  if (seller.attempts < SELLER_SCORE_MIN_ATTEMPTS) return null;
  const score = Math.round(SELLER_SCORE_WEIGHTS.wins * (seller.winRate ?? 0)
    + SELLER_SCORE_WEIGHTS.messages * targetScore(seller.averageMessages, SELLER_SCORE_MESSAGES)
    + SELLER_SCORE_WEIGHTS.time * targetScore(seller.averageActiveMs, SELLER_SCORE_TIME_MS));
  return { score, band: scoreBand(score) };
}

// The team overall averages the scores the manager sees per seller, so sellers below the minimum sample stay out of it.
export function teamScore(sellers: Pick<OverviewSeller, "attempts" | "winRate" | "averageMessages" | "averageActiveMs">[]): TeamScore {
  const bands: Record<TeamScoreBand, number> = { consistent: 0, developing: 0, support: 0, "small-sample": 0 };
  let total = 0;
  for (const seller of sellers) {
    const rating = sellerScore(seller);
    bands[rating?.band ?? "small-sample"] += 1;
    total += rating?.score ?? 0;
  }
  const scoredSellers = sellers.length - bands["small-sample"];
  const score = scoredSellers ? Math.round(total / scoredSellers) : null;
  return { rating: score === null ? null : { score, band: scoreBand(score) }, scoredSellers, totalSellers: sellers.length, bands };
}

// Without wins there is no average to complete, so that part of the score is zero.
function targetScore(value: number | null, { target, limit }: { target: number; limit: number }) {
  if (value === null) return 0;
  return Math.min(100, Math.max(0, (limit - value) * 100 / (limit - target)));
}

function scoreBand(score: number): SellerScoreBand {
  if (score >= SELLER_SCORE_BAND_MINIMUMS.consistent) return "consistent";
  return score >= SELLER_SCORE_BAND_MINIMUMS.developing ? "developing" : "support";
}
