import { FormEvent, useState } from 'react';
import { Check, Copy, KeyRound, RefreshCw, X } from 'lucide-react';
import { isValidUuidV4 } from '../lib/session';

interface SessionKeyModalProps {
  isOpen: boolean;
  ownerId: string;
  onClose: () => void;
  onCopiedKey: () => void;
  onRestoreSession: (nextOwnerId: string) => Promise<void>;
}

export function SessionKeyModal({
  isOpen,
  ownerId,
  onClose,
  onCopiedKey,
  onRestoreSession,
}: SessionKeyModalProps) {
  const [copied, setCopied] = useState(false);
  const [restoreInput, setRestoreInput] = useState('');
  const [restoring, setRestoring] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(ownerId);
    } catch {
      const el = document.getElementById('session-owner-key-input') as HTMLInputElement | null;
      if (el) {
        el.select();
        document.execCommand('copy');
      }
    }
    setCopied(true);
    onCopiedKey();
    setTimeout(() => setCopied(false), 2200);
  };

  const handleRestore = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = restoreInput.trim();
    if (!isValidUuidV4(trimmed)) {
      setError('Format Kunci Sesi tidak valid. Pastikan berisi UUID v4 (contoh: 550e8400-e29b-41d4-a716-446655440000).');
      return;
    }

    setRestoring(true);
    try {
      await onRestoreSession(trimmed);
      setRestoreInput('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memulihkan sesi.');
    } finally {
      setRestoring(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="max-h-[85dvh] w-[calc(100vw-2rem)] max-w-md overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-indigo-600" />
            <h2 className="text-sm font-bold text-slate-900">Kunci Sesi Workspace</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 md:h-8 md:w-8"
            aria-label="Tutup Modal Kunci Sesi"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 p-5">
          {/* Current Session Key */}
          <div className="space-y-2 rounded-xl border border-indigo-100 bg-indigo-50/60 p-3.5">
            <p className="text-xs font-bold text-indigo-950">Kunci Sesi Anda</p>
            <div className="flex items-center gap-2">
              <input
                id="session-owner-key-input"
                type="text"
                readOnly
                value={ownerId}
                onClick={(e) => (e.target as HTMLInputElement).select()}
                className="min-h-[44px] min-w-0 flex-1 rounded-lg border border-indigo-200 bg-white px-2.5 py-2 font-mono text-base text-slate-800 outline-none md:min-h-0 md:text-[11px]"
              />
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700 md:min-h-[36px]"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5" /> Tersalin
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" /> Salin
                  </>
                )}
              </button>
            </div>
            <p className="text-[11px] leading-relaxed text-indigo-900/80">
              Simpan kode ini jika ingin membuka silsilah Anda di perangkat/browser lain.
            </p>
          </div>

          {/* Restore / Switch Session */}
          <form onSubmit={handleRestore} className="space-y-2.5 border-t border-slate-200 pt-4">
            <label className="block text-xs font-bold text-slate-800">
              Pulihkan / Pindah Sesi
            </label>
            <p className="text-[11px] text-slate-500">
              Masukkan Kunci Sesi dari perangkat lain untuk memuat daftar silsilah Anda di sini.
            </p>
            {error && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {error}
              </div>
            )}
            <input
              type="text"
              value={restoreInput}
              onChange={(e) => setRestoreInput(e.target.value)}
              placeholder="Tempel Kunci Sesi (UUID v4)..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 font-mono text-base text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 md:text-xs"
            />
            <button
              type="submit"
              disabled={restoring || !restoreInput.trim()}
              className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${restoring ? 'animate-spin' : ''}`} />
              {restoring ? 'Memulihkan...' : 'Pulihkan Sesi'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
