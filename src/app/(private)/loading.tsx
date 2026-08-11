export default function PrivateLoading() {
  return (
    <main className="grid min-h-[40vh] place-items-center p-6">
      <p aria-live="polite" className="text-sm text-muted-foreground" role="status">
        Carregando sua área…
      </p>
    </main>
  );
}
