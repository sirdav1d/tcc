import "server-only";
import { cache } from "react";
import { assertActorRole } from "@/lib/auth/current-user";
import { createServerSupabaseClient } from "@/lib/supabase/clients";
import { getOverviewWithHistoryForActor } from "@/lib/supabase/overview-store";
import { sellerScore } from "@/helpers/sellers";
import { SELLER_QUERY_PAGE_SIZE } from "@/constants/sellers";
import type { CurrentActor } from "@/types/auth";
import type { AnalyticsDateRange } from "@/types/analytics";
import type { OverviewSnapshot } from "@/types/overview";
import type { Seller } from "@/types/sellers";

type Contact = { id: string; full_name: string | null; email: string; removed_at?: string | null };

export async function getSellersForActor(actor: CurrentActor, range: AnalyticsDateRange): Promise<Seller[]> {
  assertActorRole(actor, "admin");
  if (actor.demoMode) {
    return withOverall(await getOverviewWithHistoryForActor(actor, range)).map((seller, index) => ({ ...seller, id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`, email: `${seller.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replaceAll(" ", ".")}@empresa.com` }));
  }
  const [overview, contacts] = await Promise.all([getOverviewWithHistoryForActor(actor, range), readContacts(actor)]);
  const active = new Map(contacts.filter((contact) => !contact.removed_at).map((contact) => [contact.id, contact]));
  return withOverall(overview).flatMap((seller) => { const contact = active.get(seller.id); return contact ? [{ ...seller, email: contact.email }] : []; });
}

function withOverall({ period, history }: { period: OverviewSnapshot; history: OverviewSnapshot }) {
  const overall = new Map(history.sellers.map((seller) => [seller.id, sellerScore(seller)]));
  return period.sellers.map((seller) => ({ ...seller, overall: overall.get(seller.id) ?? null }));
}

export async function hasRegisteredSellers(actor: CurrentActor): Promise<boolean> {
  assertActorRole(actor, "admin");
  if (actor.demoMode) return true;
  const contacts = await readContacts(actor);
  return contacts.some((contact) => !contact.removed_at);
}

const readContacts = cache(async (actor: CurrentActor) => {
  const client = await createServerSupabaseClient();
  const contacts: Contact[] = [];
  for (let offset = 0; ; offset += SELLER_QUERY_PAGE_SIZE) {
    // Select the public profile so this read also works before the additive removal migration is deployed.
    const { data, error } = await client.from("users").select("*").eq("tenant_id", actor.tenant.id).eq("role", "sdr").order("id").range(offset, offset + SELLER_QUERY_PAGE_SIZE - 1).overrideTypes<Contact[], { merge: false }>();
    if (error || !data) throw new Error("Não foi possível carregar os vendedores.");
    contacts.push(...data);
    if (data.length < SELLER_QUERY_PAGE_SIZE) return contacts;
  }
});
