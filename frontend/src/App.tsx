import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Background,
  Controls,
  Edge,
  MiniMap,
  NodeMouseHandler,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
} from '@xyflow/react';
import { toPng } from 'html-to-image';
import { KeyRound, Lock, Maximize2, Minus, Plus, RefreshCw, X } from 'lucide-react';
import { api, setApiShareToken } from './services/api';
import {
  dismissSessionBanner,
  getOrCreateOwnerId,
  isSessionBannerDismissed,
  isSessionKeyBackedUp,
  markSessionKeyBackedUp,
  setOwnerId as persistOwnerId,
} from './lib/session';
import {
  CollaboratorPresence,
  DrawerMode,
  FamilyTree,
  GraphResponse,
  TreePrivacy,
} from './types/family';
import {
  AppFlowNode,
  buildFamilyFlowLayout,
  CARD_HEIGHT,
  CARD_WIDTH,
} from './utils/layoutAdapter';
import { useRealtimeTree } from './utils/realtime';
import { PersonNode } from './components/PersonNode';
import { UnionNode } from './components/UnionNode';
import { TopToolbar } from './components/TopToolbar';
import { PersonDrawer } from './components/PersonDrawer';
import { RelationshipModal } from './components/RelationshipModal';
import { CreateTreeModal } from './components/CreateTreeModal';
import { ShareModal } from './components/ShareModal';
import { SessionKeyModal } from './components/SessionKeyModal';
import { TreeSettingsModal } from './components/TreeSettingsModal';
import { EmptyTreeState } from './components/EmptyTreeState';
import { WorkspaceEmptyState } from './components/WorkspaceEmptyState';

const nodeTypes = {
  person: PersonNode,
  union: UnionNode,
};

function extractInitialShareToken(): string | null {
  const pathMatch = window.location.pathname.match(/^\/share\/([^/]+)\/?$/);
  if (pathMatch?.[1]) {
    return decodeURIComponent(pathMatch[1]);
  }
  const params = new URLSearchParams(window.location.search);
  const queryToken = params.get('share');
  return queryToken ? queryToken.trim() : null;
}

function FamilyCanvasApp() {
  const [shareToken] = useState<string | null>(extractInitialShareToken);
  const isShareMode = Boolean(shareToken);

  const [ownerId, setOwnerIdState] = useState<string>(() => getOrCreateOwnerId());
  const [sessionBackedUp, setSessionBackedUp] = useState<boolean>(() => isSessionKeyBackedUp());
  const [bannerDismissed, setBannerDismissed] = useState<boolean>(() => isSessionBannerDismissed());

  const [trees, setTrees] = useState<FamilyTree[]>([]);
  const [activeTreeId, setActiveTreeId] = useState<string | null>(null);
  const [graph, setGraph] = useState<GraphResponse | null>(null);
  const [shareAccessMode, setShareAccessMode] = useState<'VIEW' | 'EDIT'>('EDIT');
  const [loading, setLoading] = useState(true);
  const [loadingDemo, setLoadingDemo] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selectedPersonId, setSelectedPersonId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerMode, setDrawerMode] = useState<DrawerMode>('DETAIL');
  const [focusPersonId, setFocusPersonId] = useState<string | null>(null);
  const [highlightedPersonIds, setHighlightedPersonIds] = useState<Set<string>>(new Set());

  const [relationshipModalOpen, setRelationshipModalOpen] = useState(false);
  const [createTreeModalOpen, setCreateTreeModalOpen] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [sessionModalOpen, setSessionModalOpen] = useState(false);
  const [treeSettingsOpen, setTreeSettingsOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const canvasWrapperRef = useRef<HTMLDivElement | null>(null);
  const reactFlow = useReactFlow();
  const reactFlowRef = useRef(reactFlow);
  reactFlowRef.current = reactFlow;

  const canEdit = !isShareMode || shareAccessMode === 'EDIT';
  const showSessionReminderBanner =
    !isShareMode && trees.length >= 1 && !sessionBackedUp && !bannerDismissed;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 3200);
  }, []);

  const loadTrees = useCallback(async (preferredId?: string) => {
    const list = await api.listTrees();
    setTrees(list);
    if (preferredId && list.some((t) => t.id === preferredId)) {
      setActiveTreeId(preferredId);
    } else if (list.length > 0) {
      setActiveTreeId((prev) => (prev && list.some((t) => t.id === prev) ? prev : list[0].id));
    } else {
      setActiveTreeId(null);
      setGraph(null);
    }
    return list;
  }, []);

  const loadGraph = useCallback(async (treeId: string, shouldFit = false) => {
    setError(null);
    const data = await api.getGraph(treeId);
    setGraph(data);
    if (shouldFit) {
      const pad = typeof window !== 'undefined' && window.innerWidth < 768 ? 0.25 : 0.2;
      setTimeout(() => {
        reactFlowRef.current.fitView({ padding: pad, duration: 400 });
      }, 120);
    }
    return data;
  }, []);

  // Initial load (supports both isolated workspace mode and /share/:token mode without login)
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        setLoading(true);
        if (shareToken) {
          setApiShareToken(shareToken);
          const shared = await api.getShareGraph(shareToken);
          if (!mounted) return;
          setShareAccessMode(shared.access_mode);
          setActiveTreeId(shared.tree.id);
          setGraph({
            tree: shared.tree,
            persons: shared.persons,
            unions: shared.unions,
            union_children: shared.union_children,
          });
          const pad = typeof window !== 'undefined' && window.innerWidth < 768 ? 0.25 : 0.2;
          setTimeout(() => {
            reactFlowRef.current.fitView({ padding: pad, duration: 400 });
          }, 120);
        } else {
          setApiShareToken(null);
          const list = await loadTrees();
          if (mounted && list.length > 0) {
            await loadGraph(list[0].id, true);
          }
        }
      } catch (err) {
        if (mounted) {
          setError(err instanceof Error ? err.message : 'Gagal memuat data silsilah.');
        }
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [shareToken, loadTrees, loadGraph]);

  const handleRemoteGraphUpdate = useCallback(
    async (actorName: string, action: string) => {
      if (!activeTreeId) return;
      try {
        if (shareToken) {
          const shared = await api.getShareGraph(shareToken);
          setShareAccessMode(shared.access_mode);
          setGraph({
            tree: shared.tree,
            persons: shared.persons,
            unions: shared.unions,
            union_children: shared.union_children,
          });
        } else {
          await loadGraph(activeTreeId, false);
        }
        showToast(`${actorName} ${action}.`);
      } catch {
        // Ignore transient background sync error
      }
    },
    [activeTreeId, shareToken, loadGraph, showToast],
  );

  const {
    identity,
    collaborators,
    realtimeConnected,
    updateGuestName,
    broadcastGraphUpdate,
  } = useRealtimeTree({
    treeId: activeTreeId,
    selectedPersonId,
    enabled: !loading && !error && Boolean(graph),
    onRemoteGraphUpdate: handleRemoteGraphUpdate,
  });

  // Lightweight fallback polling when collaborative mode is active
  useEffect(() => {
    if (!activeTreeId || loading || error || !graph) return;
    if (graph.tree.privacy !== 'LINK_EDIT' && !isShareMode) return;

    const timer = setInterval(async () => {
      try {
        let nextGraph: GraphResponse;
        if (shareToken) {
          const latest = await api.getShareGraph(shareToken);
          setShareAccessMode(latest.access_mode);
          nextGraph = {
            tree: latest.tree,
            persons: latest.persons,
            unions: latest.unions,
            union_children: latest.union_children,
          };
        } else {
          nextGraph = await api.getGraph(activeTreeId);
        }
        setGraph((prev) => {
          if (prev && JSON.stringify(prev) === JSON.stringify(nextGraph)) {
            return prev;
          }
          return nextGraph;
        });
      } catch {
        // Ignore polling errors silently
      }
    }, 6000);

    return () => clearInterval(timer);
  }, [activeTreeId, loading, error, graph?.tree.privacy, isShareMode, shareToken]);

  const handleSelectTree = async (treeId: string) => {
    setActiveTreeId(treeId);
    setSelectedPersonId(null);
    setDrawerOpen(false);
    setFocusPersonId(null);
    setHighlightedPersonIds(new Set());
    try {
      setLoading(true);
      await loadGraph(treeId, true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat pohon keluarga.');
    } finally {
      setLoading(false);
    }
  };

  const handleLoadDemoTree = async () => {
    setLoadingDemo(true);
    setError(null);
    try {
      const created = await api.createDemoTree();
      await loadTrees(created.id);
      await loadGraph(created.id, true);
      showToast('Contoh silsilah 3 generasi berhasil dimuat.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat contoh silsilah.');
    } finally {
      setLoadingDemo(false);
    }
  };

  const handleRestoreSession = async (nextOwnerId: string) => {
    const saved = persistOwnerId(nextOwnerId);
    setOwnerIdState(saved);
    setBannerDismissed(false);
    setSelectedPersonId(null);
    setDrawerOpen(false);
    setFocusPersonId(null);
    setHighlightedPersonIds(new Set());

    setLoading(true);
    try {
      const list = await loadTrees();
      if (list.length > 0) {
        await loadGraph(list[0].id, true);
        showToast(`Sesi dipulihkan: ${list.length} silsilah ditemukan.`);
      } else {
        setGraph(null);
        showToast('Sesi dipindahkan. Workspace untuk kunci ini masih kosong.');
      }
    } finally {
      setLoading(false);
    }
  };

  const collaboratorByPersonId = useMemo(() => {
    const map = new Map<string, CollaboratorPresence>();
    for (const c of collaborators) {
      if (c.selectedPersonId && !map.has(c.selectedPersonId)) {
        map.set(c.selectedPersonId, c);
      }
    }
    return map;
  }, [collaborators]);

  const { nodes, edges } = useMemo<{ nodes: AppFlowNode[]; edges: Edge[] }>(() => {
    if (!graph) return { nodes: [], edges: [] };
    return buildFamilyFlowLayout(graph, {
      focusPersonId,
      selectedPersonId,
      highlightedPersonIds,
      collaboratorByPersonId,
    });
  }, [graph, focusPersonId, selectedPersonId, highlightedPersonIds, collaboratorByPersonId]);

  const selectedPerson = useMemo(
    () => graph?.persons.find((p) => p.id === selectedPersonId) ?? null,
    [graph, selectedPersonId],
  );

  const activeTree = useMemo(
    () => graph?.tree ?? trees.find((t) => t.id === activeTreeId) ?? null,
    [graph, trees, activeTreeId],
  );

  const handleNodeClick: NodeMouseHandler<AppFlowNode> = useCallback((_, node) => {
    if (node.type !== 'person') return;
    setSelectedPersonId(node.id);
    setDrawerMode('DETAIL');
    setDrawerOpen(true);
  }, []);

  const panToPerson = useCallback(
    (personId: string) => {
      const targetNode = nodes.find((n) => n.id === personId);
      if (targetNode) {
        reactFlowRef.current.setCenter(
          targetNode.position.x + CARD_WIDTH / 2,
          targetNode.position.y + CARD_HEIGHT / 2,
          { zoom: 1.15, duration: 500 },
        );
      }
      setSelectedPersonId(personId);
      setDrawerMode('DETAIL');
      setDrawerOpen(true);
      setHighlightedPersonIds(new Set([personId]));
    },
    [nodes],
  );

  const handleMutated = useCallback(
    async (nextSelectedPersonId?: string, actionLabel = 'memperbarui bagan') => {
      if (!activeTreeId) return;
      await loadGraph(activeTreeId, true);
      if (!isShareMode) {
        await loadTrees(activeTreeId);
      }
      if (nextSelectedPersonId) {
        setSelectedPersonId(nextSelectedPersonId);
        setDrawerMode('DETAIL');
        setDrawerOpen(true);
      } else {
        setSelectedPersonId(null);
      }
      broadcastGraphUpdate(actionLabel);
      showToast('Bagan silsilah diperbarui dan ditata ulang.');
    },
    [activeTreeId, isShareMode, loadGraph, loadTrees, broadcastGraphUpdate, showToast],
  );

  const handleExportPng = async () => {
    if (!canvasWrapperRef.current || !activeTree) return;
    setIsExporting(true);
    try {
      await reactFlowRef.current.fitView({ padding: 0.15, duration: 200 });
      await new Promise((r) => setTimeout(r, 250));

      const dataUrl = await toPng(canvasWrapperRef.current, {
        backgroundColor: '#f8fafc',
        pixelRatio: 2,
        filter: (node) => {
          if (node instanceof HTMLElement) {
            if (
              node.classList.contains('react-flow__controls') ||
              node.classList.contains('react-flow__minimap') ||
              node.dataset.exportIgnore === 'true'
            ) {
              return false;
            }
          }
          return true;
        },
      });

      const link = document.createElement('a');
      const slug = activeTree.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');
      link.download = `silsilahku-${slug || 'bagan'}.png`;
      link.href = dataUrl;
      link.click();
      showToast('Bagan berhasil diekspor ke PNG.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengekspor bagan ke PNG.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleChangePrivacy = async (nextPrivacy: TreePrivacy) => {
    if (!activeTree || isShareMode) return;
    await api.updateTree(activeTree.id, { privacy: nextPrivacy });
    await loadGraph(activeTree.id, false);
    await loadTrees(activeTree.id);
    broadcastGraphUpdate('mengubah pengaturan akses link');
    showToast(
      nextPrivacy === 'LINK_EDIT'
        ? 'Link aktif: siapa saja bisa edit bersama tanpa login.'
        : nextPrivacy === 'LINK_ONLY'
          ? 'Link aktif: mode Lihat Saja (Read-Only).'
          : 'Pohon diubah ke Private.',
    );
  };

  const handleRotateShareToken = async () => {
    if (!activeTree || isShareMode) return;
    await api.rotateShareToken(activeTree.id);
    await loadGraph(activeTree.id, false);
    await loadTrees(activeTree.id);
    showToast('Tautan berbagi direset. Link lama sudah tidak berlaku.');
  };

  return (
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden overscroll-none bg-slate-50">
      <TopToolbar
        trees={trees}
        activeTree={activeTree}
        persons={graph?.persons ?? []}
        isShareMode={isShareMode}
        canEdit={canEdit}
        collaborators={collaborators}
        guestName={identity.name}
        guestColor={identity.color}
        realtimeConnected={realtimeConnected}
        onUpdateGuestName={updateGuestName}
        onSelectTree={handleSelectTree}
        onOpenCreateTree={() => setCreateTreeModalOpen(true)}
        onOpenTreeSettings={() => setTreeSettingsOpen(true)}
        onSelectSearchResult={panToPerson}
        onOpenRelationshipModal={() => setRelationshipModalOpen(true)}
        onExportPng={handleExportPng}
        isExporting={isExporting}
        onOpenShareModal={() => setShareModalOpen(true)}
        onOpenSessionModal={() => setSessionModalOpen(true)}
      />

      {/* Compact Session Key Backup Reminder Banner */}
      {showSessionReminderBanner && (
        <div className="z-30 flex shrink-0 items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] text-amber-900 md:px-4 md:py-2 md:text-xs">
          <div className="flex min-w-0 items-center gap-1.5 md:gap-2">
            <KeyRound className="h-3.5 w-3.5 shrink-0 text-amber-600" />
            <span className="truncate md:whitespace-normal">
              <span className="md:hidden">Simpan Kunci Sesi agar silsilah tidak hilang.</span>
              <span className="hidden md:inline">
                Simpan Kunci Sesi Anda agar silsilah tidak hilang jika ganti HP atau hapus cache browser.
              </span>
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 md:gap-2">
            <button
              type="button"
              onClick={() => setSessionModalOpen(true)}
              className="min-h-[32px] rounded-lg bg-amber-600 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-amber-700 md:px-3"
            >
              <span className="md:hidden">Simpan</span>
              <span className="hidden md:inline">Lihat Kunci Sesi</span>
            </button>
            <button
              type="button"
              onClick={() => {
                dismissSessionBanner();
                setBannerDismissed(true);
              }}
              aria-label="Tutup pengingat kunci sesi"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-amber-700 hover:bg-amber-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      <div className="relative flex flex-1 overflow-hidden">
        {/* Main Canvas Area */}
        <main className="relative flex-1 overflow-hidden" ref={canvasWrapperRef}>
          {loading ? (
            <div className="flex h-full items-center justify-center gap-2 text-sm font-medium text-slate-500">
              <RefreshCw className="h-4 w-4 animate-spin text-indigo-600" />
              Memuat bagan silsilah...
            </div>
          ) : error ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-rose-100 text-rose-600">
                <Lock className="h-5 w-5" />
              </div>
              <p className="max-w-md text-sm font-semibold text-rose-600">{error}</p>
              {isShareMode ? (
                <a
                  href="/"
                  className="inline-flex min-h-[44px] items-center rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  Buka Workspace Utama
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => (activeTreeId ? loadGraph(activeTreeId, true) : loadTrees())}
                  className="min-h-[44px] rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white"
                >
                  Coba Lagi
                </button>
              )}
            </div>
          ) : !isShareMode && trees.length === 0 ? (
            <WorkspaceEmptyState
              onCreateTree={() => setCreateTreeModalOpen(true)}
              onLoadDemo={handleLoadDemoTree}
              loadingDemo={loadingDemo}
            />
          ) : !graph || graph.persons.length === 0 ? (
            <EmptyTreeState
              treeName={activeTree?.name ?? 'Pohon Keluarga'}
              readOnly={!canEdit}
              onStartAddRoot={() => {
                if (!canEdit) return;
                setSelectedPersonId(null);
                setDrawerMode('ADD_ROOT');
                setDrawerOpen(true);
              }}
            />
          ) : (
            <ReactFlow
              nodes={nodes}
              edges={edges}
              nodeTypes={nodeTypes}
              onNodeClick={handleNodeClick}
              onPaneClick={() => {
                setHighlightedPersonIds(new Set());
              }}
              fitView
              fitViewOptions={{ padding: 0.25 }}
              panOnDrag={true}
              zoomOnPinch={true}
              preventScrolling={true}
              minZoom={0.2}
              maxZoom={2}
              nodesDraggable={false}
              nodesConnectable={false}
              proOptions={{ hideAttribution: true }}
            >
              <Background color="#cbd5e1" gap={20} size={1} />
              <Controls showInteractive={false} className="!hidden md:!flex" />
              <MiniMap
                className="!hidden md:!block"
                pannable
                zoomable
                nodeColor={(n) => {
                  if (n.type !== 'person') return '#94a3b8';
                  const p = (n as AppFlowNode).data as { person?: { gender: string } };
                  return p.person?.gender === 'MALE' ? '#3b82f6' : '#f43f5e';
                }}
              />

              {/* Legend & Compact Mobile Status Pill */}
              <Panel position="top-left" data-export-ignore="true">
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white/95 px-2.5 py-1.5 text-[11px] text-slate-600 shadow-sm backdrop-blur-xs md:gap-3 md:px-3 md:py-2">
                  <span className="hidden items-center gap-1.5 md:inline-flex">
                    <span className="h-2.5 w-2.5 rounded-full border-2 border-blue-500 bg-blue-100" />
                    Laki-laki
                  </span>
                  <span className="hidden items-center gap-1.5 md:inline-flex">
                    <span className="h-2.5 w-2.5 rounded-full border-2 border-rose-500 bg-rose-100" />
                    Perempuan
                  </span>
                  <span className="hidden items-center gap-1.5 md:inline-flex">
                    <span className="h-0.5 w-4 bg-teal-700" />
                    Menikah
                  </span>
                  <span className="hidden items-center gap-1.5 md:inline-flex">
                    <span className="h-0.5 w-4 border-t-2 border-dashed border-rose-600" />
                    Cerai
                  </span>
                  <span className="hidden text-slate-400 md:inline">·</span>
                  <span className="font-semibold text-slate-800">
                    {graph.persons.length} Anggota
                  </span>
                  {(isShareMode || activeTree?.privacy === 'LINK_EDIT') && (
                    <>
                      <span className="text-slate-300 md:hidden">·</span>
                      <span className="inline-flex items-center gap-1 font-semibold text-indigo-700 md:hidden">
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            realtimeConnected ? 'bg-emerald-500' : 'bg-slate-400'
                          }`}
                        />
                        {canEdit ? 'Edit Bersama' : 'Lihat Saja'} · {1 + collaborators.length} aktif
                      </span>
                    </>
                  )}
                </div>
              </Panel>

              <Panel
                position="bottom-right"
                className="!m-4 pb-[env(safe-area-inset-bottom)]"
                data-export-ignore="true"
              >
                <div className="flex items-center gap-2">
                  {/* Compact Touch Zoom & Fit Controls for Mobile */}
                  <div className="flex items-center overflow-hidden rounded-xl border border-slate-200 bg-white shadow-md md:hidden">
                    <button
                      type="button"
                      onClick={() => reactFlowRef.current.zoomIn({ duration: 200 })}
                      aria-label="Perbesar Bagan"
                      className="flex h-11 w-11 items-center justify-center border-r border-slate-100 text-slate-700 active:bg-slate-100"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => reactFlowRef.current.zoomOut({ duration: 200 })}
                      aria-label="Perkecil Bagan"
                      className="flex h-11 w-11 items-center justify-center border-r border-slate-100 text-slate-700 active:bg-slate-100"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => reactFlowRef.current.fitView({ padding: 0.25, duration: 400 })}
                      aria-label="Fit to Screen"
                      className="flex h-11 w-11 items-center justify-center text-slate-700 active:bg-slate-100"
                    >
                      <Maximize2 className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Desktop Fit-to-Screen button */}
                  <button
                    type="button"
                    onClick={() => reactFlowRef.current.fitView({ padding: 0.2, duration: 400 })}
                    className="hidden min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-md transition hover:bg-slate-50 md:inline-flex"
                  >
                    <Maximize2 className="h-3.5 w-3.5" />
                    <span>Fit to Screen</span>
                  </button>

                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPersonId(null);
                        setDrawerMode('ADD_ROOT');
                        setDrawerOpen(true);
                      }}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-md transition hover:bg-indigo-700"
                    >
                      <Plus className="h-4 w-4" />
                      <span>Tambah</span>
                      <span className="hidden sm:inline">Anggota</span>
                    </button>
                  )}
                </div>
              </Panel>
            </ReactFlow>
          )}

          {/* Toast feedback */}
          {toast && (
            <div
              data-export-ignore="true"
              className="pointer-events-none absolute bottom-5 left-1/2 z-40 -translate-x-1/2 rounded-full bg-slate-900 px-4 py-2 text-xs font-medium text-white shadow-lg"
            >
              {toast}
            </div>
          )}
        </main>

        {/* Right Side Drawer (Desktop) / Bottom Sheet (Mobile) */}
        <PersonDrawer
          isOpen={drawerOpen}
          mode={canEdit ? drawerMode : 'DETAIL'}
          readOnly={!canEdit}
          selectedPerson={selectedPerson}
          graph={graph}
          focusPersonId={focusPersonId}
          onClose={() => {
            setDrawerOpen(false);
            setSelectedPersonId(null);
          }}
          onChangeMode={setDrawerMode}
          onSetFocusPerson={(id) => {
            setFocusPersonId(id);
            setTimeout(() => reactFlowRef.current.fitView({ padding: 0.2, duration: 400 }), 80);
          }}
          onMutated={handleMutated}
        />
      </div>

      {/* Relationship Finder Modal */}
      {activeTree && (
        <RelationshipModal
          isOpen={relationshipModalOpen}
          treeId={activeTree.id}
          persons={graph?.persons ?? []}
          onClose={() => setRelationshipModalOpen(false)}
          onHighlightPath={(ids) => {
            setHighlightedPersonIds(new Set(ids));
            if (ids.length > 0) {
              setTimeout(() => reactFlowRef.current.fitView({ padding: 0.2, duration: 400 }), 60);
            }
          }}
        />
      )}

      {/* Create New Tree Modal */}
      {!isShareMode && (
        <CreateTreeModal
          isOpen={createTreeModalOpen}
          onClose={() => setCreateTreeModalOpen(false)}
          onCreated={async (created) => {
            setCreateTreeModalOpen(false);
            await loadTrees(created.id);
            await loadGraph(created.id, true);
            showToast(`Pohon "${created.name}" berhasil dibuat.`);
          }}
        />
      )}

      {/* Share & Collaboration Modal */}
      {activeTree && (
        <ShareModal
          isOpen={shareModalOpen}
          tree={activeTree}
          isShareMode={isShareMode}
          onClose={() => setShareModalOpen(false)}
          onChangePrivacy={handleChangePrivacy}
          onRotateShareToken={handleRotateShareToken}
        />
      )}

      {/* Session Key Backup & Restore Modal */}
      {!isShareMode && (
        <SessionKeyModal
          isOpen={sessionModalOpen}
          ownerId={ownerId}
          onClose={() => setSessionModalOpen(false)}
          onCopiedKey={() => {
            markSessionKeyBackedUp();
            setSessionBackedUp(true);
            showToast('Kunci Sesi tersalin ke clipboard.');
          }}
          onRestoreSession={handleRestoreSession}
        />
      )}

      {/* Edit / Delete Tree Settings Modal */}
      {!isShareMode && (
        <TreeSettingsModal
          isOpen={treeSettingsOpen}
          tree={activeTree}
          onClose={() => setTreeSettingsOpen(false)}
          onUpdated={async (updated) => {
            await loadTrees(updated.id);
            await loadGraph(updated.id, false);
            showToast(`Silsilah "${updated.name}" diperbarui.`);
          }}
          onDeleted={async () => {
            setSelectedPersonId(null);
            setDrawerOpen(false);
            const remaining = await loadTrees();
            if (remaining.length > 0) {
              await loadGraph(remaining[0].id, true);
            }
            showToast('Silsilah berhasil dihapus.');
          }}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ReactFlowProvider>
      <FamilyCanvasApp />
    </ReactFlowProvider>
  );
}
