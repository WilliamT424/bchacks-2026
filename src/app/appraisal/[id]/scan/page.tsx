export default function ScanPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-8">
      <h1 className="text-3xl font-bold text-[var(--peach)]">Scan Vehicle</h1>
      <p className="mt-2 text-lg text-[var(--text-muted)]">Reading OBD-II data...</p>
    </main>
  );
}