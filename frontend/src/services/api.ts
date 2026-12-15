import {
  ChildRelationType,
  DeleteImpactResponse,
  FamilyTree,
  Gender,
  GraphResponse,
  NikMatchResponse,
  Person,
  RelationshipResponse,
  ShareGraphResponse,
  TreePrivacy,
  Union,
  UnionStatus,
} from '../types/family';
import { getOrCreateOwnerId } from '../lib/session';

const rawApiUrl = (import.meta.env.VITE_API_URL || 'http://localhost:3000').replace(/\/+$/, '');
const API_BASE = rawApiUrl.endsWith('/api') ? rawApiUrl : `${rawApiUrl}/api`;

let activeShareToken: string | null = null;

export function setApiShareToken(token: string | null) {
  activeShareToken = token;
}

async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const authHeaders: Record<string, string> = activeShareToken
    ? { 'x-share-token': activeShareToken }
    : { 'x-owner-id': getOrCreateOwnerId() };

  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders,
      ...(init?.headers ?? {}),
    },
    ...init,
  });

  if (!res.ok) {
    let message = `HTTP ${res.status}`;
    try {
      const body = await res.json();
      if (Array.isArray(body.message)) {
        message = body.message.join(', ');
      } else if (body.message) {
        message = body.message;
      }
    } catch {
      // ignore json parse failure
    }
    throw new Error(message);
  }

  return res.json() as Promise<T>;
}

export interface CreatePersonPayload {
  full_name: string;
  nickname?: string | null;
  gender?: Gender;
  birth_date?: string | null;
  death_date?: string | null;
  is_alive?: boolean;
  photo_url?: string | null;
  nik?: string | null;
  notes?: string | null;
  union_id?: string;
  link_as?: 'CHILD' | 'PARTNER';
  relation_type?: ChildRelationType;
  birth_order?: number;
  partner_of_person_id?: string;
  union_status?: UnionStatus;
  marriage_date?: string | null;
  parent_of_person_id?: string;
  child_of_person_id?: string;
}

export interface UpdatePersonPayload {
  full_name?: string;
  nickname?: string | null;
  gender?: Gender;
  birth_date?: string | null;
  death_date?: string | null;
  is_alive?: boolean;
  photo_url?: string | null;
  nik?: string | null;
  clear_nik?: boolean;
  notes?: string | null;
}

export interface LinkRelationPayload {
  source_person_id: string;
  target_person_id: string;
  relation: 'PARTNER' | 'CHILD' | 'PARENT';
  union_id?: string | null;
  union_status?: UnionStatus;
  marriage_date?: string | null;
  relation_type?: ChildRelationType;
  replace_existing_parents?: boolean;
}

export const api = {
  listTrees: () => apiRequest<FamilyTree[]>('/trees'),

  listTreesWithFirstGraph: () =>
    apiRequest<{ trees: FamilyTree[]; first_graph: GraphResponse | null }>(
      '/trees?includeFirstGraph=true',
    ),

  createTree: (payload: {
    name: string;
    description?: string;
    privacy?: TreePrivacy;
    is_discoverable?: boolean;
  }) =>
    apiRequest<FamilyTree>('/trees', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  createDemoTree: (returnGraph = true) =>
    apiRequest<FamilyTree & { graph?: GraphResponse }>(
      `/trees/demo${returnGraph ? '?returnGraph=true' : ''}`,
      {
        method: 'POST',
      },
    ),

  updateTree: (
    treeId: string,
    payload: {
      name?: string;
      description?: string;
      privacy?: TreePrivacy;
      is_discoverable?: boolean;
    },
  ) =>
    apiRequest<FamilyTree>(`/trees/${treeId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteTree: (treeId: string) =>
    apiRequest<{ deleted: boolean; id: string }>(`/trees/${treeId}`, {
      method: 'DELETE',
    }),

  getGraph: (treeId: string) => apiRequest<GraphResponse>(`/trees/${treeId}/graph`),

  getShareGraph: (shareToken: string) =>
    apiRequest<ShareGraphResponse>(`/trees/share/${encodeURIComponent(shareToken)}`),

  rotateShareToken: (treeId: string) =>
    apiRequest<FamilyTree>(`/trees/${treeId}/rotate-share-token`, {
      method: 'POST',
    }),

  createPerson: (treeId: string, payload: CreatePersonPayload, returnGraph = true) =>
    apiRequest<Person & { graph?: GraphResponse }>(
      `/trees/${treeId}/persons${returnGraph ? '?returnGraph=true' : ''}`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),

  updatePerson: (personId: string, payload: UpdatePersonPayload) =>
    apiRequest<Person>(`/persons/${personId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  getDeleteImpact: (personId: string) =>
    apiRequest<DeleteImpactResponse>(`/persons/${personId}/delete-impact`),

  deletePerson: (personId: string) =>
    apiRequest<{ deleted: boolean; id: string; warning: string | null }>(`/persons/${personId}`, {
      method: 'DELETE',
    }),

  createUnion: (
    treeId: string,
    payload: {
      partner1_id?: string | null;
      partner2_id?: string | null;
      status?: UnionStatus;
      marriage_date?: string | null;
    },
  ) =>
    apiRequest<Union>(`/trees/${treeId}/unions`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateUnion: (
    unionId: string,
    payload: {
      partner1_id?: string | null;
      partner2_id?: string | null;
      status?: UnionStatus;
      marriage_date?: string | null;
    },
    returnGraph = false,
  ) =>
    apiRequest<Union & { graph?: GraphResponse }>(
      `/unions/${unionId}${returnGraph ? '?returnGraph=true' : ''}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    ),

  removeUnion: (unionId: string) =>
    apiRequest<{ deleted: boolean; id: string; graph?: GraphResponse }>(
      `/unions/${unionId}?returnGraph=true`,
      {
        method: 'DELETE',
      },
    ),

  removeUnionChild: (unionId: string, childId: string) =>
    apiRequest<{ deleted: boolean; union_id: string; child_id: string; graph?: GraphResponse }>(
      `/unions/${unionId}/children/${childId}?returnGraph=true`,
      {
        method: 'DELETE',
      },
    ),

  linkRelation: (treeId: string, payload: LinkRelationPayload) =>
    apiRequest<{ linked: boolean; graph: GraphResponse }>(
      `/trees/${treeId}/relations/link?returnGraph=true`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),

  getRelationship: (treeId: string, personA: string, personB: string) =>
    apiRequest<RelationshipResponse>(
      `/trees/${treeId}/relationship?personA=${encodeURIComponent(personA)}&personB=${encodeURIComponent(personB)}`,
    ),

  checkNikMatch: (nik: string, excludeTreeId?: string) =>
    apiRequest<NikMatchResponse>(
      `/persons/check-nik-match?nik=${encodeURIComponent(nik)}${excludeTreeId ? `&excludeTreeId=${encodeURIComponent(excludeTreeId)}` : ''}`,
    ),
};
