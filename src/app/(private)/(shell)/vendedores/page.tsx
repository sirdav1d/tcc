import Link from "next/link";
import { SellerDirectory } from "@/components/admin/seller-directory";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { SELLERS_PATH } from "@/constants/sellers";
import { AnalyticsRangeError, parseAnalyticsDateRange } from "@/helpers/analytics/filters";
import { requirePageActor } from "@/lib/auth/page-guard";
import { getSellersForActor } from "@/lib/supabase/sellers-read-store";

export const dynamic = "force-dynamic";
export const metadata = { title: "Vendedores" };

export default async function SellersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const actor = await requirePageActor("admin", SELLERS_PATH);
  let range;
  try { range = parseAnalyticsDateRange(await searchParams); }
  catch (error) {
    if (!(error instanceof AnalyticsRangeError)) throw error;
    return <main className="p-6"><Alert variant="destructive"><AlertTitle>Período inválido</AlertTitle><AlertDescription>Informe datas válidas em ordem cronológica. <Link href={SELLERS_PATH} className="underline">Voltar aos filtros</Link></AlertDescription></Alert></main>;
  }
  const sellers = await getSellersForActor(actor, range);
  return <main className="private-page"><SellerDirectory key={range.query} sellers={sellers} range={range} /></main>;
}
