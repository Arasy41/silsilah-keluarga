import { Person, Tree, Union, UnionChild } from '@prisma/client';

function formatDateOnly(date: Date | null | undefined): string | null {
  if (!date) return null;
  return date.toISOString().slice(0, 10);
}

export function serializeTree(tree: Tree) {
  return {
    id: tree.id,
    name: tree.name,
    description: tree.description,
    owner_id: tree.ownerId,
    privacy: tree.privacy,
    share_token: tree.shareToken,
    is_discoverable: tree.isDiscoverable,
    created_at: tree.createdAt.toISOString(),
  };
}

/**
 * Serializes a Person entity for API responses.
 * Strictly strips `nikHash` and never exposes raw NIK.
 */
export function serializePerson(person: Person) {
  return {
    id: person.id,
    tree_id: person.treeId,
    full_name: person.fullName,
    nickname: person.nickname,
    gender: person.gender,
    birth_date: formatDateOnly(person.birthDate),
    death_date: formatDateOnly(person.deathDate),
    is_alive: person.isAlive,
    photo_url: person.photoUrl,
    nik_last4: person.nikLast4,
    has_nik: Boolean(person.nikHash),
    notes: person.notes,
    created_at: person.createdAt.toISOString(),
    updated_at: person.updatedAt.toISOString(),
  };
}

export function serializeUnion(union: Union) {
  return {
    id: union.id,
    tree_id: union.treeId,
    partner1_id: union.partner1Id,
    partner2_id: union.partner2Id,
    status: union.status,
    marriage_date: formatDateOnly(union.marriageDate),
    created_at: union.createdAt.toISOString(),
  };
}

export function serializeUnionChild(uc: UnionChild) {
  return {
    id: uc.id,
    union_id: uc.unionId,
    child_id: uc.childId,
    relation_type: uc.relationType,
    birth_order: uc.birthOrder,
  };
}
