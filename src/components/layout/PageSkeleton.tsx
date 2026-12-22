/** Instant placeholder while a page's data loads, so navigation never feels stuck. */
export function PageSkeleton({ blocks = 3 }: { blocks?: number }) {
  return (
    <div className="animate-pulse space-y-6" aria-busy="true" aria-label="Loading">
      <div className="h-9 w-56 rounded-lg bg-white/8" />
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="h-28 rounded-2xl bg-white/6" />
        <div className="h-28 rounded-2xl bg-white/6" />
      </div>
      {Array.from({ length: blocks }, (_, i) => (
        <div key={i} className="space-y-3">
          <div className="h-4 w-32 rounded bg-white/8" />
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="h-24 rounded-2xl bg-white/5" />
            <div className="h-24 rounded-2xl bg-white/5" />
            <div className="h-24 rounded-2xl bg-white/5" />
          </div>
        </div>
      ))}
    </div>
  );
}
