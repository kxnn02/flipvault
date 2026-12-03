export default function LiveAppLoading() {
  return (
    <div
      role="status"
      aria-label="Loading FlipVault workspace"
      className="min-h-dvh fv-bg flex flex-col lg:flex-row"
    >
      <span className="sr-only">Loading FlipVault workspace…</span>

      {/* Desktop Sidebar Skeleton */}
      <aside
        aria-hidden="true"
        className="hidden lg:flex w-64 shrink-0 border-r fv-divider p-5 flex-col justify-between sticky top-0 h-dvh"
        style={{ backgroundColor: "var(--fv-surface)" }}
      >
        <div className="space-y-6">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl fv-subtle motion-safe:animate-pulse" />
              <div className="h-4 w-20 rounded-lg fv-subtle motion-safe:animate-pulse" />
            </div>
            <div className="w-10 h-10 rounded-full fv-subtle motion-safe:animate-pulse" />
          </div>

          <div className="h-11 w-full rounded-full fv-subtle motion-safe:animate-pulse" />

          <div className="space-y-2">
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-11 w-full rounded-xl fv-subtle motion-safe:animate-pulse"
              />
            ))}
          </div>
        </div>

        <div className="pt-4 border-t fv-divider space-y-2">
          <div className="flex justify-between">
            <div className="h-3 w-20 rounded fv-subtle motion-safe:animate-pulse" />
            <div className="h-3 w-14 rounded fv-subtle motion-safe:animate-pulse" />
          </div>
          <div className="h-1.5 w-full rounded-full fv-subtle motion-safe:animate-pulse" />
        </div>
      </aside>

      {/* Main Content Skeleton */}
      <div className="flex-1 flex flex-col min-w-0 relative">
        <header
          aria-hidden="true"
          className="w-full max-w-6xl mx-auto px-4 sm:px-6 pt-4 pb-2 flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2">
            <div className="lg:hidden w-8 h-8 rounded-xl fv-subtle motion-safe:animate-pulse" />
            <div className="h-4 w-36 rounded-lg fv-subtle motion-safe:animate-pulse" />
          </div>
          <div className="lg:hidden w-11 h-11 rounded-full fv-subtle motion-safe:animate-pulse" />
        </header>

        <main
          aria-hidden="true"
          className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-3 pb-32 lg:pb-12 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="h-7 w-28 rounded-xl fv-subtle motion-safe:animate-pulse" />
            <div className="h-11 w-40 rounded-full fv-subtle motion-safe:animate-pulse" />
          </div>

          <div className="space-y-2.5">
            <div className="h-11 w-full rounded-xl fv-surface motion-safe:animate-pulse" />
            <div className="flex gap-2">
              <div className="h-11 w-20 rounded-full fv-surface motion-safe:animate-pulse" />
              <div className="h-11 w-28 rounded-full fv-surface motion-safe:animate-pulse" />
              <div className="h-11 w-32 rounded-full fv-surface motion-safe:animate-pulse" />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {[0, 1, 2].map((card) => (
              <div
                key={card}
                className="rounded-2xl fv-surface overflow-hidden"
              >
                <div className="h-44 w-full fv-subtle motion-safe:animate-pulse" />
                <div className="p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="h-4 w-28 rounded fv-subtle motion-safe:animate-pulse" />
                    <div className="h-5 w-20 rounded-full fv-subtle motion-safe:animate-pulse" />
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-2 border-t fv-divider">
                    {[0, 1, 2].map((col) => (
                      <div key={col} className="space-y-1.5">
                        <div className="h-3 w-12 rounded fv-subtle motion-safe:animate-pulse" />
                        <div className="h-4 w-16 rounded fv-subtle motion-safe:animate-pulse" />
                      </div>
                    ))}
                  </div>
                  <div className="flex gap-2 pt-1">
                    <div className="h-11 flex-1 rounded-full fv-subtle motion-safe:animate-pulse" />
                    <div className="h-11 w-20 rounded-full fv-subtle motion-safe:animate-pulse" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </main>

        {/* Mobile Floating Dock Skeleton */}
        <div
          aria-hidden="true"
          className="lg:hidden fixed bottom-0 left-0 right-0 z-30 px-4 pt-2 pointer-events-none"
          style={{
            paddingBottom: "calc(1rem + env(safe-area-inset-bottom, 0px))",
          }}
        >
          <div className="max-w-md mx-auto fv-dock rounded-[26px] px-3 py-2 flex items-center justify-between gap-2">
            <div className="h-11 flex-1 rounded-2xl fv-subtle motion-safe:animate-pulse" />
            <div className="h-11 flex-1 rounded-2xl fv-subtle motion-safe:animate-pulse" />
            <div className="w-12 h-12 shrink-0 rounded-full fv-subtle motion-safe:animate-pulse" />
            <div className="h-11 flex-1 rounded-2xl fv-subtle motion-safe:animate-pulse" />
            <div className="h-11 flex-1 rounded-2xl fv-subtle motion-safe:animate-pulse" />
          </div>
        </div>
      </div>
    </div>
  );
}
