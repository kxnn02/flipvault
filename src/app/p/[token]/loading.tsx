export default function PublicProofLoading() {
  return (
    <div
      role="status"
      aria-label="Loading HD proof pack"
      className="min-h-dvh fv-bg flex flex-col"
    >
      <span className="sr-only">Loading HD proof pack…</span>

      <header
        aria-hidden="true"
        className="w-full max-w-2xl mx-auto px-4 sm:px-5 pt-5 pb-3 flex items-center justify-between gap-2"
      >
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl fv-subtle motion-safe:animate-pulse" />
          <div className="space-y-1.5">
            <div className="h-3.5 w-32 rounded fv-subtle motion-safe:animate-pulse" />
            <div className="h-3 w-24 rounded fv-subtle motion-safe:animate-pulse" />
          </div>
        </div>
        <div className="w-11 h-11 rounded-full fv-subtle motion-safe:animate-pulse" />
      </header>

      <main
        aria-hidden="true"
        className="w-full max-w-2xl mx-auto px-4 sm:px-5 pb-12 space-y-5"
      >
        {/* Full-Bleed Showcase Card Skeleton */}
        <section className="rounded-2xl fv-surface overflow-hidden">
          <div className="h-56 sm:h-64 w-full fv-subtle motion-safe:animate-pulse" />
          <div className="p-4 flex flex-wrap gap-2">
            <div className="h-7 w-16 rounded-full fv-subtle motion-safe:animate-pulse" />
            <div className="h-7 w-24 rounded-full fv-subtle motion-safe:animate-pulse" />
            <div className="h-7 w-28 rounded-full fv-subtle motion-safe:animate-pulse" />
          </div>
        </section>

        {/* Owner Chain Skeleton */}
        <section className="rounded-2xl fv-surface fv-divide-y overflow-hidden">
          <div className="px-4 py-3.5">
            <div className="h-4 w-48 rounded fv-subtle motion-safe:animate-pulse" />
          </div>
          {[0, 1].map((row) => (
            <div key={row} className="px-4 py-3.5 space-y-1.5">
              <div className="h-3.5 w-32 rounded fv-subtle motion-safe:animate-pulse" />
              <div className="h-3 w-56 rounded fv-subtle motion-safe:animate-pulse" />
            </div>
          ))}
        </section>

        {/* Proof Files Skeleton */}
        <section className="rounded-2xl fv-surface fv-divide-y overflow-hidden">
          <div className="px-4 py-3.5">
            <div className="h-4 w-40 rounded fv-subtle motion-safe:animate-pulse" />
          </div>
          <div className="p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="space-y-1.5">
                <div className="h-3.5 w-36 rounded fv-subtle motion-safe:animate-pulse" />
                <div className="h-3 w-24 rounded fv-subtle motion-safe:animate-pulse" />
              </div>
              <div className="h-11 w-28 rounded-full fv-subtle motion-safe:animate-pulse" />
            </div>
            <div className="h-48 w-full rounded-xl fv-subtle motion-safe:animate-pulse" />
          </div>
        </section>
      </main>
    </div>
  );
}
