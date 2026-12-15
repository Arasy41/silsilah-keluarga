import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { KeyRound, Lock, Maximize2, Minus, Plus, X } from 'lucide-react';
import {
  api,
  CreatePersonPayload,
  LinkRelationPayload,
  setApiShareToken,
  UpdatePersonPayload,
} from './services/api';
import {
  dismissSessionBanner,
  getOrCreateOwnerId,
  isSessionBannerDismissed,
  isSessionKeyBackedUp,
  markSessionKeyBackedUp,
  setOwnerId as persistOwnerId,
} from './lib/session';
import {
  getCachedGraph,
  getCachedShareGraph,
  getCachedTrees,
  setCachedGraph,
  setCachedShareGraph,
  setCachedTrees,
} from './lib/cache';
import {
  CollaboratorPresence,
  DrawerMode,
  FamilyTree,
  GraphResponse,
  Person,
  TreePrivacy,
  UnionStatus,
} from './types/family';
import {
  AppFlowNode,
  applyFlowNodeStates,
  buildBaseFamilyLayout,
  CARD_HEIGHT,
  CARD_WIDTH,
} from './utils/layoutAdapter';
import { useRealtimeTree } from './utils/realtime';
import { PersonNode } from './components/PersonNode';
import { UnionNode } from './components/UnionNode';
import { TopToolbar } from './components/TopToolbar';
import { PersonDrawer } from './components/PersonDrawer';
import { EmptyTreeState } from './components/EmptyTreeState';
import { WorkspaceEmptyState } from './components/WorkspaceEmptyState';
import { CanvasSkeleton } from './components/CanvasSkeleton';

const RelationshipModal = lazy(() =>
  import('./components/RelationshipModal').then((m) => ({ default: m.RelationshipModal })),
);
const CreateTreeModal = lazy(() =>
  import('./components/CreateTreeModal').then((m) => ({ default: m.CreateTreeModal })),
);
const ShareModal = lazy(() =>
  import('./components/ShareModal').then((m) => ({ default: m.ShareModal })),
);
const SessionKeyModal = lazy(() =>
  import('./components/SessionKeyModal').then((m) => ({ default: m.SessionKeyModal })),
);
const TreeSettingsModal = lazy(() =>
  import('./components/TreeSettingsModal').then((m) => ({ default: m.TreeSettingsModal })),
);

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

  const initialCache = useMemo(() => {
    if (shareToken) {
      const cachedShare = getCachedShareGraph(shareToken);
      if (cachedShare) {
        return {
          trees: [] as FamilyTree[],
          activeTreeId: cachedShare.tree.id,
          graph: {
            tree: cachedShare.tree,
            persons: cachedShare.persons,
            unions: cachedShare.unions,
            union_children: cachedShare.union_children,
          } as GraphResponse,
          shareAccessMode: cachedShare.access_mode,
          hasReadyCache: true,
        };
      }
      return {
        trees: [] as FamilyTree[],
        activeTreeId: null,
        graph: null,
        shareAccessMode: 'EDIT' as const,
        hasReadyCache: false,
      };
    }

    const cachedTrees = getCachedTrees(ownerId);
    const firstId = cachedTrees?.[0]?.id ?? null;
    const cachedGraph = firstId ? getCachedGraph(ownerId, firstId) : null;
    return {
      trees: cachedTrees ?? [],
      activeTreeId: firstId,
      graph: cachedGraph,
      shareAccessMode: 'EDIT' as const,
      hasReadyCache: Boolean(cachedTrees && (cachedTrees.length === 0 || cachedGraph)),
    };
  }, [shareToken, ownerId]);

  const [trees, setTrees] = useState<FamilyTree[]>(initialCache.trees);
  const [activeTreeId, setActiveTreeId] = useState<string | null>(initialCache.activeTreeId);
  const [graph, setGraph] = useState<GraphResponse | null>(initialCache.graph);
  const [shareAccessMode, setShareAccessMode] = useState<'VIEW' | 'EDIT'>(
    initialCache.shareAccessMode,
  );
  const [loading, setLoading] = useState(!initialCache.hasReadyCache);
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

  const syncGraphCache = useCallback(
    (nextGraph: GraphResponse | null) => {
      setGraph(nextGraph);
      if (!nextGraph) return;
      if (shareToken) {
        setCachedShareGraph(shareToken, {
          ...nextGraph,
          access_mode: shareAccessMode,
        });
      } else {
        setCachedGraph(ownerId, nextGraph.tree.id, nextGraph);
      }
    },
    [ownerId, shareToken, shareAccessMode],
  );

  const loadTrees = useCallback(
    async (preferredId?: string) => {
      const list = await api.listTrees();
      setTrees(list);
      setCachedTrees(ownerId, list);
      if (preferredId && list.some((t) => t.id === preferredId)) {
        setActiveTreeId(preferredId);
      } else if (list.length > 0) {
        setActiveTreeId((prev) => (prev && list.some((t) => t.id === prev) ? prev : list[0].id));
      } else {
        setActiveTreeId(null);
        setGraph(null);
      }
      return list;
    },
    [ownerId],
  );

  const loadGraph = useCallback(
    async (treeId: string, shouldFit = false) => {
      setError(null);
      const data = await api.getGraph(treeId);
      setGraph(data);
      setCachedGraph(ownerId, treeId, data);
      if (shouldFit) {
        const pad = typeof window !== 'undefined' && window.innerWidth < 768 ? 0.25 : 0.2;
        setTimeout(() => {
          reactFlowRef.current.fitView({ padding: pad, duration: 400 });
        }, 120);
      }
      return data;
    },
    [ownerId],
  );

  // Initial load with SWR cache + single-request bootstrap
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        if (!initialCache.hasReadyCache) {
          setLoading(true);
        }
        if (shareToken) {
          setApiShareToken(shareToken);
          const shared = await api.getShareGraph(shareToken);
          if (!mounted) return;
          setShareAccessMode(shared.access_mode);
          setActiveTreeId(shared.tree.id);
          const nextGraph: GraphResponse = {
            tree: shared.tree,
            persons: shared.persons,
            unions: shared.unions,
            union_children: shared.union_children,
          };
          setGraph(nextGraph);
          setCachedShareGraph(shareToken, shared);
          if (!initialCache.hasReadyCache) {
            const pad = typeof window !== 'undefined' && window.innerWidth < 768 ? 0.25 : 0.2;
            setTimeout(() => {
              reactFlowRef.current.fitView({ padding: pad, duration: 400 });
            }, 120);
          }
        } else {
          setApiShareToken(null);
          const { trees: list, first_graph } = await api.listTreesWithFirstGraph();
          if (!mounted) return;
          setTrees(list);
          setCachedTrees(ownerId, list);
          if (list.length > 0) {
            setActiveTreeId(list[0].id);
            if (first_graph) {
              setGraph(first_graph);
              setCachedGraph(ownerId, list[0].id, first_graph);
            } else {
              await loadGraph(list[0].id, !initialCache.hasReadyCache);
            }
            if (!initialCache.hasReadyCache) {
              const pad = typeof window !== 'undefined' && window.innerWidth < 768 ? 0.25 : 0.2;
              setTimeout(() => {
                reactFlowRef.current.fitView({ padding: pad, duration: 400 });
              }, 120);
            }
          } else {
            setActiveTreeId(null);
            setGraph(null);
          }
        }
      } catch (err) {
        if (mounted && !initialCache.hasReadyCache) {
          setError(err instanceof Error ? err.message : 'Gagal memuat data silsilah.');
        }
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shareToken]);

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
    const cached = getCachedGraph(ownerId, treeId);
    if (cached) {
      setGraph(cached);
      const pad = typeof window !== 'undefined' && window.innerWidth < 768 ? 0.25 : 0.2;
      setTimeout(() => reactFlowRef.current.fitView({ padding: pad, duration: 300 }), 60);
    } else {
      setLoading(true);
    }
    try {
      await loadGraph(treeId, !cached);
    } catch (err) {
      if (!cached) {
        setError(err instanceof Error ? err.message : 'Gagal memuat pohon keluarga.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleLoadDemoTree = async () => {
    setLoadingDemo(true);
    setError(null);
    try {
      const created = await api.createDemoTree(true);
      const nextTrees = [created, ...trees.filter((t) => t.id !== created.id)];
      setTrees(nextTrees);
      setCachedTrees(ownerId, nextTrees);
      setActiveTreeId(created.id);
      if (created.graph) {
        syncGraphCache(created.graph);
        const pad = typeof window !== 'undefined' && window.innerWidth < 768 ? 0.25 : 0.2;
        setTimeout(() => reactFlowRef.current.fitView({ padding: pad, duration: 400 }), 120);
      } else {
        await loadGraph(created.id, true);
      }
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

    const cached = getCachedTrees(saved);
    if (cached && cached.length > 0) {
      const cachedFirst = getCachedGraph(saved, cached[0].id);
      if (cachedFirst) {
        setTrees(cached);
        setActiveTreeId(cached[0].id);
        setGraph(cachedFirst);
      }
    } else {
      setLoading(true);
    }
    try {
      const { trees: list, first_graph } = await api.listTreesWithFirstGraph();
      setTrees(list);
      setCachedTrees(saved, list);
      if (list.length > 0) {
        setActiveTreeId(list[0].id);
        if (first_graph) {
          setGraph(first_graph);
          setCachedGraph(saved, list[0].id, first_graph);
        } else {
          await loadGraph(list[0].id, true);
        }
        const pad = typeof window !== 'undefined' && window.innerWidth < 768 ? 0.25 : 0.2;
        setTimeout(() => reactFlowRef.current.fitView({ padding: pad, duration: 400 }), 120);
        showToast(`Sesi dipulihkan: ${list.length} silsilah ditemukan.`);
      } else {
        setActiveTreeId(null);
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

  const baseLayout = useMemo<{ nodes: AppFlowNode[]; edges: Edge[] }>(() => {
    if (!graph) return { nodes: [], edges: [] };
    const { nodes: layoutNodes, edges: layoutEdges } = buildBaseFamilyLayout(graph, focusPersonId);
    return { nodes: layoutNodes, edges: layoutEdges };
  }, [graph, focusPersonId]);

  const nodes = useMemo<AppFlowNode[]>(() => {
    if (baseLayout.nodes.length === 0) return [];
    return applyFlowNodeStates(baseLayout.nodes, {
      selectedPersonId,
      highlightedPersonIds,
      collaboratorByPersonId,
    });
  }, [baseLayout.nodes, selectedPersonId, highlightedPersonIds, collaboratorByPersonId]);

  const edges = baseLayout.edges;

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

  const handleSavePerson = useCallback(
    async (personId: string, payload: UpdatePersonPayload) => {
      if (!graph) return;
      const prevGraph = graph;
      const nextGraph: GraphResponse = {
        ...graph,
        persons: graph.persons.map((p) =>
          p.id !== personId
            ? p
            : {
                ...p,
                full_name: payload.full_name ?? p.full_name,
                nickname: payload.nickname !== undefined ? payload.nickname : p.nickname,
                gender: payload.gender ?? p.gender,
                birth_date: payload.birth_date !== undefined ? payload.birth_date : p.birth_date,
                death_date: payload.death_date !== undefined ? payload.death_date : p.death_date,
                is_alive: payload.is_alive ?? p.is_alive,
                notes: payload.notes !== undefined ? payload.notes : p.notes,
                has_nik: payload.nik ? true : p.has_nik,
                nik_last4: payload.nik ? payload.nik.slice(-4) : p.nik_last4,
                updated_at: new Date().toISOString(),
              },
        ),
      };

      syncGraphCache(nextGraph);
      setDrawerOpen(false);
      showToast('Perubahan anggota disimpan.');

      try {
        const updated = await api.updatePerson(personId, payload);
        setGraph((curr) => {
          if (!curr) return curr;
          const synced: GraphResponse = {
            ...curr,
            persons: curr.persons.map((p) => (p.id === personId ? updated : p)),
          };
          if (shareToken) {
            setCachedShareGraph(shareToken, { ...synced, access_mode: shareAccessMode });
          } else {
            setCachedGraph(ownerId, synced.tree.id, synced);
          }
          return synced;
        });
        broadcastGraphUpdate(`memperbarui data ${payload.full_name ?? 'anggota'}`);
      } catch (err) {
        syncGraphCache(prevGraph);
        showToast(
          `${err instanceof Error ? err.message : 'Gagal menyimpan data.'} Perubahan dikembalikan.`,
        );
      }
    },
    [graph, ownerId, shareToken, shareAccessMode, syncGraphCache, broadcastGraphUpdate, showToast],
  );

  const handleCreatePerson = useCallback(
    async (treeId: string, payload: CreatePersonPayload) => {
      const created = await api.createPerson(treeId, payload, true);
      if (created.graph) {
        syncGraphCache(created.graph);
      } else {
        await loadGraph(treeId, false);
      }
      if (!isShareMode) {
        setTrees((prev) => {
          const next = prev.map((t) =>
            t.id === treeId ? { ...t, person_count: (t.person_count ?? 0) + 1 } : t,
          );
          setCachedTrees(ownerId, next);
          return next;
        });
      }
      setSelectedPersonId(created.id);
      setDrawerMode('DETAIL');
      setDrawerOpen(true);
      const pad = typeof window !== 'undefined' && window.innerWidth < 768 ? 0.25 : 0.2;
      setTimeout(() => reactFlowRef.current.fitView({ padding: pad, duration: 350 }), 90);
      broadcastGraphUpdate(`menambahkan ${payload.full_name}`);
      showToast(`${payload.full_name} berhasil ditambahkan.`);
    },
    [ownerId, isShareMode, syncGraphCache, loadGraph, broadcastGraphUpdate, showToast],
  );

  const handleDeletePerson = useCallback(
    async (person: Person) => {
      if (!graph) return;
      const prevGraph = graph;
      const nextUnions = [];
      const removedUnionIds = new Set<string>();
      for (const u of graph.unions) {
        const otherPartnerExists =
          (u.partner1_id && u.partner1_id !== person.id) ||
          (u.partner2_id && u.partner2_id !== person.id);
        if (!otherPartnerExists) {
          removedUnionIds.add(u.id);
        } else {
          nextUnions.push({
            ...u,
            partner1_id: u.partner1_id === person.id ? null : u.partner1_id,
            partner2_id: u.partner2_id === person.id ? null : u.partner2_id,
          });
        }
      }

      const nextGraph: GraphResponse = {
        ...graph,
        persons: graph.persons.filter((p) => p.id !== person.id),
        unions: nextUnions,
        union_children: graph.union_children.filter(
          (uc) => uc.child_id !== person.id && !removedUnionIds.has(uc.union_id),
        ),
      };

      syncGraphCache(nextGraph);
      setSelectedPersonId(null);
      if (!isShareMode) {
        setTrees((prev) => {
          const next = prev.map((t) =>
            t.id === graph.tree.id
              ? { ...t, person_count: Math.max(0, (t.person_count ?? 1) - 1) }
              : t,
          );
          setCachedTrees(ownerId, next);
          return next;
        });
      }
      showToast(`${person.full_name} dihapus dari bagan.`);

      try {
        await api.deletePerson(person.id);
        broadcastGraphUpdate(`menghapus ${person.full_name}`);
      } catch (err) {
        syncGraphCache(prevGraph);
        if (!isShareMode) {
          setTrees((prev) => {
            const next = prev.map((t) =>
              t.id === prevGraph.tree.id ? { ...t, person_count: prevGraph.persons.length } : t,
            );
            setCachedTrees(ownerId, next);
            return next;
          });
        }
        showToast(
          `${err instanceof Error ? err.message : 'Gagal menghapus anggota.'} Data dikembalikan.`,
        );
      }
    },
    [graph, ownerId, isShareMode, syncGraphCache, broadcastGraphUpdate, showToast],
  );

  const handleUpdateUnionStatus = useCallback(
    async (unionId: string, nextStatus: UnionStatus) => {
      if (!graph) return;
      const prevGraph = graph;
      const nextGraph: GraphResponse = {
        ...graph,
        unions: graph.unions.map((u) => (u.id === unionId ? { ...u, status: nextStatus } : u)),
      };
      syncGraphCache(nextGraph);
      showToast('Status pernikahan diperbarui.');

      try {
        await api.updateUnion(unionId, { status: nextStatus });
        broadcastGraphUpdate('memperbarui status pernikahan');
      } catch (err) {
        syncGraphCache(prevGraph);
        showToast(
          `${err instanceof Error ? err.message : 'Gagal memperbarui status.'} Perubahan dikembalikan.`,
        );
      }
    },
    [graph, syncGraphCache, broadcastGraphUpdate, showToast],
  );

  const handleLinkExistingRelation = useCallback(
    async (treeId: string, payload: LinkRelationPayload) => {
      const res = await api.linkRelation(treeId, payload);
      if (res.graph) {
        syncGraphCache(res.graph);
      }
      setDrawerMode('DETAIL');
      const pad = typeof window !== 'undefined' && window.innerWidth < 768 ? 0.25 : 0.2;
      setTimeout(() => reactFlowRef.current.fitView({ padding: pad, duration: 350 }), 90);
      broadcastGraphUpdate('menghubungkan relasi keluarga');
      showToast('Relasi anggota berhasil dihubungkan.');
    },
    [syncGraphCache, broadcastGraphUpdate, showToast],
  );

  const handleUnlinkParent = useCallback(
    async (unionId: string, childId: string) => {
      if (!graph) return;
      const prevGraph = graph;
      const nextGraph: GraphResponse = {
        ...graph,
        union_children: graph.union_children.filter(
          (uc) => !(uc.union_id === unionId && uc.child_id === childId),
        ),
      };
      syncGraphCache(nextGraph);
      showToast('Relasi orang tua dilepas.');

      try {
        const res = await api.removeUnionChild(unionId, childId);
        if (res.graph) {
          syncGraphCache(res.graph);
        }
        broadcastGraphUpdate('melepas relasi orang tua');
      } catch (err) {
        syncGraphCache(prevGraph);
        showToast(
          `${err instanceof Error ? err.message : 'Gagal melepas relasi.'} Perubahan dikembalikan.`,
        );
      }
    },
    [graph, syncGraphCache, broadcastGraphUpdate, showToast],
  );

  const handleUnlinkPartner = useCallback(
    async (unionId: string, personId: string) => {
      if (!graph) return;
      const targetUnion = graph.unions.find((u) => u.id === unionId);
      if (!targetUnion) return;

      const prevGraph = graph;
      const hasChildren = graph.union_children.some((uc) => uc.union_id === unionId);
      const otherPartnerId =
        targetUnion.partner1_id === personId ? targetUnion.partner2_id : targetUnion.partner1_id;

      const detachOnlyPartner = Boolean(hasChildren && otherPartnerId);
      const nextGraph: GraphResponse = detachOnlyPartner
        ? {
            ...graph,
            unions: graph.unions.map((u) =>
              u.id !== unionId
                ? u
                : {
                    ...u,
                    partner1_id: u.partner1_id === personId ? null : u.partner1_id,
                    partner2_id: u.partner2_id === personId ? null : u.partner2_id,
                  },
            ),
          }
        : {
            ...graph,
            unions: graph.unions.filter((u) => u.id !== unionId),
            union_children: graph.union_children.filter((uc) => uc.union_id !== unionId),
          };

      syncGraphCache(nextGraph);
      showToast('Relasi pasangan dilepas.');

      try {
        const res = detachOnlyPartner
          ? await api.updateUnion(
              unionId,
              targetUnion.partner1_id === personId ? { partner1_id: null } : { partner2_id: null },
              true,
            )
          : await api.removeUnion(unionId);
        if (res.graph) {
          syncGraphCache(res.graph);
        }
        broadcastGraphUpdate('melepas relasi pasangan');
      } catch (err) {
        syncGraphCache(prevGraph);
        showToast(
          `${err instanceof Error ? err.message : 'Gagal melepas pasangan.'} Perubahan dikembalikan.`,
        );
      }
    },
    [graph, syncGraphCache, broadcastGraphUpdate, showToast],
  );

  const handleExportPng = async () => {
    if (!canvasWrapperRef.current || !activeTree) return;
    setIsExporting(true);
    try {
      const { toPng } = await import('html-to-image');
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
          {loading && !graph ? (
            <CanvasSkeleton />
          ) : error && !graph ? (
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
          onSavePerson={handleSavePerson}
          onCreatePerson={handleCreatePerson}
          onDeletePerson={handleDeletePerson}
          onUpdateUnionStatus={handleUpdateUnionStatus}
          onLinkRelation={handleLinkExistingRelation}
          onUnlinkParent={handleUnlinkParent}
          onUnlinkPartner={handleUnlinkPartner}
          onSelectPerson={(id) => {
            setSelectedPersonId(id);
            setDrawerMode('DETAIL');
          }}
        />
      </div>

      <Suspense fallback={null}>
        {/* Relationship Finder Modal */}
        {activeTree && relationshipModalOpen && (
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
        {!isShareMode && createTreeModalOpen && (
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
        {activeTree && shareModalOpen && (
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
        {!isShareMode && sessionModalOpen && (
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
        {!isShareMode && treeSettingsOpen && (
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
      </Suspense>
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
