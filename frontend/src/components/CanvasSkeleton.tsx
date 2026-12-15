function SkeletonCard() {
  return (
    <div className="flex h-[80px] w-[170px] animate-pulse items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-sm sm:w-[180px]">
      <div className="h-11 w-11 shrink-0 rounded-full bg-slate-200" />
      <div className="flex-1 space-y-2">
        <div className="h-3 w-24 rounded bg-slate-200" />
        <div className="h-2.5 w-16 rounded bg-slate-100" />
      </div>
    </div>
  );
}

export function CanvasSkeleton() {
  return (
    <div
      aria-label="Memuat bagan silsilah"
      className="flex h-full w-full flex-col items-center justify-center bg-slate-50 p-6"
    >
      <div className="flex flex-col items-center gap-6">
        {/* Generation 1 */}
        <div className="flex items-center gap-6">
          <SkeletonCard />
          <SkeletonCard />
        </div>
        <div className="h-6 w-0.5 bg-slate-200" />
        {/* Generation 2 */}
        <div className="flex flex-wrap justify-center gap-4 sm:gap-8">
          <SkeletonCard />
          <SkeletonCard />
        </div>
        <div className="h-6 w-0.5 bg-slate-200" />
        {/* Generation 3 */}
        <div className="hidden justify-center gap-4 sm:flex">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      </div>
      <p className="mt-6 text-xs font-medium text-slate-400">Menyiapkan bagan silsilah...</p>
    </div>
  );
}
