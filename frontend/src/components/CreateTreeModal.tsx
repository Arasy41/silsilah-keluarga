import { FormEvent, useState } from 'react';
import { Trees, X } from 'lucide-react';
import { FamilyTree, TreePrivacy } from '../types/family';
import { api } from '../services/api';

interface CreateTreeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: (tree: FamilyTree) => void;
}

export function CreateTreeModal({ isOpen, onClose, onCreated }: CreateTreeModalProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [privacy, setPrivacy] = useState<TreePrivacy>('PRIVATE');
  const [isDiscoverable, setIsDiscoverable] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Nama pohon keluarga wajib diisi.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const created = await api.createTree({
        name: name.trim(),
        description: description.trim() || undefined,
        privacy,
        is_discoverable: isDiscoverable,
      });
      setName('');
      setDescription('');
      setPrivacy('PRIVATE');
      setIsDiscoverable(false);
      onCreated(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat pohon keluarga.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="max-h-[85dvh] w-[calc(100vw-2rem)] max-w-md overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Trees className="h-4 w-4 text-indigo-600" />
            <h2 className="text-sm font-bold text-slate-900">Buat Pohon Keluarga Baru</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Buat Pohon"
            className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 md:h-8 md:w-8"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Nama Keluarga <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Keluarga Besar Bani Hasan"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-base text-slate-900 outline-none focus:border-indigo-500 md:text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Deskripsi</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Catatan singkat tentang garis keluarga..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-base text-slate-900 outline-none focus:border-indigo-500 md:text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Pengaturan Privasi
            </label>
            <select
              value={privacy}
              onChange={(e) => setPrivacy(e.target.value as TreePrivacy)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 outline-none focus:border-indigo-500 md:text-xs"
            >
              <option value="PRIVATE">Private (Hanya pemilik)</option>
              <option value="LINK_ONLY">Link-Only (Lihat Saja tanpa login)</option>
              <option value="LINK_EDIT">Link Edit Bersama (Figma-style tanpa login)</option>
            </select>
          </div>

          <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={isDiscoverable}
              onChange={(e) => setIsDiscoverable(e.target.checked)}
              className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
            />
            <span>
              <strong className="block font-semibold text-slate-900">
                Aktifkan Smart Auto-Connect
              </strong>
              Izinkan pencocokan anonim via hash NIK lintas pohon keluarga.
            </span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 md:min-h-[36px]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50 md:min-h-[36px]"
            >
              {submitting ? 'Membuat...' : 'Buat Pohon'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
