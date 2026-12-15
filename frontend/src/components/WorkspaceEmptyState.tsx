import { Plus, Sparkles, Trees } from 'lucide-react';

interface WorkspaceEmptyStateProps {
  onCreateTree: () => void;
  onLoadDemo: () => void;
  loadingDemo: boolean;
}

export function WorkspaceEmptyState({
  onCreateTree,
  onLoadDemo,
  loadingDemo,
}: WorkspaceEmptyStateProps) {
  return (
    <div className="flex h-full w-full items-center justify-center bg-slate-50 p-6">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 text-center shadow-xl">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
          <Trees className="h-7 w-7" />
        </div>
        <h2 className="text-lg font-bold text-slate-900">
          Selamat Datang di SilsilahKu
        </h2>
        <p className="mt-2 text-xs leading-relaxed text-slate-500">
          Workspace pribadi Anda masih kosong. Mulai dokumentasikan pohon keluarga besar
          Anda, atau coba langsung dengan contoh 3 generasi.
        </p>

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={onCreateTree}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            Buat Silsilah Baru
          </button>
          <button
            type="button"
            onClick={onLoadDemo}
            disabled={loadingDemo}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-50"
          >
            <Sparkles className={`h-4 w-4 ${loadingDemo ? 'animate-spin' : ''}`} />
            {loadingDemo ? 'Memuat Contoh...' : 'Muat Contoh (3 Generasi)'}
          </button>
        </div>
      </div>
    </div>
  );
}
