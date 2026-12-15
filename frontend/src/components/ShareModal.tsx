import { useState } from 'react';
import { Check, Copy, Eye, Globe, Lock, MessageCircle, RefreshCw, Share2, Users, X } from 'lucide-react';
import { FamilyTree, TreePrivacy } from '../types/family';

interface ShareModalProps {
  isOpen: boolean;
  tree: FamilyTree;
  isShareMode: boolean;
  onClose: () => void;
  onChangePrivacy: (privacy: TreePrivacy) => Promise<void>;
  onRotateShareToken: () => Promise<void>;
}

const PRIVACY_OPTIONS: Array<{
  value: TreePrivacy;
  title: string;
  desc: string;
  icon: typeof Lock;
}> = [
  {
    value: 'PRIVATE',
    title: 'Private (Hanya Pemilik)',
    desc: 'Tautan berbagi dinonaktifkan. Hanya bisa diakses dari workspace utama.',
    icon: Lock,
  },
  {
    value: 'LINK_ONLY',
    title: 'Siapa Saja dengan Link — Lihat Saja',
    desc: 'Tanpa login. Pengunjung link bisa melihat, mencari, & cek hubungan (Read-Only).',
    icon: Eye,
  },
  {
    value: 'LINK_EDIT',
    title: 'Siapa Saja dengan Link — Bisa Edit Bersama',
    desc: 'Seperti Figma: tanpa login, semua pemegang link bisa tambah/edit/hapus secara bersamaan.',
    icon: Users,
  },
];

export function ShareModal({
  isOpen,
  tree,
  isShareMode,
  onClose,
  onChangePrivacy,
  onRotateShareToken,
}: ShareModalProps) {
  const [copied, setCopied] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [rotating, setRotating] = useState(false);

  if (!isOpen) return null;

  const shareUrl = `${window.location.origin}/share/${tree.share_token}`;
  const whatsappMessage =
    tree.privacy === 'LINK_EDIT'
      ? `Yuk lihat dan bantu lengkapi silsilah keluarga ${tree.name} bareng-bareng di sini (tanpa perlu login): ${shareUrl}`
      : `Yuk lihat bagan silsilah keluarga ${tree.name} di sini: ${shareUrl}`;
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(whatsappMessage)}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Fallback for clipboard blocked contexts
      const input = document.getElementById('share-link-input') as HTMLInputElement | null;
      if (input) {
        input.select();
        document.execCommand('copy');
        setCopied(true);
        setTimeout(() => setCopied(false), 2200);
      }
    }
  };

  const handleSelectPrivacy = async (privacy: TreePrivacy) => {
    if (isShareMode || privacy === tree.privacy) return;
    setUpdating(true);
    try {
      await onChangePrivacy(privacy);
    } finally {
      setUpdating(false);
    }
  };

  const handleRotate = async () => {
    if (isShareMode) return;
    setRotating(true);
    try {
      await onRotateShareToken();
    } finally {
      setRotating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="max-h-[85dvh] w-[calc(100vw-2rem)] max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="flex min-w-0 items-center gap-2 pr-2">
            <Share2 className="h-4 w-4 shrink-0 text-indigo-600" />
            <h2 className="truncate text-sm font-bold text-slate-900">Bagikan &amp; Kolaborasi — {tree.name}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Modal Bagikan"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 md:h-8 md:w-8"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          {/* Privacy Selector */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-700">Akses Tautan (Tanpa Login)</p>
            <div className="space-y-2">
              {PRIVACY_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = tree.privacy === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={isShareMode || updating}
                    onClick={() => handleSelectPrivacy(opt.value)}
                    className={[
                      'flex w-full items-start gap-3 rounded-xl border p-3 text-left transition',
                      active
                        ? 'border-indigo-500 bg-indigo-50/70 ring-1 ring-indigo-500'
                        : 'border-slate-200 bg-white hover:bg-slate-50',
                      isShareMode ? 'cursor-default opacity-80' : '',
                    ].join(' ')}
                  >
                    <div
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                        active ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-slate-900">{opt.title}</p>
                      <p className="mt-0.5 text-[11px] text-slate-500">{opt.desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>
            {isShareMode && (
              <p className="text-[11px] text-slate-500">
                Pengaturan privasi hanya dapat diubah oleh pemilik di workspace utama.
              </p>
            )}
          </div>

          {/* Share URL Box */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <div className="mb-2 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                <Globe className="h-3.5 w-3.5 text-indigo-600" />
                Tautan Bagan Silsilah
              </span>
              {!isShareMode && (
                <button
                  type="button"
                  onClick={handleRotate}
                  disabled={rotating}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-indigo-600 disabled:opacity-50"
                  title="Buat link baru dan nonaktifkan link lama"
                >
                  <RefreshCw className={`h-3 w-3 ${rotating ? 'animate-spin' : ''}`} />
                  Reset Link
                </button>
              )}
            </div>

            {tree.privacy === 'PRIVATE' ? (
              <p className="text-xs text-slate-500">
                Pilih <strong>Lihat Saja</strong> atau <strong>Bisa Edit Bersama</strong> di atas
                untuk mengaktifkan tautan berbagi.
              </p>
            ) : (
              <div className="space-y-2.5">
                <div className="flex items-center gap-2">
                  <input
                    id="share-link-input"
                    type="text"
                    readOnly
                    value={shareUrl}
                    onClick={(e) => (e.target as HTMLInputElement).select()}
                    className="min-h-[44px] min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono text-base text-slate-700 outline-none md:min-h-0 md:text-[11px]"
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
                        <Copy className="h-3.5 w-3.5" /> Salin Link
                      </>
                    )}
                  </button>
                </div>

                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#25D366] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#1ebe5d]"
                >
                  <MessageCircle className="h-4 w-4" />
                  Bagikan ke WhatsApp
                </a>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
