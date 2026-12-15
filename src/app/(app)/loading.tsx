export default function AppPageLoading() {
  return (
    <div className="mt-6 space-y-4 animate-pulse" aria-busy="true" aria-label="Memuat halaman">
      <div className="h-9 w-56 rounded-xl bg-white/80" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {Array.from({ length: 5 }).map((_, idx) => (
          <div
            key={idx}
            className="h-28 rounded-2xl border border-line/70 bg-white/85"
          />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="h-64 rounded-2xl border border-line/70 bg-white/85" />
        <div className="h-64 rounded-2xl border border-line/70 bg-white/85" />
      </div>
    </div>
  );
}
