import { Eye, Plus, UserPlus, Users } from 'lucide-react';

interface EmptyTreeStateProps {
  treeName: string;
  readOnly?: boolean;
  onStartAddRoot: () => void;
}

export function EmptyTreeState({ treeName, readOnly = false, onStartAddRoot }: EmptyTreeStateProps) {
  return (
    <div className="flex h-full w-full items-center justify-center bg-slate-50 p-6">
      <div className="relative flex flex-col items-center">
        {/* Decorative top hint (+) */}
        <div className="mb-3 flex flex-col items-center opacity-50">
          <span className="mb-1 rounded-full border border-dashed border-slate-300 bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-500">
            + Orang Tua
          </span>
          <div className="h-5 w-0.5 bg-slate-300" />
        </div>

        <div className="flex items-center gap-4">
          <div className="hidden items-center opacity-50 sm:flex">
            <span className="rounded-full border border-dashed border-slate-300 bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-500">
              + Pasangan
            </span>
            <div className="h-0.5 w-6 bg-slate-300" />
          </div>

          {/* Center Starter Node */}
          <div className="flex w-72 flex-col items-center rounded-2xl border-2 border-dashed border-indigo-400 bg-white p-6 text-center shadow-lg">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
              <Users className="h-6 w-6" />
            </div>
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
              {treeName}
            </p>
            <h2 className="mt-1 text-base font-bold text-slate-900">
              {readOnly ? 'Pohon Keluarga Masih Kosong' : 'Mulai dari Dirimu / Leluhur'}
            </h2>
            <p className="mt-1.5 text-xs text-slate-500">
              {readOnly
                ? 'Pemilik atau editor belum menambahkan anggota ke pohon keluarga ini.'
                : 'Tambahkan anggota keluarga pertama, lalu kembangkan orang tua, pasangan, dan anak dengan satu klik.'}
            </p>
            {readOnly ? (
              <span className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600">
                <Eye className="h-3.5 w-3.5" /> Mode Lihat Saja
              </span>
            ) : (
              <button
                type="button"
                onClick={onStartAddRoot}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-700"
              >
                <UserPlus className="h-4 w-4" />
                Tambah Anggota Pertama
              </button>
            )}
          </div>

          <div className="hidden items-center opacity-50 sm:flex">
            <div className="h-0.5 w-6 bg-slate-300" />
            <span className="rounded-full border border-dashed border-slate-300 bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-500">
              + Pasangan
            </span>
          </div>
        </div>

        {/* Decorative bottom hint (+) */}
        <div className="mt-3 flex flex-col items-center opacity-50">
          <div className="h-5 w-0.5 bg-slate-300" />
          <span className="mt-1 inline-flex items-center gap-1 rounded-full border border-dashed border-slate-300 bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-500">
            <Plus className="h-3 w-3" /> Anak
          </span>
        </div>
      </div>
    </div>
  );
}
