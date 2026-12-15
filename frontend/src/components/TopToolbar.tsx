import { useMemo, useState } from 'react';
import {
  Download,
  GitBranch,
  Globe,
  Lock,
  Plus,
  Search,
  Sparkles,
  Trees,
  X,
} from 'lucide-react';
import { FamilyTree, Person } from '../types/family';

interface TopToolbarProps {
  trees: FamilyTree[];
  activeTree: FamilyTree | null;
  persons: Person[];
  onSelectTree: (treeId: string) => void;
  onOpenCreateTree: () => void;
  onSelectSearchResult: (personId: string) => void;
  onOpenRelationshipModal: () => void;
  onExportPng: () => void;
  isExporting: boolean;
  onTogglePrivacy: () => void;
}

export function TopToolbar({
  trees,
  activeTree,
  persons,
  onSelectTree,
  onOpenCreateTree,
  onSelectSearchResult,
  onOpenRelationshipModal,
  onExportPng,
  isExporting,
  onTogglePrivacy,
}: TopToolbarProps) {
  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return persons
      .filter(
        (p) =>
          p.full_name.toLowerCase().includes(q) ||
          (p.nickname && p.nickname.toLowerCase().includes(q)),
      )
      .slice(0, 8);
  }, [persons, query]);

  return (
    <header className="z-40 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-2.5 shadow-sm">
      {/* Left: Brand & Tree Selector */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
            <Trees className="h-5 w-5" />
          </div>
          <div className="leading-tight">
            <h1 className="text-sm font-bold tracking-tight text-slate-900">SilsilahKu</h1>
            <p className="text-[11px] text-slate-500">Silsilah Keluarga Digital</p>
          </div>
        </div>

        <div className="h-6 w-px bg-slate-200" />

        <div className="flex items-center gap-1.5">
          <select
            aria-label="Pilih Pohon Keluarga"
            value={activeTree?.id ?? ''}
            onChange={(e) => onSelectTree(e.target.value)}
            className="max-w-[220px] rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800 outline-none focus:border-indigo-500 focus:bg-white"
          >
            {trees.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={onOpenCreateTree}
            title="Buat Pohon Keluarga Baru"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
          >
            <Plus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Pohon Baru</span>
          </button>

          {activeTree && (
            <button
              type="button"
              onClick={onTogglePrivacy}
              title={
                activeTree.privacy === 'LINK_ONLY'
                  ? 'Privasi: Link-Only (klik untuk ubah ke Private)'
                  : 'Privasi: Private (klik untuk ubah ke Link-Only)'
              }
              className={`hidden items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium transition md:inline-flex ${
                activeTree.privacy === 'LINK_ONLY'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                  : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
              }`}
            >
              {activeTree.privacy === 'LINK_ONLY' ? (
                <>
                  <Globe className="h-3 w-3" /> Link-Only
                </>
              ) : (
                <>
                  <Lock className="h-3 w-3" /> Private
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Center: Search Bar */}
      <div className="relative w-full max-w-xs flex-1">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => setSearchFocused(true)}
          onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
          placeholder="Cari nama anggota keluarga..."
          className="w-full rounded-lg border border-slate-300 bg-slate-50 py-1.5 pl-8 pr-7 text-xs text-slate-800 placeholder-slate-400 outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-100"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}

        {searchFocused && query.trim().length > 0 && (
          <div className="absolute left-0 right-0 top-full z-40 mt-1 max-h-64 overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-xl">
            {searchResults.length === 0 ? (
              <p className="px-3 py-2 text-xs text-slate-500">Tidak ditemukan anggota bernama &ldquo;{query}&rdquo;.</p>
            ) : (
              searchResults.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onMouseDown={() => {
                    onSelectSearchResult(p.id);
                    setQuery('');
                  }}
                  className="flex w-full items-center justify-between px-3 py-2 text-left text-xs transition hover:bg-indigo-50"
                >
                  <div>
                    <p className="font-semibold text-slate-800">{p.full_name}</p>
                    <p className="text-[11px] text-slate-500">
                      {p.gender === 'MALE' ? 'Laki-laki' : 'Perempuan'}
                      {p.birth_date ? ` · Lahir ${p.birth_date.slice(0, 4)}` : ''}
                      {!p.is_alive ? ' · Almarhum/ah' : ''}
                    </p>
                  </div>
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      p.gender === 'MALE' ? 'bg-blue-500' : 'bg-rose-500'
                    }`}
                  />
                </button>
              ))
            )}
          </div>
        )}
      </div>

      {/* Right: Actions */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onOpenRelationshipModal}
          disabled={persons.length < 2}
          className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <GitBranch className="h-3.5 w-3.5" />
          Cek Hubungan
        </button>

        <button
          type="button"
          onClick={onExportPng}
          disabled={isExporting || persons.length === 0}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isExporting ? (
            <Sparkles className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Download className="h-3.5 w-3.5" />
          )}
          {isExporting ? 'Mengekspor...' : 'Export PNG'}
        </button>
      </div>
    </header>
  );
}
