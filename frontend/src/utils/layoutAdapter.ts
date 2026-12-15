import calcTree from 'relatives-tree';
import type {
  Gender as RelGender,
  Node as RelNode,
  Relation as RelRelation,
  RelType,
} from 'relatives-tree/lib/types';
import type { Edge } from '@xyflow/react';
import { CollaboratorPresence, GraphResponse, Person, UnionStatus } from '../types/family';
import { PersonFlowNode } from '../components/PersonNode';
import { UnionFlowNode } from '../components/UnionNode';

export const CARD_WIDTH = 180;
export const CARD_HEIGHT = 80;
const X_UNIT = 115; // 2 grid units = 230px (180px card + 50px gap)
const Y_UNIT = 85; // 2 grid units = 170px (80px card + 90px vertical gap)
const UNION_NODE_SIZE = 20;

export type AppFlowNode = PersonFlowNode | UnionFlowNode;

export interface LayoutOptions {
  focusPersonId?: string | null;
  selectedPersonId?: string | null;
  highlightedPersonIds?: Set<string>;
  collaboratorByPersonId?: Map<string, CollaboratorPresence>;
}

interface MutableRelNode {
  id: string;
  gender: RelGender;
  parents: RelRelation[];
  children: RelRelation[];
  siblings: RelRelation[];
  spouses: RelRelation[];
}

function pushUniqueRel(list: RelRelation[], id: string, type: RelType) {
  if (!list.some((r) => r.id === id)) {
    list.push({ id, type });
  }
}

function buildRelativesTreeInput(graph: GraphResponse): RelNode[] {
  const nodeMap = new Map<string, MutableRelNode>();

  for (const p of graph.persons) {
    nodeMap.set(p.id, {
      id: p.id,
      gender: (p.gender === 'MALE' ? 'male' : 'female') as RelGender,
      parents: [],
      children: [],
      siblings: [],
      spouses: [],
    });
  }

  const unionById = new Map(graph.unions.map((u) => [u.id, u]));

  for (const u of graph.unions) {
    if (u.partner1_id && u.partner2_id) {
      const n1 = nodeMap.get(u.partner1_id);
      const n2 = nodeMap.get(u.partner2_id);
      if (n1 && n2) {
        const relType = (u.status === 'DIVORCED' ? 'divorced' : 'married') as RelType;
        pushUniqueRel(n1.spouses, n2.id, relType);
        pushUniqueRel(n2.spouses, n1.id, relType);
      }
    }
  }

  const childrenByParent = new Map<string, string[]>();

  for (const uc of graph.union_children) {
    const union = unionById.get(uc.union_id);
    if (!union) continue;
    const childNode = nodeMap.get(uc.child_id);
    if (!childNode) continue;

    const relType = (
      uc.relation_type === 'ADOPTED'
        ? 'adopted'
        : uc.relation_type === 'STEP'
          ? 'half'
          : 'blood'
    ) as RelType;

    const parentIds = [union.partner1_id, union.partner2_id].filter((id): id is string =>
      Boolean(id),
    );
    for (const pid of parentIds) {
      const parentNode = nodeMap.get(pid);
      if (!parentNode) continue;
      pushUniqueRel(parentNode.children, childNode.id, relType);
      pushUniqueRel(childNode.parents, parentNode.id, relType);

      const list = childrenByParent.get(pid) ?? [];
      if (!list.includes(childNode.id)) list.push(childNode.id);
      childrenByParent.set(pid, list);
    }
  }

  for (const childIds of childrenByParent.values()) {
    for (let i = 0; i < childIds.length; i++) {
      for (let j = i + 1; j < childIds.length; j++) {
        const a = nodeMap.get(childIds[i]);
        const b = nodeMap.get(childIds[j]);
        if (a && b) {
          pushUniqueRel(a.siblings, b.id, 'blood' as RelType);
          pushUniqueRel(b.siblings, a.id, 'blood' as RelType);
        }
      }
    }
  }

  return Array.from(nodeMap.values());
}

function pickDefaultRootId(persons: Person[], relNodes: RelNode[]): string | null {
  if (persons.length === 0) return null;
  const relById = new Map(relNodes.map((n) => [n.id, n]));

  const roots = persons.filter((p) => (relById.get(p.id)?.parents.length ?? 0) === 0);
  const candidates = roots.length > 0 ? roots : persons;

  const sorted = [...candidates].sort((a, b) => {
    const aHasChildren = (relById.get(a.id)?.children.length ?? 0) > 0 ? 0 : 1;
    const bHasChildren = (relById.get(b.id)?.children.length ?? 0) > 0 ? 0 : 1;
    if (aHasChildren !== bHasChildren) return aHasChildren - bHasChildren;
    const da = a.birth_date ?? '9999-12-31';
    const db = b.birth_date ?? '9999-12-31';
    return da.localeCompare(db);
  });

  return sorted[0]?.id ?? persons[0].id;
}

function getPartnerEdgeStyle(status: UnionStatus) {
  switch (status) {
    case 'DIVORCED':
      return {
        stroke: '#e11d48',
        strokeWidth: 2,
        strokeDasharray: '6 4',
      };
    case 'WIDOWED':
      return {
        stroke: '#64748b',
        strokeWidth: 2,
      };
    case 'UNKNOWN':
      return {
        stroke: '#94a3b8',
        strokeWidth: 1.5,
        strokeDasharray: '3 3',
      };
    case 'MARRIED':
    default:
      return {
        stroke: '#0f766e',
        strokeWidth: 2.5,
      };
  }
}

/**
 * Expensive coordinate layout pass using relatives-tree.
 * Should only be memoized against [graph, focusPersonId].
 */
export function buildBaseFamilyLayout(
  graph: GraphResponse,
  focusPersonId?: string | null,
): { nodes: AppFlowNode[]; edges: Edge[]; effectiveRootId: string | null } {
  const { persons, unions, union_children } = graph;
  if (persons.length === 0) {
    return { nodes: [], edges: [], effectiveRootId: null };
  }

  const relNodes = buildRelativesTreeInput(graph);
  const personById = new Map(persons.map((p) => [p.id, p]));

  const effectiveRootId =
    focusPersonId && personById.has(focusPersonId)
      ? focusPersonId
      : pickDefaultRootId(persons, relNodes);

  const positions = new Map<string, { x: number; y: number }>();
  let offsetX = 0;

  const layoutComponent = (rootId: string) => {
    try {
      const calc = calcTree(relNodes, { rootId });
      if (!calc.nodes || calc.nodes.length === 0) return;

      let minLeft = Infinity;
      let minTop = Infinity;
      let maxRightPx = 0;

      for (const n of calc.nodes) {
        if (!personById.has(n.id)) continue;
        if (n.left < minLeft) minLeft = n.left;
        if (n.top < minTop) minTop = n.top;
      }

      if (!Number.isFinite(minLeft)) return;

      for (const n of calc.nodes) {
        if (!personById.has(n.id) || positions.has(n.id)) continue;
        const x = Math.round((n.left - minLeft) * X_UNIT + offsetX);
        const y = Math.round((n.top - minTop) * Y_UNIT);
        positions.set(n.id, { x, y });
        maxRightPx = Math.max(maxRightPx, x + CARD_WIDTH);
      }

      if (maxRightPx > offsetX) {
        offsetX = maxRightPx + 140;
      }
    } catch {
      // Fallback handled below for any unplaced persons
    }
  };

  if (effectiveRootId) {
    layoutComponent(effectiveRootId);
  }

  for (const p of persons) {
    if (!positions.has(p.id)) {
      layoutComponent(p.id);
    }
  }

  let fallbackIndex = 0;
  for (const p of persons) {
    if (!positions.has(p.id)) {
      positions.set(p.id, {
        x: offsetX + (fallbackIndex % 3) * (CARD_WIDTH + 60),
        y: Math.floor(fallbackIndex / 3) * (CARD_HEIGHT + 90),
      });
      fallbackIndex++;
    }
  }

  const flowNodes: AppFlowNode[] = [];
  const flowEdges: Edge[] = [];

  for (const person of persons) {
    const pos = positions.get(person.id) ?? { x: 0, y: 0 };
    flowNodes.push({
      id: person.id,
      type: 'person',
      position: pos,
      draggable: false,
      data: {
        person,
        isSelected: false,
        isHighlighted: false,
        isRootFocus: focusPersonId === person.id,
        collaborator: null,
      },
    });
  }

  const childrenByUnion = new Map<string, typeof union_children>();
  for (const uc of union_children) {
    const list = childrenByUnion.get(uc.union_id) ?? [];
    list.push(uc);
    childrenByUnion.set(uc.union_id, list);
  }

  for (const union of unions) {
    const p1Pos = union.partner1_id ? positions.get(union.partner1_id) : undefined;
    const p2Pos = union.partner2_id ? positions.get(union.partner2_id) : undefined;
    const unionKids = childrenByUnion.get(union.id) ?? [];
    const partnerStyle = getPartnerEdgeStyle(union.status);

    if (union.partner1_id && union.partner2_id && p1Pos && p2Pos) {
      const p1IsLeft = p1Pos.x <= p2Pos.x;
      const leftId = p1IsLeft ? union.partner1_id : union.partner2_id;
      const rightId = p1IsLeft ? union.partner2_id : union.partner1_id;
      const leftPos = p1IsLeft ? p1Pos : p2Pos;
      const rightPos = p1IsLeft ? p2Pos : p1Pos;

      const unionNodeId = `union-${union.id}`;
      const centerX = (leftPos.x + CARD_WIDTH + rightPos.x) / 2;
      const centerY = (leftPos.y + rightPos.y) / 2 + CARD_HEIGHT / 2;

      flowNodes.push({
        id: unionNodeId,
        type: 'union',
        position: {
          x: Math.round(centerX - UNION_NODE_SIZE / 2),
          y: Math.round(centerY - UNION_NODE_SIZE / 2),
        },
        draggable: false,
        selectable: false,
        data: {
          unionId: union.id,
          status: union.status,
          marriageDate: union.marriage_date,
        },
      });

      flowEdges.push({
        id: `edge-${leftId}-${unionNodeId}`,
        source: leftId,
        sourceHandle: 'right',
        target: unionNodeId,
        targetHandle: 'left',
        type: 'straight',
        style: partnerStyle,
      });

      flowEdges.push({
        id: `edge-${unionNodeId}-${rightId}`,
        source: unionNodeId,
        sourceHandle: 'right',
        target: rightId,
        targetHandle: 'left',
        type: 'straight',
        style: partnerStyle,
      });

      for (const uc of unionKids) {
        if (!positions.has(uc.child_id)) continue;
        const isNonBio = uc.relation_type !== 'BIOLOGICAL';
        flowEdges.push({
          id: `edge-${unionNodeId}-child-${uc.child_id}`,
          source: unionNodeId,
          sourceHandle: 'bottom',
          target: uc.child_id,
          targetHandle: 'top',
          type: 'smoothstep',
          style: {
            stroke: isNonBio ? '#94a3b8' : '#64748b',
            strokeWidth: 1.8,
            ...(isNonBio ? { strokeDasharray: '4 4' } : {}),
          },
        });
      }
    } else {
      const singleParentId = union.partner1_id ?? union.partner2_id;
      if (!singleParentId || !positions.has(singleParentId)) continue;

      for (const uc of unionKids) {
        if (!positions.has(uc.child_id)) continue;
        const isNonBio = uc.relation_type !== 'BIOLOGICAL';
        flowEdges.push({
          id: `edge-${singleParentId}-child-${uc.child_id}`,
          source: singleParentId,
          sourceHandle: 'bottom',
          target: uc.child_id,
          targetHandle: 'top',
          type: 'smoothstep',
          style: {
            stroke: isNonBio ? '#94a3b8' : '#64748b',
            strokeWidth: 1.8,
            ...(isNonBio ? { strokeDasharray: '4 4' } : {}),
          },
        });
      }
    }
  }

  return { nodes: flowNodes, edges: flowEdges, effectiveRootId };
}

/**
 * Lightweight O(N) UI-state overlay on pre-computed layout nodes.
 */
export function applyFlowNodeStates(
  baseNodes: AppFlowNode[],
  options: Omit<LayoutOptions, 'focusPersonId'> = {},
): AppFlowNode[] {
  const highlighted = options.highlightedPersonIds ?? new Set<string>();
  const collabMap = options.collaboratorByPersonId;

  return baseNodes.map((node) => {
    if (node.type !== 'person') return node;
    const isSelected = options.selectedPersonId === node.id;
    const isHighlighted = highlighted.has(node.id);
    const collaborator = collabMap?.get(node.id) ?? null;

    if (
      node.data.isSelected === isSelected &&
      node.data.isHighlighted === isHighlighted &&
      node.data.collaborator === collaborator
    ) {
      return node;
    }

    return {
      ...node,
      data: {
        ...node.data,
        isSelected,
        isHighlighted,
        collaborator,
      },
    };
  });
}

export function buildFamilyFlowLayout(
  graph: GraphResponse,
  options: LayoutOptions = {},
): { nodes: AppFlowNode[]; edges: Edge[]; effectiveRootId: string | null } {
  const base = buildBaseFamilyLayout(graph, options.focusPersonId);
  return {
    nodes: applyFlowNodeStates(base.nodes, options),
    edges: base.edges,
    effectiveRootId: base.effectiveRootId,
  };
}
