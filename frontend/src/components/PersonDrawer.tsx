import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Baby,
  CheckCircle2,
  Crosshair,
  Eye,
  Heart,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  ChildRelationType,
  DeleteImpactResponse,
  DrawerMode,
  Gender,
  GraphResponse,
  Person,
  UnionStatus,
} from '../types/family';
import { parseNIK } from '../utils/nik';
import { api, CreatePersonPayload, UpdatePersonPayload } from '../services/api';

interface PersonDrawerProps {
  isOpen: boolean;
  mode: DrawerMode;
  readOnly?: boolean;
  selectedPerson: Person | null;
  graph: GraphResponse | null;
  focusPersonId: string | null;
  onClose: () => void;
  onChangeMode: (mode: DrawerMode) => void;
  onSetFocusPerson: (personId: string | null) => void;
  onMutated: (selectPersonId?: string, actionLabel?: string) => Promise<void>;
}

export function PersonDrawer({
  isOpen,
  mode,
  readOnly = false,
  selectedPerson,
  graph,
  focusPersonId,
  onClose,
  onChangeMode,
  onSetFocusPerson,
  onMutated,
}: PersonDrawerProps) {
  const [fullName, setFullName] = useState('');
  const [nickname, setNickname] = useState('');
  const [gender, setGender] = useState<Gender>('MALE');
  const [birthDate, setBirthDate] = useState('');
  const [deathDate, setDeathDate] = useState('');
  const [isAlive, setIsAlive] = useState(true);
  const [nikInput, setNikInput] = useState('');
  const [notes, setNotes] = useState('');
  const [unionStatus, setUnionStatus] = useState<UnionStatus>('MARRIED');
  const [marriageDate, setMarriageDate] = useState('');
  const [selectedUnionId, setSelectedUnionId] = useState<string>('');
  const [childRelationType, setChildRelationType] = useState<ChildRelationType>('BIOLOGICAL');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteImpact, setDeleteImpact] = useState<DeleteImpactResponse | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const personUnions = useMemo(() => {
    if (!selectedPerson || !graph) return [];
    return graph.unions.filter(
      (u) => u.partner1_id === selectedPerson.id || u.partner2_id === selectedPerson.id,
    );
  }, [graph, selectedPerson]);

  const personById = useMemo(() => {
    const map = new Map<string, Person>();
    for (const p of graph?.persons ?? []) map.set(p.id, p);
    return map;
  }, [graph]);

  const selectedPersonId = selectedPerson?.id ?? null;
  const firstUnionId = personUnions[0]?.id ?? '';

  // Reset form only when drawer opens, mode changes, or a different person is selected
  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setConfirmingDelete(false);
    setDeleteImpact(null);

    if (mode === 'DETAIL' && selectedPerson) {
      setFullName(selectedPerson.full_name);
      setNickname(selectedPerson.nickname ?? '');
      setGender(selectedPerson.gender);
      setBirthDate(selectedPerson.birth_date ?? '');
      setDeathDate(selectedPerson.death_date ?? '');
      setIsAlive(selectedPerson.is_alive);
      setNikInput('');
      setNotes(selectedPerson.notes ?? '');
    } else {
      setFullName('');
      setNickname('');
      // Smart default gender for partner (opposite of selected person)
      if (mode === 'ADD_PARTNER' && selectedPerson) {
        setGender(selectedPerson.gender === 'MALE' ? 'FEMALE' : 'MALE');
      } else {
        setGender('MALE');
      }
      setBirthDate('');
      setDeathDate('');
      setIsAlive(true);
      setNikInput('');
      setNotes('');
      setUnionStatus('MARRIED');
      setMarriageDate('');
      setChildRelationType('BIOLOGICAL');
      setSelectedUnionId(firstUnionId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, mode, selectedPersonId, firstUnionId]);

  // Real-time NIK Auto-Fill when 16 digits entered
  const nikParseState = useMemo(() => {
    const trimmed = nikInput.trim();
    if (trimmed.length === 0) return null;
    if (trimmed.length < 16) {
      return { status: 'incomplete' as const, remaining: 16 - trimmed.length };
    }
    const parsed = parseNIK(trimmed);
    if (parsed.valid) {
      return { status: 'valid' as const, parsed };
    }
    return { status: 'invalid' as const, error: parsed.error };
  }, [nikInput]);

  useEffect(() => {
    if (nikParseState?.status === 'valid') {
      setGender(nikParseState.parsed.gender);
      setBirthDate(nikParseState.parsed.birthDate);
    }
  }, [nikParseState]);

  if (!isOpen || !graph) return null;

  const isAddMode = mode !== 'DETAIL';

  const modeTitle: Record<DrawerMode, string> = {
    DETAIL: 'Detail Anggota Keluarga',
    ADD_PARTNER: `Tambah Pasangan untuk ${selectedPerson?.full_name ?? ''}`,
    ADD_CHILD: `Tambah Anak untuk ${selectedPerson?.full_name ?? ''}`,
    ADD_PARENT: `Tambah Orang Tua untuk ${selectedPerson?.full_name ?? ''}`,
    ADD_ROOT: 'Tambah Anggota Pertama',
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!fullName.trim()) {
      setError('Nama lengkap wajib diisi.');
      return;
    }

    if (nikInput.trim().length > 0) {
      const check = parseNIK(nikInput);
      if (!check.valid) {
        setError(check.error);
        return;
      }
    }

    setSubmitting(true);
    try {
      if (mode === 'DETAIL' && selectedPerson) {
        const payload: UpdatePersonPayload = {
          full_name: fullName.trim(),
          nickname: nickname.trim() || null,
          gender,
          birth_date: birthDate || null,
          death_date: isAlive ? null : deathDate || null,
          is_alive: isAlive,
          notes: notes.trim() || null,
          ...(nikInput.trim() ? { nik: nikInput.trim() } : {}),
        };
        await api.updatePerson(selectedPerson.id, payload);
        await onMutated(selectedPerson.id, `memperbarui data ${fullName.trim()}`);
      } else {
        const payload: CreatePersonPayload = {
          full_name: fullName.trim(),
          nickname: nickname.trim() || null,
          gender,
          birth_date: birthDate || null,
          death_date: isAlive ? null : deathDate || null,
          is_alive: isAlive,
          notes: notes.trim() || null,
          ...(nikInput.trim() ? { nik: nikInput.trim() } : {}),
        };

        if (mode === 'ADD_PARTNER' && selectedPerson) {
          payload.partner_of_person_id = selectedPerson.id;
          payload.union_status = unionStatus;
          payload.marriage_date = marriageDate || null;
        } else if (mode === 'ADD_CHILD' && selectedPerson) {
          if (selectedUnionId) {
            payload.union_id = selectedUnionId;
            payload.link_as = 'CHILD';
          } else {
            payload.child_of_person_id = selectedPerson.id;
          }
          payload.relation_type = childRelationType;
        } else if (mode === 'ADD_PARENT' && selectedPerson) {
          payload.parent_of_person_id = selectedPerson.id;
        }

        const created = await api.createPerson(graph.tree.id, payload);
        onChangeMode('DETAIL');
        await onMutated(created.id, `menambahkan ${fullName.trim()}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan data.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePrepareDelete = async () => {
    if (!selectedPerson) return;
    setError(null);
    try {
      const impact = await api.getDeleteImpact(selectedPerson.id);
      setDeleteImpact(impact);
      setConfirmingDelete(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memeriksa dampak penghapusan.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!selectedPerson) return;
    setSubmitting(true);
    setError(null);
    try {
      await api.deletePerson(selectedPerson.id);
      setConfirmingDelete(false);
      onClose();
      await onMutated(undefined, `menghapus ${selectedPerson.full_name}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus individu.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUnionStatusChange = async (unionId: string, nextStatus: UnionStatus) => {
    setError(null);
    try {
      await api.updateUnion(unionId, { status: nextStatus });
      await onMutated(selectedPerson?.id, 'memperbarui status pernikahan');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui status pernikahan.');
    }
  };

  return (
    <>
      {/* Mobile backdrop for bottom sheet */}
      <div
        onClick={onClose}
        className="fixed inset-0 z-40 bg-slate-900/40 md:hidden"
        aria-hidden="true"
      />
      <aside
        data-testid="person-drawer"
        className="fixed inset-x-0 bottom-0 z-50 flex max-h-[85dvh] w-full flex-col rounded-t-2xl border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] shadow-2xl md:static md:inset-auto md:z-30 md:h-full md:max-h-none md:w-[400px] md:max-w-md md:rounded-none md:border-t-0 md:border-l md:pb-0"
      >
        {/* Mobile bottom-sheet drag handle */}
        <div className="flex justify-center pt-2 md:hidden">
          <span className="h-1 w-10 rounded-full bg-slate-300" />
        </div>

        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
          <div className="flex min-w-0 items-center gap-2">
            {isAddMode && selectedPerson && (
              <button
                type="button"
                onClick={() => onChangeMode('DETAIL')}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 md:min-h-[32px] md:min-w-[32px]"
                title="Kembali ke Detail"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            )}
            <h2 className="truncate text-sm font-bold text-slate-900">{modeTitle[mode]}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 md:min-h-[32px] md:min-w-[32px]"
            aria-label="Tutup Panel"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

      {/* Scrollable Body */}
      <div className="flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 py-4">
        {/* Contextual Quick-Add Bar in DETAIL mode */}
        {mode === 'DETAIL' && selectedPerson && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 p-3 border border-slate-200">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-slate-900">
                  {selectedPerson.full_name}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      selectedPerson.gender === 'MALE'
                        ? 'bg-blue-100 text-blue-700'
                        : 'bg-rose-100 text-rose-700'
                    }`}
                  >
                    {selectedPerson.gender === 'MALE' ? 'Laki-laki' : 'Perempuan'}
                  </span>
                  {!selectedPerson.is_alive && (
                    <span className="rounded-full bg-slate-700 px-2 py-0.5 text-[10px] font-semibold text-white">
                      {selectedPerson.gender === 'MALE' ? 'Almarhum' : 'Almarhumah'}
                    </span>
                  )}
                  {selectedPerson.has_nik && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                      <ShieldCheck className="h-3 w-3" /> NIK ****{selectedPerson.nik_last4}
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  onSetFocusPerson(
                    focusPersonId === selectedPerson.id ? null : selectedPerson.id,
                  )
                }
                className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                  focusPersonId === selectedPerson.id
                    ? 'border-indigo-500 bg-indigo-600 text-white'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                }`}
                title="Jadikan orang ini pusat tata letak bagan"
              >
                <Crosshair className="h-3.5 w-3.5" />
                {focusPersonId === selectedPerson.id ? 'Reset Pusat' : 'Pusatkan'}
              </button>
            </div>

            {/* Quick-Add Buttons */}
            {!readOnly ? (
              <div>
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Tambah Relasi Cepat
                </p>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => onChangeMode('ADD_PARENT')}
                    className="flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-2 py-2.5 text-[11px] font-semibold text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
                  >
                    <Users className="h-4 w-4" />+ Orang Tua
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeMode('ADD_PARTNER')}
                    className="flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-2 py-2.5 text-[11px] font-semibold text-slate-700 transition hover:border-teal-300 hover:bg-teal-50 hover:text-teal-700"
                  >
                    <Heart className="h-4 w-4" />+ Pasangan
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeMode('ADD_CHILD')}
                    className="flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-2 py-2.5 text-[11px] font-semibold text-slate-700 transition hover:border-amber-300 hover:bg-amber-50 hover:text-amber-700"
                  >
                    <Baby className="h-4 w-4" />+ Anak
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
                <Eye className="h-4 w-4 shrink-0" />
                Mode Lihat Saja (Link-Only) — perubahan data dinonaktifkan.
              </div>
            )}

            {/* Unions / Marriages Management */}
            {personUnions.length > 0 && (
              <div>
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Relasi Pernikahan ({personUnions.length})
                </p>
                <div className="space-y-2">
                  {personUnions.map((u) => {
                    const otherId =
                      u.partner1_id === selectedPerson.id ? u.partner2_id : u.partner1_id;
                    const partner = otherId ? personById.get(otherId) : null;
                    return (
                      <div
                        key={u.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-slate-800">
                            {partner ? partner.full_name : 'Pasangan belum diisi'}
                          </p>
                          {u.marriage_date && (
                            <p className="text-[10px] text-slate-500">
                              Menikah: {u.marriage_date}
                            </p>
                          )}
                        </div>
                        {readOnly ? (
                          <span className="rounded-md bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 border border-slate-200">
                            {u.status === 'MARRIED'
                              ? 'Menikah'
                              : u.status === 'DIVORCED'
                                ? 'Cerai'
                                : u.status === 'WIDOWED'
                                  ? 'Wafat'
                                  : 'Tidak Diketahui'}
                          </span>
                        ) : (
                          <select
                            aria-label="Status Pernikahan"
                            value={u.status}
                            onChange={(e) =>
                              handleUnionStatusChange(u.id, e.target.value as UnionStatus)
                            }
                            className="min-h-[44px] rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-base font-medium text-slate-700 md:min-h-0 md:px-2 md:py-1 md:text-[11px]"
                          >
                            <option value="MARRIED">Menikah</option>
                            <option value="DIVORCED">Cerai</option>
                            <option value="WIDOWED">Ditinggal Wafat</option>
                            <option value="UNKNOWN">Tidak Diketahui</option>
                          </select>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Error banner */}
        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </div>
        )}

        {/* Read-Only Biodata Summary OR Edit/Quick-Add Form */}
        {readOnly && selectedPerson ? (
          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Informasi Biodata
            </p>
            <dl className="space-y-2">
              <div>
                <dt className="text-[11px] text-slate-500">Nama Lengkap</dt>
                <dd className="font-semibold text-slate-900">{selectedPerson.full_name}</dd>
              </div>
              {selectedPerson.nickname && (
                <div>
                  <dt className="text-[11px] text-slate-500">Nama Panggilan</dt>
                  <dd className="font-semibold text-slate-900">{selectedPerson.nickname}</dd>
                </div>
              )}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <dt className="text-[11px] text-slate-500">Tanggal Lahir</dt>
                  <dd className="font-semibold text-slate-900">
                    {selectedPerson.birth_date ?? '—'}
                  </dd>
                </div>
                {!selectedPerson.is_alive && (
                  <div>
                    <dt className="text-[11px] text-slate-500">Tanggal Wafat</dt>
                    <dd className="font-semibold text-slate-900">
                      {selectedPerson.death_date ?? '—'}
                    </dd>
                  </div>
                )}
              </div>
              {selectedPerson.notes && (
                <div>
                  <dt className="text-[11px] text-slate-500">Catatan</dt>
                  <dd className="whitespace-pre-line text-slate-700">{selectedPerson.notes}</dd>
                </div>
              )}
            </dl>
          </div>
        ) : (
        <form onSubmit={handleSubmit} className="space-y-3.5">
          {mode === 'DETAIL' && (
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Edit Biodata
            </p>
          )}

          {/* Extra Context Fields for ADD_PARTNER / ADD_CHILD */}
          {mode === 'ADD_PARTNER' && (
            <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-teal-200 bg-teal-50/60 p-3">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-teal-900">
                  Status Pernikahan
                </label>
                <select
                  value={unionStatus}
                  onChange={(e) => setUnionStatus(e.target.value as UnionStatus)}
                  className="w-full rounded-lg border border-teal-200 bg-white px-2.5 py-2 text-base outline-none focus:border-teal-500 md:py-1.5 md:text-xs"
                >
                  <option value="MARRIED">Menikah (Solid)</option>
                  <option value="DIVORCED">Cerai (Putus-putus)</option>
                  <option value="WIDOWED">Wafat</option>
                  <option value="UNKNOWN">Tidak Diketahui</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-teal-900">
                  Tanggal Menikah
                </label>
                <input
                  type="date"
                  value={marriageDate}
                  onChange={(e) => setMarriageDate(e.target.value)}
                  className="w-full rounded-lg border border-teal-200 bg-white px-2.5 py-2 text-base outline-none focus:border-teal-500 md:py-1.5 md:text-xs"
                />
              </div>
            </div>
          )}

          {mode === 'ADD_CHILD' && (
            <div className="space-y-2.5 rounded-xl border border-amber-200 bg-amber-50/60 p-3">
              {personUnions.length > 0 && (
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-amber-900">
                    Pasangan Orang Tua (Union)
                  </label>
                  <select
                    value={selectedUnionId}
                    onChange={(e) => setSelectedUnionId(e.target.value)}
                    className="w-full rounded-lg border border-amber-200 bg-white px-2.5 py-2 text-base outline-none focus:border-amber-500 md:py-1.5 md:text-xs"
                  >
                    {personUnions.map((u) => {
                      const otherId =
                        u.partner1_id === selectedPerson?.id ? u.partner2_id : u.partner1_id;
                      const other = otherId ? personById.get(otherId) : null;
                      return (
                        <option key={u.id} value={u.id}>
                          {selectedPerson?.full_name} &amp;{' '}
                          {other ? other.full_name : '(Orang Tua Tunggal)'} [{u.status}]
                        </option>
                      );
                    })}
                  </select>
                </div>
              )}
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-amber-900">
                  Hubungan Anak
                </label>
                <select
                  value={childRelationType}
                  onChange={(e) => setChildRelationType(e.target.value as ChildRelationType)}
                  className="w-full rounded-lg border border-amber-200 bg-white px-2.5 py-2 text-base outline-none focus:border-amber-500 md:py-1.5 md:text-xs"
                >
                  <option value="BIOLOGICAL">Anak Kandung</option>
                  <option value="ADOPTED">Anak Angkat</option>
                  <option value="STEP">Anak Tiri</option>
                </select>
              </div>
            </div>
          )}

          {/* Smart NIK Auto-Fill Input */}
          <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-3">
            <label className="mb-1 flex items-center justify-between text-xs font-semibold text-indigo-950">
              <span>NIK (Opsional — Auto-Fill Tgl Lahir &amp; Gender)</span>
              <span className="text-[10px] font-normal text-indigo-600">Dienkripsi HMAC</span>
            </label>
            <input
              type="text"
              inputMode="numeric"
              maxLength={16}
              value={nikInput}
              onChange={(e) => setNikInput(e.target.value.replace(/\D/g, '').slice(0, 16))}
              placeholder={
                mode === 'DETAIL' && selectedPerson?.has_nik
                  ? `Tersimpan: ****${selectedPerson.nik_last4} (isi 16 digit untuk ubah)`
                  : 'Masukkan 16 digit NIK...'
              }
              className="w-full rounded-lg border border-indigo-200 bg-white px-3 py-2 font-mono text-base tracking-wider text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 md:text-xs"
            />
            {nikParseState?.status === 'incomplete' && (
              <p className="mt-1 text-[11px] text-slate-500">
                Kurang {nikParseState.remaining} digit lagi untuk ekstraksi otomatis.
              </p>
            )}
            {nikParseState?.status === 'valid' && (
              <p className="mt-1.5 flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Auto-fill aktif: {nikParseState.parsed.gender === 'MALE' ? 'Laki-laki' : 'Perempuan'}
                , Lahir {nikParseState.parsed.birthDate}
              </p>
            )}
            {nikParseState?.status === 'invalid' && (
              <p className="mt-1 text-[11px] font-medium text-rose-600">{nikParseState.error}</p>
            )}
          </div>

          {/* Full Name */}
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Nama Lengkap <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Contoh: Budi Santoso"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-base text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 md:text-xs"
            />
          </div>

          {/* Nickname */}
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Nama Panggilan
            </label>
            <input
              type="text"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="Contoh: Mas Budi"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-base text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 md:text-xs"
            />
          </div>

          {/* Gender */}
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Jenis Kelamin
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setGender('MALE')}
                className={`min-h-[44px] rounded-lg border px-3 py-2 text-xs font-semibold transition md:min-h-[36px] ${
                  gender === 'MALE'
                    ? 'border-blue-500 bg-blue-50 text-blue-700'
                    : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                Laki-laki
              </button>
              <button
                type="button"
                onClick={() => setGender('FEMALE')}
                className={`min-h-[44px] rounded-lg border px-3 py-2 text-xs font-semibold transition md:min-h-[36px] ${
                  gender === 'FEMALE'
                    ? 'border-rose-500 bg-rose-50 text-rose-700'
                    : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                Perempuan
              </button>
            </div>
          </div>

          {/* Birth Date & Alive Status */}
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Tanggal Lahir
              </label>
              <input
                type="date"
                value={birthDate}
                onChange={(e) => setBirthDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-base text-slate-900 outline-none focus:border-indigo-500 md:text-xs"
              />
            </div>

            <div className="flex flex-col justify-end">
              <label className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 md:min-h-[36px]">
                <input
                  type="checkbox"
                  checked={!isAlive}
                  onChange={(e) => setIsAlive(!e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
                />
                Almarhum/ah
              </label>
            </div>
          </div>

          {/* Death Date */}
          {!isAlive && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Tanggal Wafat
              </label>
              <input
                type="date"
                value={deathDate}
                onChange={(e) => setDeathDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-base text-slate-900 outline-none focus:border-indigo-500 md:text-xs"
              />
            </div>
          )}

          {/* Notes */}
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Catatan</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Domisili, profesi, atau catatan keluarga..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-base text-slate-900 outline-none focus:border-indigo-500 md:text-xs"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-50"
          >
            <UserPlus className="h-4 w-4" />
            {submitting
              ? 'Menyimpan...'
              : mode === 'DETAIL'
                ? 'Simpan Perubahan'
                : 'Simpan & Tata Ulang Bagan'}
          </button>
        </form>
        )}

        {/* Delete Person Section (DETAIL mode only, editable only) */}
        {!readOnly && mode === 'DETAIL' && selectedPerson && (
          <div className="border-t border-slate-200 pt-4">
            {!confirmingDelete ? (
              <button
                type="button"
                onClick={handlePrepareDelete}
                className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Hapus Anggota
              </button>
            ) : (
              <div className="space-y-2.5 rounded-xl border border-rose-300 bg-rose-50 p-3">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <div className="text-xs text-rose-900">
                    <p className="font-bold">Konfirmasi Hapus {selectedPerson.full_name}</p>
                    <p className="mt-1">
                      {deleteImpact?.warning ??
                        `Yakin ingin menghapus ${selectedPerson.full_name}? Data biodata dan relasi yang terhubung dengannya akan ikut terdampak.`}
                    </p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(false)}
                    className="min-h-[44px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmDelete}
                    disabled={submitting}
                    className="min-h-[44px] flex-1 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                  >
                    Ya, Hapus
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
    </>
  );
}
