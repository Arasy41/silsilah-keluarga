export type Gender = 'MALE' | 'FEMALE';
export type UnionStatus = 'MARRIED' | 'DIVORCED' | 'WIDOWED' | 'UNKNOWN';
export type ChildRelationType = 'BIOLOGICAL' | 'ADOPTED' | 'STEP';
export type TreePrivacy = 'PRIVATE' | 'LINK_ONLY' | 'LINK_EDIT';

export interface FamilyTree {
  id: string;
  name: string;
  description: string | null;
  owner_id: string;
  privacy: TreePrivacy;
  share_token: string;
  is_discoverable: boolean;
  created_at: string;
  person_count?: number;
  union_count?: number;
}

export interface Person {
  id: string;
  tree_id: string;
  full_name: string;
  nickname: string | null;
  gender: Gender;
  birth_date: string | null;
  death_date: string | null;
  is_alive: boolean;
  photo_url: string | null;
  nik_last4: string | null;
  has_nik: boolean;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface Union {
  id: string;
  tree_id: string;
  partner1_id: string | null;
  partner2_id: string | null;
  status: UnionStatus;
  marriage_date: string | null;
  created_at: string;
}

export interface UnionChild {
  id: string;
  union_id: string;
  child_id: string;
  relation_type: ChildRelationType;
  birth_order: number | null;
}

export interface GraphResponse {
  tree: FamilyTree;
  persons: Person[];
  unions: Union[];
  union_children: UnionChild[];
}

export interface ShareGraphResponse extends GraphResponse {
  access_mode: 'VIEW' | 'EDIT';
}

export interface CollaboratorPresence {
  clientId: string;
  name: string;
  color: string;
  selectedPersonId: string | null;
}

export interface RelationshipResponse {
  connected: boolean;
  personA: { id: string; full_name: string };
  personB: { id: string; full_name: string };
  relation_code: string;
  label: string;
  sentence: string;
  generation_diff: number | null;
  path: Array<{ id: string; full_name: string; step_from_prev?: string }>;
}

export interface DeleteImpactResponse {
  person_id: string;
  full_name: string;
  affected_unions_count: number;
  children_count: number;
  orphaned_children_count: number;
  may_disconnect_branch: boolean;
  warning: string | null;
}

export interface NikMatchResponse {
  matched: boolean;
  count: number;
  matches: Array<{
    person_id: string;
    full_name: string;
    nik_last4: string | null;
    tree_id: string;
    tree_name: string;
  }>;
}

export type DrawerMode = 'DETAIL' | 'ADD_PARTNER' | 'ADD_CHILD' | 'ADD_PARENT' | 'ADD_ROOT';
