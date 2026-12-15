import { useMemo, useState } from 'react';
import {
  Download,
  Eye,
  GitBranch,
  KeyRound,
  Lock,
  Plus,
  Search,
  Share2,
  Sparkles,
  Trees,
  Users,
  X,
} from 'lucide-react';
import { CollaboratorPresence, FamilyTree, Person } from '../types/family';

interface TopToolbarProps {
  trees: FamilyTree[];
  activeTree: FamilyTree | null;
  persons: Person[];
  isShareMode: boolean;
  canEdit: boolean;
  collaborators: CollaboratorPresence[];
  guestName: string;
  guestColor: string;
  realtimeConnected: boolean;
  onUpdateGuestName: (name: string) => void;
  onSelectTree: (treeId: string) => void;
  onOpenCreateTree: () => void;
  onSelectSearchResult: (personId: string) => void;
  onOpenRelationshipModal: () => void;
  onExportPng: () => void;
  isExporting: boolean;
  onOpenShareModal: () => void;
  onOpenSessionModal: () => void;
}

export function TopToolbar({
  trees,
  activeTree,
  persons,
  isShareMode,
  canEdit,
  collaborators,
  guestName,
  guestColor,
  realtimeConnected,
  onUpdateGuestName,
  onSelectTree,
  onOpenCreateTree,
  onSelectSearchResult,
  onOpenRelationshipModal,
  onExportPng,
  isExporting,
  onOpenShareModal,
  onOpenSessionModal,
}: TopToolbarProps) {
  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [presenceOpen, setPresenceOpen] = useState(false);
  const [draftName, setDraftName] = useState(guestName);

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

  const privacyBadge = useMemo(() => {
    if (!activeTree) return null;
    if (activeTree.privacy === 'LINK_EDIT') {
      return {
        label: 'Edit Bersama',
        icon: Users,
        cls: 'border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100',
      };
    }
    if (activeTree.privacy === 'LINK_ONLY') {
      return {
        label: 'Lihat Saja',
        icon: Eye,
        cls: 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100',
      };
    }
    return {
      label: 'Private',
      icon: Lock,
      cls: 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100',
    };
  }, [activeTree]);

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
            <p className="text-[11px] text-slate-500">
              {isShareMode
                ? canEdit
                  ? 'Mode Kolaborasi (Tanpa Login)'
                  : 'Mode Lihat Saja (Tanpa Login)'
                : 'Silsilah Keluarga Digital'}
            </p>
          </div>
        </div>

        <div className="h-6 w-px bg-slate-200" />

        <div className="flex items-center gap-1.5">
          {isShareMode ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-800">
              {activeTree?.name ?? 'Pohon Keluarga'}
            </div>
          ) : (
            <>
              <select
                aria-label="Pilih Pohon Keluarga"
                value={activeTree?.id ?? ''}
                onChange={(e) => onSelectTree(e.target.value)}
                className="max-w-[200px] rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800 outline-none focus:border-indigo-500 focus:bg-white"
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
                className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 md:min-h-[32px]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Pohon Baru</span>
              </button>
            </>
          )}

          {activeTree && privacyBadge && (
            <button
              type="button"
              onClick={onOpenShareModal}
              title="Pengaturan Berbagi & Salin Link"
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition md:min-h-[32px] ${privacyBadge.cls}`}
            >
              <Share2 className="h-3.5 w-3.5" />
              <span>Bagikan</span>
              <span className="hidden rounded-full bg-white/80 px-1.5 py-0.5 text-[10px] font-bold sm:inline">
                {privacyBadge.label}
              </span>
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
              <p className="px-3 py-2 text-xs text-slate-500">
                Tidak ditemukan anggota bernama &ldquo;{query}&rdquo;.
              </p>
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

      {/* Right: Live Presence & Actions */}
      <div className="flex flex-wrap items-center gap-2">
        {!isShareMode && (
          <button
            type="button"
            onClick={onOpenSessionModal}
            title="Lihat atau Pulihkan Kunci Sesi Workspace"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 md:min-h-[32px]"
          >
            <KeyRound className="h-3.5 w-3.5 text-indigo-600" />
            <span>Kunci Sesi</span>
          </button>
        )}

        {/* Collaborator Presence Pill */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setDraftName(guestName);
              setPresenceOpen((v) => !v);
            }}
            title="Kolaborator aktif di bagan ini (klik untuk ubah nama tampilan Anda)"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 md:min-h-[32px]"
          >
            <span
              className={`h-2 w-2 rounded-full ${
                realtimeConnected ? 'bg-emerald-500' : 'bg-slate-400'
              }`}
            />
            <span
              className="flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-bold text-white"
              style={{ backgroundColor: guestColor }}
            >
              {guestName.slice(0, 1).toUpperCase()}
            </span>
            {collaborators.slice(0, 2).map((c) => (
              <span
                key={c.clientId}
                className="-ml-1 flex h-4 w-4 items-center justify-center rounded-full border border-white text-[9px] font-bold text-white"
                style={{ backgroundColor: c.color }}
              >
                {c.name.slice(0, 1).toUpperCase()}
              </span>
            ))}
            <span className="text-[11px] font-semibold">
              {1 + collaborators.length} aktif
            </span>
          </button>

          {presenceOpen && (
            <div className="absolute right-0 top-full z-50 mt-1.5 w-64 rounded-xl border border-slate-200 bg-white p-3 shadow-xl">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Aktif di Bagan ({1 + collaborators.length})
                </p>
                <button
                  type="button"
                  onClick={() => setPresenceOpen(false)}
                  className="text-slate-400 hover:text-slate-600"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="mb-3 space-y-1.5 text-xs">
                <div className="flex items-center gap-2 rounded-lg bg-slate-50 px-2 py-1.5">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: guestColor }}
                  />
                  <span className="truncate font-semibold text-slate-800">{guestName} (Anda)</span>
                </div>
                {collaborators.map((c) => (
                  <div
                    key={c.clientId}
                    className="flex items-center gap-2 rounded-lg px-2 py-1 text-slate-700"
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: c.color }}
                    />
                    <span className="truncate font-medium">{c.name}</span>
                  </div>
                ))}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onUpdateGuestName(draftName);
                  setPresenceOpen(false);
                }}
                className="flex gap-1.5 border-t border-slate-100 pt-2"
              >
                <input
                  type="text"
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  maxLength={32}
                  placeholder="Nama tampilan Anda..."
                  className="min-w-0 flex-1 rounded-lg border border-slate-300 px-2 py-1 text-xs outline-none focus:border-indigo-500"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  Simpan
                </button>
              </form>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenRelationshipModal}
          disabled={persons.length < 2}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-50 md:min-h-[32px]"
        >
          <GitBranch className="h-3.5 w-3.5" />
          Cek Hubungan
        </button>

        <button
          type="button"
          onClick={onExportPng}
          disabled={isExporting || persons.length === 0}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 md:min-h-[32px]"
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
