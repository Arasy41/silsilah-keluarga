import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Baby,
  CheckCircle2,
  Crosshair,
  Eye,
  Heart,
  Link2,
  Search,
  ShieldCheck,
  Trash2,
  Unlink,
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
  Union,
  UnionStatus,
} from '../types/family';
import { parseNIK } from '../utils/nik';
import {
  api,
  CreatePersonPayload,
  LinkRelationPayload,
  UpdatePersonPayload,
} from '../services/api';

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
  onSavePerson: (personId: string, payload: UpdatePersonPayload) => Promise<void>;
  onCreatePerson: (treeId: string, payload: CreatePersonPayload) => Promise<void>;
  onDeletePerson: (person: Person) => Promise<void>;
  onUpdateUnionStatus: (unionId: string, nextStatus: UnionStatus) => Promise<void>;
  onLinkRelation: (treeId: string, payload: LinkRelationPayload) => Promise<void>;
  onUnlinkParent: (unionId: string, childId: string) => Promise<void>;
  onUnlinkPartner: (unionId: string, personId: string) => Promise<void>;
  onSelectPerson: (personId: string) => void;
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
  onSavePerson,
  onCreatePerson,
  onDeletePerson,
  onUpdateUnionStatus,
  onLinkRelation,
  onUnlinkParent,
  onUnlinkPartner,
  onSelectPerson,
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

  const [addSource, setAddSource] = useState<'NEW' | 'EXISTING'>('NEW');
  const [existingSearch, setExistingSearch] = useState('');
  const [selectedTargetId, setSelectedTargetId] = useState('');
  const [targetUnionIdForLink, setTargetUnionIdForLink] = useState('');
  const [replaceExistingParents, setReplaceExistingParents] = useState(false);
  const [confirmUnlinkUnionId, setConfirmUnlinkUnionId] = useState<string | null>(null);
  const [confirmUnlinkParentId, setConfirmUnlinkParentId] = useState<string | null>(null);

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

  const unionsById = useMemo(() => {
    const map = new Map<string, Union>();
    for (const u of graph?.unions ?? []) map.set(u.id, u);
    return map;
  }, [graph]);

  const selectedPersonParentLinks = useMemo(() => {
    if (!selectedPerson || !graph) return [];
    return graph.union_children.filter((uc) => uc.child_id === selectedPerson.id);
  }, [graph, selectedPerson]);

  const connectedPersonIds = useMemo(() => {
    const set = new Set<string>();
    if (!graph) return set;
    for (const u of graph.unions) {
      if (u.partner1_id) set.add(u.partner1_id);
      if (u.partner2_id) set.add(u.partner2_id);
    }
    for (const uc of graph.union_children) {
      set.add(uc.child_id);
    }
    return set;
  }, [graph]);

  const openParentUnionForSelected = useMemo(() => {
    for (const uc of selectedPersonParentLinks) {
      const u = unionsById.get(uc.union_id);
      if (u && (!u.partner1_id || !u.partner2_id)) {
        return u;
      }
    }
    return null;
  }, [selectedPersonParentLinks, unionsById]);

  const openPartnerUnionsForSelected = useMemo(
    () => personUnions.filter((u) => !u.partner1_id || !u.partner2_id),
    [personUnions],
  );

  const linkCandidates = useMemo(() => {
    if (!selectedPerson || !graph || mode === 'DETAIL' || mode === 'ADD_ROOT') return [];

    const parentsByChild = new Map<string, string[]>();
    const childrenByParent = new Map<string, string[]>();
    for (const uc of graph.union_children) {
      const u = unionsById.get(uc.union_id);
      if (!u) continue;
      const pList = parentsByChild.get(uc.child_id) ?? [];
      if (u.partner1_id) {
        pList.push(u.partner1_id);
        const cList = childrenByParent.get(u.partner1_id) ?? [];
        cList.push(uc.child_id);
        childrenByParent.set(u.partner1_id, cList);
      }
      if (u.partner2_id) {
        pList.push(u.partner2_id);
        const cList = childrenByParent.get(u.partner2_id) ?? [];
        cList.push(uc.child_id);
        childrenByParent.set(u.partner2_id, cList);
      }
      parentsByChild.set(uc.child_id, pList);
    }

    const collectReachable = (startId: string, adjacency: Map<string, string[]>) => {
      const visited = new Set<string>();
      const queue = [startId];
      while (queue.length > 0) {
        const curr = queue.shift()!;
        for (const next of adjacency.get(curr) ?? []) {
          if (!visited.has(next)) {
            visited.add(next);
            queue.push(next);
          }
        }
      }
      return visited;
    };

    const existingPartners = new Set<string>();
    for (const u of personUnions) {
      if (u.partner1_id && u.partner1_id !== selectedPerson.id) existingPartners.add(u.partner1_id);
      if (u.partner2_id && u.partner2_id !== selectedPerson.id) existingPartners.add(u.partner2_id);
    }

    const ancestorsOfSelected = collectReachable(selectedPerson.id, parentsByChild);
    const descendantsOfSelected = collectReachable(selectedPerson.id, childrenByParent);
    const currentParents = new Set(parentsByChild.get(selectedPerson.id) ?? []);
    const childrenInChosenUnion = new Set(
      graph.union_children
        .filter((uc) =>
          selectedUnionId
            ? uc.union_id === selectedUnionId
            : personUnions.some((u) => u.id === uc.union_id),
        )
        .map((uc) => uc.child_id),
    );

    return graph.persons
      .filter((p) => {
        if (p.id === selectedPerson.id) return false;
        if (mode === 'ADD_PARTNER') return !existingPartners.has(p.id);
        if (mode === 'ADD_CHILD') {
          return !ancestorsOfSelected.has(p.id) && !childrenInChosenUnion.has(p.id);
        }
        if (mode === 'ADD_PARENT') {
          return !descendantsOfSelected.has(p.id) && !currentParents.has(p.id);
        }
        return false;
      })
      .sort((a, b) => {
        const aOrphan = !connectedPersonIds.has(a.id);
        const bOrphan = !connectedPersonIds.has(b.id);
        if (aOrphan !== bOrphan) return aOrphan ? -1 : 1;
        return a.full_name.localeCompare(b.full_name, 'id');
      });
  }, [
    selectedPerson,
    graph,
    mode,
    unionsById,
    personUnions,
    selectedUnionId,
    connectedPersonIds,
  ]);

  const filteredCandidates = useMemo(() => {
    const q = existingSearch.trim().toLowerCase();
    if (!q) return linkCandidates;
    return linkCandidates.filter(
      (p) =>
        p.full_name.toLowerCase().includes(q) ||
        (p.nickname && p.nickname.toLowerCase().includes(q)),
    );
  }, [linkCandidates, existingSearch]);

  const selectedCandidateUnions = useMemo(() => {
    if (!selectedTargetId || !graph) return [];
    return graph.unions.filter(
      (u) => u.partner1_id === selectedTargetId || u.partner2_id === selectedTargetId,
    );
  }, [graph, selectedTargetId]);

  const selectedCandidateHasParents = useMemo(() => {
    if (!selectedTargetId || !graph) return false;
    return graph.union_children.some((uc) => uc.child_id === selectedTargetId);
  }, [graph, selectedTargetId]);

  const selectedPersonId = selectedPerson?.id ?? null;
  const firstUnionId = personUnions[0]?.id ?? '';

  // Reset form only when drawer opens, mode changes, or a different person is selected
  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setConfirmingDelete(false);
    setDeleteImpact(null);
    setConfirmUnlinkUnionId(null);
    setConfirmUnlinkParentId(null);
    setAddSource('NEW');
    setExistingSearch('');
    setSelectedTargetId('');
    setTargetUnionIdForLink('');
    setReplaceExistingParents(false);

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

  const handleSelectTargetCandidate = (candidateId: string) => {
    setSelectedTargetId(candidateId);
    setError(null);
    if (mode === 'ADD_CHILD' && graph) {
      setReplaceExistingParents(graph.union_children.some((uc) => uc.child_id === candidateId));
    } else if (mode === 'ADD_PARENT' && graph) {
      const hasFullParents =
        selectedPersonParentLinks.length > 0 && !openParentUnionForSelected;
      setReplaceExistingParents(hasFullParents);
      if (!openParentUnionForSelected) {
        const candUnions = graph.unions.filter(
          (u) => u.partner1_id === candidateId || u.partner2_id === candidateId,
        );
        setTargetUnionIdForLink(candUnions[0]?.id ?? '');
      } else {
        setTargetUnionIdForLink('');
      }
    } else if (mode === 'ADD_PARTNER') {
      setTargetUnionIdForLink(openPartnerUnionsForSelected[0]?.id ?? '');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (
      addSource === 'EXISTING' &&
      selectedPerson &&
      (mode === 'ADD_PARTNER' || mode === 'ADD_CHILD' || mode === 'ADD_PARENT')
    ) {
      if (!selectedTargetId) {
        setError('Pilih salah satu anggota keluarga terlebih dahulu.');
        return;
      }
      setSubmitting(true);
      try {
        const relation =
          mode === 'ADD_PARTNER' ? 'PARTNER' : mode === 'ADD_CHILD' ? 'CHILD' : 'PARENT';
        await onLinkRelation(graph.tree.id, {
          source_person_id: selectedPerson.id,
          target_person_id: selectedTargetId,
          relation,
          ...(mode === 'ADD_PARTNER'
            ? {
                union_id: targetUnionIdForLink || undefined,
                union_status: unionStatus,
                marriage_date: marriageDate || null,
              }
            : {}),
          ...(mode === 'ADD_CHILD'
            ? {
                union_id: selectedUnionId || undefined,
                relation_type: childRelationType,
                replace_existing_parents: replaceExistingParents,
              }
            : {}),
          ...(mode === 'ADD_PARENT'
            ? {
                union_id: !openParentUnionForSelected ? targetUnionIdForLink || undefined : undefined,
                relation_type: childRelationType,
                replace_existing_parents: replaceExistingParents,
              }
            : {}),
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Gagal menghubungkan anggota.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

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
        await onSavePerson(selectedPerson.id, payload);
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

        await onCreatePerson(graph.tree.id, payload);
        onChangeMode('DETAIL');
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
    setConfirmingDelete(false);
    onClose();
    await onDeletePerson(selectedPerson);
  };

  const handleUnionStatusChange = async (unionId: string, nextStatus: UnionStatus) => {
    setError(null);
    try {
      await onUpdateUnionStatus(unionId, nextStatus);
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
                    const isConfirming = confirmUnlinkUnionId === u.id;
                    return (
                      <div
                        key={u.id}
                        className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            {partner ? (
                              <button
                                type="button"
                                onClick={() => onSelectPerson(partner.id)}
                                className="truncate text-left font-semibold text-slate-800 hover:text-indigo-600 hover:underline"
                              >
                                {partner.full_name}
                              </button>
                            ) : (
                              <p className="truncate font-semibold text-slate-500">
                                Pasangan belum diisi
                              </p>
                            )}
                            {u.marriage_date && (
                              <p className="text-[10px] text-slate-500">
                                Menikah: {u.marriage_date}
                              </p>
                            )}
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            {readOnly ? (
                              <span className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600">
                                {u.status === 'MARRIED'
                                  ? 'Menikah'
                                  : u.status === 'DIVORCED'
                                    ? 'Cerai'
                                    : u.status === 'WIDOWED'
                                      ? 'Wafat'
                                      : 'Tidak Diketahui'}
                              </span>
                            ) : (
                              <>
                                <select
                                  aria-label="Status Pernikahan"
                                  value={u.status}
                                  onChange={(e) =>
                                    handleUnionStatusChange(u.id, e.target.value as UnionStatus)
                                  }
                                  className="min-h-[40px] rounded-md border border-slate-300 bg-white px-2 py-1 text-base font-medium text-slate-700 md:min-h-0 md:text-[11px]"
                                >
                                  <option value="MARRIED">Menikah</option>
                                  <option value="DIVORCED">Cerai</option>
                                  <option value="WIDOWED">Ditinggal Wafat</option>
                                  <option value="UNKNOWN">Tidak Diketahui</option>
                                </select>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setConfirmUnlinkUnionId(isConfirming ? null : u.id)
                                  }
                                  className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 md:min-h-[28px] md:min-w-[28px]"
                                  title="Lepas relasi pernikahan"
                                  aria-label="Lepas relasi pernikahan"
                                >
                                  <Unlink className="h-3.5 w-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                        {isConfirming && !readOnly && (
                          <div className="mt-2 flex items-center justify-between gap-2 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-800">
                            <span>Lepas pasangan ini?</span>
                            <div className="flex gap-1.5">
                              <button
                                type="button"
                                onClick={() => setConfirmUnlinkUnionId(null)}
                                className="rounded bg-white px-2 py-1 font-semibold text-slate-600 border border-slate-200"
                              >
                                Batal
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  setConfirmUnlinkUnionId(null);
                                  await onUnlinkPartner(u.id, selectedPerson.id);
                                }}
                                className="rounded bg-rose-600 px-2 py-1 font-semibold text-white"
                              >
                                Lepas
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Connected Parents Management */}
            {selectedPersonParentLinks.length > 0 && (
              <div>
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Orang Tua Terhubung
                </p>
                <div className="space-y-1.5">
                  {selectedPersonParentLinks.map((uc) => {
                    const u = unionsById.get(uc.union_id);
                    const p1 = u?.partner1_id ? personById.get(u.partner1_id) : null;
                    const p2 = u?.partner2_id ? personById.get(u.partner2_id) : null;
                    const isConfirming = confirmUnlinkParentId === uc.union_id;
                    return (
                      <div
                        key={uc.id}
                        className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 flex-wrap items-center gap-1 font-semibold text-slate-800">
                            {p1 && (
                              <button
                                type="button"
                                onClick={() => onSelectPerson(p1.id)}
                                className="truncate hover:text-indigo-600 hover:underline"
                              >
                                {p1.full_name}
                              </button>
                            )}
                            {p1 && p2 && <span className="text-slate-400">&amp;</span>}
                            {p2 && (
                              <button
                                type="button"
                                onClick={() => onSelectPerson(p2.id)}
                                className="truncate hover:text-indigo-600 hover:underline"
                              >
                                {p2.full_name}
                              </button>
                            )}
                            {!p1 && !p2 && <span className="text-slate-400">Orang Tua</span>}
                          </div>
                          {!readOnly && (
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmUnlinkParentId(isConfirming ? null : uc.union_id)
                              }
                              className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 md:min-h-0"
                              title="Lepas hubungan orang tua ini agar bisa dipindah"
                            >
                              <Unlink className="h-3 w-3" /> Lepas
                            </button>
                          )}
                        </div>
                        {isConfirming && !readOnly && (
                          <div className="mt-2 flex items-center justify-between gap-2 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-800">
                            <span>Lepas dari orang tua ini?</span>
                            <div className="flex gap-1.5">
                              <button
                                type="button"
                                onClick={() => setConfirmUnlinkParentId(null)}
                                className="rounded border border-slate-200 bg-white px-2 py-1 font-semibold text-slate-600"
                              >
                                Batal
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  setConfirmUnlinkParentId(null);
                                  await onUnlinkParent(uc.union_id, selectedPerson.id);
                                }}
                                className="rounded bg-rose-600 px-2 py-1 font-semibold text-white"
                              >
                                Ya, Lepas
                              </button>
                            </div>
                          </div>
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

          {/* Switch between Create New vs Link Existing Person */}
          {(mode === 'ADD_PARTNER' || mode === 'ADD_CHILD' || mode === 'ADD_PARENT') && (
            <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setAddSource('NEW');
                  setError(null);
                }}
                className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold transition md:min-h-[34px] ${
                  addSource === 'NEW'
                    ? 'bg-white text-indigo-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <UserPlus className="h-3.5 w-3.5" />
                Buat Baru
              </button>
              <button
                type="button"
                disabled={linkCandidates.length === 0}
                onClick={() => {
                  setAddSource('EXISTING');
                  setError(null);
                }}
                className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold transition md:min-h-[34px] disabled:cursor-not-allowed disabled:opacity-45 ${
                  addSource === 'EXISTING'
                    ? 'bg-white text-indigo-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Link2 className="h-3.5 w-3.5" />
                Pilih yang Ada ({linkCandidates.length})
              </button>
            </div>
          )}

          {/* Extra Context Fields for ADD_PARTNER / ADD_CHILD / ADD_PARENT */}
          {mode === 'ADD_PARTNER' && (
            <div className="space-y-2.5 rounded-xl border border-teal-200 bg-teal-50/60 p-3">
              {addSource === 'EXISTING' && openPartnerUnionsForSelected.length > 0 && (
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-teal-900">
                    Gabungkan ke Relasi Anak yang Ada?
                  </label>
                  <select
                    value={targetUnionIdForLink}
                    onChange={(e) => setTargetUnionIdForLink(e.target.value)}
                    className="w-full rounded-lg border border-teal-200 bg-white px-2.5 py-2 text-base outline-none focus:border-teal-500 md:py-1.5 md:text-xs"
                  >
                    {openPartnerUnionsForSelected.map((u) => {
                      const childCount = graph.union_children.filter(
                        (uc) => uc.union_id === u.id,
                      ).length;
                      return (
                        <option key={u.id} value={u.id}>
                          Isi pasangan kosong ({childCount} anak sudah terhubung)
                        </option>
                      );
                    })}
                    <option value="">Buat relasi pasangan baru (terpisah)</option>
                  </select>
                </div>
              )}
              <div className="grid grid-cols-2 gap-2.5">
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

          {addSource === 'EXISTING' &&
          (mode === 'ADD_PARTNER' || mode === 'ADD_CHILD' || mode === 'ADD_PARENT') ? (
            <div className="space-y-3">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Pilih Anggota dari Pohon Ini
                </label>
                <div className="relative mb-2">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={existingSearch}
                    onChange={(e) => setExistingSearch(e.target.value)}
                    placeholder="Cari nama atau panggilan..."
                    className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-base text-slate-900 outline-none focus:border-indigo-500 md:py-1.5 md:text-xs"
                  />
                </div>
                <div className="max-h-56 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50/70 p-2">
                  {filteredCandidates.length === 0 ? (
                    <p className="py-4 text-center text-xs text-slate-500">
                      Tidak ada anggota yang cocok.
                    </p>
                  ) : (
                    filteredCandidates.map((cand) => {
                      const isSelected = selectedTargetId === cand.id;
                      const isUnconnected = !connectedPersonIds.has(cand.id);
                      const birthYear = cand.birth_date ? cand.birth_date.slice(0, 4) : null;
                      return (
                        <button
                          key={cand.id}
                          type="button"
                          onClick={() => handleSelectTargetCandidate(cand.id)}
                          className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left transition ${
                            isSelected
                              ? 'border-indigo-500 bg-indigo-50 ring-1 ring-indigo-500'
                              : 'border-slate-200 bg-white hover:border-indigo-300'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-slate-900">
                              {cand.full_name}
                              {cand.nickname ? (
                                <span className="ml-1 font-normal text-slate-500">
                                  ({cand.nickname})
                                </span>
                              ) : null}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {cand.gender === 'MALE' ? 'Laki-laki' : 'Perempuan'}
                              {birthYear ? ` • Lahir ${birthYear}` : ''}
                            </p>
                          </div>
                          {isUnconnected ? (
                            <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                              Belum terhubung
                            </span>
                          ) : (
                            <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                              Sudah berelasi
                            </span>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {mode === 'ADD_CHILD' && selectedTargetId && selectedCandidateHasParents && (
                <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
                  <input
                    type="checkbox"
                    checked={replaceExistingParents}
                    onChange={(e) => setReplaceExistingParents(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 rounded border-amber-400 text-indigo-600"
                  />
                  <span>
                    Anggota ini sudah punya orang tua. Centang untuk{' '}
                    <strong>memindahkan</strong> dari orang tua sebelumnya ke relasi ini.
                  </span>
                </label>
              )}

              {mode === 'ADD_PARENT' && selectedTargetId && (
                <div className="space-y-2.5 rounded-xl border border-indigo-200 bg-indigo-50/60 p-3">
                  {openParentUnionForSelected ? (
                    <p className="text-xs text-indigo-900">
                      Akan langsung dipasangkan sebagai orang tua kedua bersama{' '}
                      <strong>
                        {personById.get(
                          openParentUnionForSelected.partner1_id ??
                            openParentUnionForSelected.partner2_id ??
                            '',
                        )?.full_name ?? 'orang tua yang ada'}
                      </strong>
                      .
                    </p>
                  ) : (
                    <>
                      {selectedCandidateUnions.length > 0 && (
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-indigo-900">
                            Pasangan Orang Tua
                          </label>
                          <select
                            value={targetUnionIdForLink}
                            onChange={(e) => setTargetUnionIdForLink(e.target.value)}
                            className="w-full rounded-lg border border-indigo-200 bg-white px-2.5 py-2 text-base outline-none focus:border-indigo-500 md:py-1.5 md:text-xs"
                          >
                            {selectedCandidateUnions.map((u) => {
                              const otherId =
                                u.partner1_id === selectedTargetId ? u.partner2_id : u.partner1_id;
                              const other = otherId ? personById.get(otherId) : null;
                              const cand = personById.get(selectedTargetId);
                              return (
                                <option key={u.id} value={u.id}>
                                  {cand?.full_name} &amp;{' '}
                                  {other ? other.full_name : '(Orang Tua Tunggal)'}
                                </option>
                              );
                            })}
                            <option value="">Hanya orang tua terpilih saja (terpisah)</option>
                          </select>
                        </div>
                      )}
                      {selectedPersonParentLinks.length > 0 && (
                        <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-900">
                          <input
                            type="checkbox"
                            checked={replaceExistingParents}
                            onChange={(e) => setReplaceExistingParents(e.target.checked)}
                            className="mt-0.5 h-4 w-4 shrink-0 rounded border-amber-400 text-indigo-600"
                          />
                          <span>
                            {selectedPerson?.full_name} sudah punya orang tua terhubung.{' '}
                            <strong>Pindahkan</strong> dari orang tua lama ke orang tua ini.
                          </span>
                        </label>
                      )}
                    </>
                  )}
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-indigo-900">
                      Hubungan Anak
                    </label>
                    <select
                      value={childRelationType}
                      onChange={(e) => setChildRelationType(e.target.value as ChildRelationType)}
                      className="w-full rounded-lg border border-indigo-200 bg-white px-2.5 py-2 text-base outline-none focus:border-indigo-500 md:py-1.5 md:text-xs"
                    >
                      <option value="BIOLOGICAL">Anak Kandung</option>
                      <option value="ADOPTED">Anak Angkat</option>
                      <option value="STEP">Anak Tiri</option>
                    </select>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || !selectedTargetId}
                className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-50"
              >
                <Link2 className="h-4 w-4" />
                {submitting ? 'Menghubungkan...' : 'Hubungkan & Tata Ulang Bagan'}
              </button>
            </div>
          ) : (
            <>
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
            </>
          )}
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
