import { Skeleton } from "@/components/ui/skeleton";

export default function PrivateLoading() {
  return (
    <main aria-live="polite" className="mx-auto grid min-h-[40vh] max-w-7xl gap-4 p-6" role="status">
      <span className="sr-only">Carregando sua área…</span>
      <Skeleton className="h-8 w-40" />
      <Skeleton className="h-28 w-full" />
      <div className="grid gap-4 md:grid-cols-3">
        <Skeleton className="h-36" />
        <Skeleton className="h-36" />
        <Skeleton className="h-36" />
      </div>
    </main>
  );
}
