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
import { Maximize2, Plus, RefreshCw } from 'lucide-react';
import { api } from './services/api';
import { DrawerMode, FamilyTree, GraphResponse } from './types/family';
import {
  AppFlowNode,
  buildFamilyFlowLayout,
  CARD_HEIGHT,
  CARD_WIDTH,
} from './utils/layoutAdapter';
import { PersonNode } from './components/PersonNode';
import { UnionNode } from './components/UnionNode';
import { TopToolbar } from './components/TopToolbar';
import { PersonDrawer } from './components/PersonDrawer';
import { RelationshipModal } from './components/RelationshipModal';
import { CreateTreeModal } from './components/CreateTreeModal';
import { EmptyTreeState } from './components/EmptyTreeState';

const nodeTypes = {
  person: PersonNode,
  union: UnionNode,
};

function FamilyCanvasApp() {
  const [trees, setTrees] = useState<FamilyTree[]>([]);
  const [activeTreeId, setActiveTreeId] = useState<string | null>(null);
  const [graph, setGraph] = useState<GraphResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedPersonId, setSelectedPersonId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerMode, setDrawerMode] = useState<DrawerMode>('DETAIL');
  const [focusPersonId, setFocusPersonId] = useState<string | null>(null);
  const [highlightedPersonIds, setHighlightedPersonIds] = useState<Set<string>>(new Set());

  const [relationshipModalOpen, setRelationshipModalOpen] = useState(false);
  const [createTreeModalOpen, setCreateTreeModalOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const canvasWrapperRef = useRef<HTMLDivElement | null>(null);
  const reactFlow = useReactFlow();
  const reactFlowRef = useRef(reactFlow);
  reactFlowRef.current = reactFlow;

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
    }
    return list;
  }, []);

  const loadGraph = useCallback(async (treeId: string, shouldFit = false) => {
    setError(null);
    const data = await api.getGraph(treeId);
    setGraph(data);
    if (shouldFit) {
      setTimeout(() => {
        reactFlowRef.current.fitView({ padding: 0.2, duration: 400 });
      }, 120);
    }
    return data;
  }, []);

  // Initial load
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        setLoading(true);
        const list = await loadTrees();
        if (mounted && list.length > 0) {
          await loadGraph(list[0].id, true);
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
  }, [loadTrees, loadGraph]);

  // Reload graph when active tree changes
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

  const { nodes, edges } = useMemo<{ nodes: AppFlowNode[]; edges: Edge[] }>(() => {
    if (!graph) return { nodes: [], edges: [] };
    return buildFamilyFlowLayout(graph, {
      focusPersonId,
      selectedPersonId,
      highlightedPersonIds,
    });
  }, [graph, focusPersonId, selectedPersonId, highlightedPersonIds]);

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
    async (nextSelectedPersonId?: string) => {
      if (!activeTreeId) return;
      await loadGraph(activeTreeId, true);
      await loadTrees(activeTreeId);
      if (nextSelectedPersonId) {
        setSelectedPersonId(nextSelectedPersonId);
        setDrawerMode('DETAIL');
        setDrawerOpen(true);
      } else {
        setSelectedPersonId(null);
      }
      showToast('Bagan silsilah diperbarui dan ditata ulang.');
    },
    [activeTreeId, loadGraph, loadTrees, showToast],
  );

  const handleExportPng = async () => {
    if (!canvasWrapperRef.current || !activeTree) return;
    setIsExporting(true);
    try {
      await reactFlow.fitView({ padding: 0.15, duration: 200 });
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

  const handleTogglePrivacy = async () => {
    if (!activeTree) return;
    const nextPrivacy = activeTree.privacy === 'LINK_ONLY' ? 'PRIVATE' : 'LINK_ONLY';
    try {
      await api.updateTree(activeTree.id, { privacy: nextPrivacy });
      await loadGraph(activeTree.id, false);
      await loadTrees(activeTree.id);
      showToast(
        nextPrivacy === 'LINK_ONLY'
          ? 'Privasi diubah ke Link-Only (read-only).'
          : 'Privasi diubah ke Private.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengubah privasi.');
    }
  };

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-slate-50">
      <TopToolbar
        trees={trees}
        activeTree={activeTree}
        persons={graph?.persons ?? []}
        onSelectTree={handleSelectTree}
        onOpenCreateTree={() => setCreateTreeModalOpen(true)}
        onSelectSearchResult={panToPerson}
        onOpenRelationshipModal={() => setRelationshipModalOpen(true)}
        onExportPng={handleExportPng}
        isExporting={isExporting}
        onTogglePrivacy={handleTogglePrivacy}
      />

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
              <p className="text-sm font-semibold text-rose-600">{error}</p>
              <button
                type="button"
                onClick={() => activeTreeId && loadGraph(activeTreeId, true)}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white"
              >
                Coba Lagi
              </button>
            </div>
          ) : !graph || graph.persons.length === 0 ? (
            <EmptyTreeState
              treeName={activeTree?.name ?? 'Pohon Keluarga'}
              onStartAddRoot={() => {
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
              fitViewOptions={{ padding: 0.2 }}
              minZoom={0.25}
              maxZoom={2}
              nodesDraggable={false}
              nodesConnectable={false}
              proOptions={{ hideAttribution: true }}
            >
              <Background color="#cbd5e1" gap={20} size={1} />
              <Controls showInteractive={false} />
              <MiniMap
                pannable
                zoomable
                nodeColor={(n) => {
                  if (n.type !== 'person') return '#94a3b8';
                  const p = (n as AppFlowNode).data as { person?: { gender: string } };
                  return p.person?.gender === 'MALE' ? '#3b82f6' : '#f43f5e';
                }}
              />

              {/* Legend & Quick Fit Panel */}
              <Panel position="top-left" data-export-ignore="true">
                <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white/95 px-3 py-2 text-[11px] text-slate-600 shadow-sm backdrop-blur-xs">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full border-2 border-blue-500 bg-blue-100" />
                    Laki-laki
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full border-2 border-rose-500 bg-rose-100" />
                    Perempuan
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-0.5 w-4 bg-teal-700" />
                    Menikah
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-0.5 w-4 border-t-2 border-dashed border-rose-600" />
                    Cerai
                  </span>
                  <span className="text-slate-400">·</span>
                  <span className="font-semibold text-slate-800">
                    {graph.persons.length} Anggota
                  </span>
                </div>
              </Panel>

              <Panel position="bottom-right" data-export-ignore="true">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => reactFlow.fitView({ padding: 0.2, duration: 400 })}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-md transition hover:bg-slate-50"
                  >
                    <Maximize2 className="h-3.5 w-3.5" />
                    Fit to Screen
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedPersonId(null);
                      setDrawerMode('ADD_ROOT');
                      setDrawerOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white shadow-md transition hover:bg-indigo-700"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Tambah Anggota
                  </button>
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

        {/* Right Side Drawer */}
        <PersonDrawer
          isOpen={drawerOpen}
          mode={drawerMode}
          selectedPerson={selectedPerson}
          graph={graph}
          focusPersonId={focusPersonId}
          onClose={() => setDrawerOpen(false)}
          onChangeMode={setDrawerMode}
          onSetFocusPerson={(id) => {
            setFocusPersonId(id);
            setTimeout(() => reactFlow.fitView({ padding: 0.2, duration: 400 }), 80);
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
              setTimeout(() => reactFlow.fitView({ padding: 0.2, duration: 400 }), 60);
            }
          }}
        />
      )}

      {/* Create New Tree Modal */}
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
