import type { OverviewSeller } from "@/types/overview";

// `overall` is the score over the whole training history, whatever period is selected.
export type Seller = OverviewSeller & { email: string; overall: SellerScore | null };
export type SellerInput = { fullName: string; email: string };
export type SellerUpdateInput = { id: string; fullName: string };
export type SellerSort = "active" | "recent" | "name";
export type SellerQuery = { search: string; stage: string; sort: SellerSort; page: number };
export type SellerDialogState = { type: "create" } | { type: "view" | "edit" | "delete"; seller: Seller } | null;
export type SellerActionResult = { ok: true; mode: "persisted" | "demo"; seller?: { id: string; name: string; email?: string } } | { ok: false; error: string; fieldErrors?: Partial<Record<keyof SellerInput, string>> };
export type SellerScoreBand = "consistent" | "developing" | "support";
export type SellerScore = { score: number; band: SellerScoreBand };
export type TeamScoreBand = SellerScoreBand | "small-sample";
export type TeamScore = { rating: SellerScore | null; scoredSellers: number; totalSellers: number; bands: Record<TeamScoreBand, number> };
