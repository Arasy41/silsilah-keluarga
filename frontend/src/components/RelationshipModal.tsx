import { useEffect, useState } from 'react';
import { ArrowLeftRight, GitBranch, Sparkles, X } from 'lucide-react';
import { Person, RelationshipResponse } from '../types/family';
import { api } from '../services/api';

interface RelationshipModalProps {
  isOpen: boolean;
  treeId: string;
  persons: Person[];
  onClose: () => void;
  onHighlightPath: (personIds: string[]) => void;
}

export function RelationshipModal({
  isOpen,
  treeId,
  persons,
  onClose,
  onHighlightPath,
}: RelationshipModalProps) {
  const [personA, setPersonA] = useState('');
  const [personB, setPersonB] = useState('');
  const [result, setResult] = useState<RelationshipResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && persons.length >= 2) {
      setPersonA((prev) => (persons.some((p) => p.id === prev) ? prev : persons[0].id));
      setPersonB((prev) =>
        persons.some((p) => p.id === prev) ? prev : persons[persons.length - 1].id,
      );
      setResult(null);
      setError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  if (!isOpen) return null;

  const handleCalculate = async () => {
    if (!personA || !personB) return;
    setLoading(true);
    setError(null);
    try {
      const data = await api.getRelationship(treeId, personA, personB);
      setResult(data);
      onHighlightPath(data.path.map((n) => n.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghitung hubungan.');
    } finally {
      setLoading(false);
    }
  };

  const handleSwap = () => {
    setPersonA(personB);
    setPersonB(personA);
    setResult(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs">
      <div className="max-h-[85dvh] w-[calc(100vw-2rem)] max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <GitBranch className="h-4 w-4 text-indigo-600" />
            <h2 className="text-sm font-bold text-slate-900">Kalkulator Hubungan Kekerabatan</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Kalkulator Hubungan"
            className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 md:h-8 md:w-8"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <div className="grid grid-cols-1 items-end gap-2 sm:grid-cols-[1fr_auto_1fr]">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Individu A</label>
              <select
                value={personA}
                onChange={(e) => setPersonA(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-base text-slate-900 outline-none focus:border-indigo-500 md:min-h-0 md:text-xs"
              >
                {persons.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={handleSwap}
              title="Tukar posisi A dan B"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center self-center rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800 sm:mb-0.5 sm:self-end md:min-h-[36px] md:min-w-[36px]"
            >
              <ArrowLeftRight className="h-4 w-4" />
            </button>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Individu B</label>
              <select
                value={personB}
                onChange={(e) => setPersonB(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-base text-slate-900 outline-none focus:border-indigo-500 md:min-h-0 md:text-xs"
              >
                {persons.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCalculate}
            disabled={loading || !personA || !personB}
            className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" />
            {loading ? 'Menghitung...' : 'Cek Hubungan'}
          </button>

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </div>
          )}

          {result && (
            <div className="space-y-3 rounded-xl border border-indigo-100 bg-indigo-50/70 p-4">
              <div className="flex items-center justify-between">
                <span className="rounded-full bg-indigo-600 px-3 py-1 text-xs font-bold text-white">
                  {result.label}
                </span>
                {result.generation_diff !== null && (
                  <span className="text-[11px] font-medium text-indigo-700">
                    Selisih Generasi: {result.generation_diff > 0 ? `+${result.generation_diff}` : result.generation_diff}
                  </span>
                )}
              </div>
              <p className="text-sm font-semibold text-slate-900">{result.sentence}</p>

              {result.path.length > 1 && (
                <div className="space-y-1 border-t border-indigo-200/70 pt-2.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-indigo-700">
                    Jalur Kekerabatan (Disorot di Bagan)
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    {result.path.map((step, idx) => (
                      <span key={`${step.id}-${idx}`} className="inline-flex items-center gap-1.5">
                        {step.step_from_prev && (
                          <span className="rounded bg-white px-1.5 py-0.5 text-[10px] text-slate-500">
                            {step.step_from_prev}
                          </span>
                        )}
                        <span className="rounded-md bg-white px-2 py-0.5 font-semibold text-slate-800 shadow-xs">
                          {step.full_name}
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
