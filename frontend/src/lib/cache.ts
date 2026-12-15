import { FamilyTree, GraphResponse, ShareGraphResponse } from '../types/family';

const TREES_PREFIX = 'silsilah_cache_trees_';
const GRAPH_PREFIX = 'silsilah_cache_graph_';
const SHARE_PREFIX = 'silsilah_cache_share_';

export function getCachedTrees(ownerId: string): FamilyTree[] | null {
  try {
    const raw = localStorage.getItem(`${TREES_PREFIX}${ownerId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as FamilyTree[]) : null;
  } catch {
    return null;
  }
}

export function setCachedTrees(ownerId: string, trees: FamilyTree[]): void {
  try {
    localStorage.setItem(`${TREES_PREFIX}${ownerId}`, JSON.stringify(trees));
  } catch {
    // ignore storage quota errors
  }
}

export function getCachedGraph(ownerId: string, treeId: string): GraphResponse | null {
  try {
    const raw = localStorage.getItem(`${GRAPH_PREFIX}${ownerId}_${treeId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GraphResponse;
    return parsed?.tree?.id ? parsed : null;
  } catch {
    return null;
  }
}

export function setCachedGraph(ownerId: string, treeId: string, graph: GraphResponse): void {
  try {
    localStorage.setItem(`${GRAPH_PREFIX}${ownerId}_${treeId}`, JSON.stringify(graph));
  } catch {
    // ignore
  }
}

export function getCachedShareGraph(shareToken: string): ShareGraphResponse | null {
  try {
    const raw = localStorage.getItem(`${SHARE_PREFIX}${shareToken}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ShareGraphResponse;
    return parsed?.tree?.id ? parsed : null;
  } catch {
    return null;
  }
}

export function setCachedShareGraph(shareToken: string, data: ShareGraphResponse): void {
  try {
    localStorage.setItem(`${SHARE_PREFIX}${shareToken}`, JSON.stringify(data));
  } catch {
    // ignore
  }
}
