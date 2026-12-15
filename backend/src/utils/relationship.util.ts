export interface RelPerson {
  id: string;
  fullName: string;
  gender: 'MALE' | 'FEMALE';
  birthDate?: Date | string | null;
}

export interface RelUnion {
  id: string;
  partner1Id: string | null;
  partner2Id: string | null;
  status: 'MARRIED' | 'DIVORCED' | 'WIDOWED' | 'UNKNOWN';
}

export interface RelUnionChild {
  unionId: string;
  childId: string;
  relationType?: 'BIOLOGICAL' | 'ADOPTED' | 'STEP';
}

export interface RelationshipResult {
  connected: boolean;
  personA: { id: string; full_name: string };
  personB: { id: string; full_name: string };
  relation_code: string;
  label: string;
  sentence: string;
  generation_diff: number | null;
  path: Array<{ id: string; full_name: string; step_from_prev?: string }>;
}

interface Edge {
  to: string;
  type: 'PARENT' | 'CHILD' | 'SPOUSE';
  stepLabel: string;
}

function getBirthTimestamp(birthDate?: Date | string | null): number | null {
  if (!birthDate) return null;
  const d = birthDate instanceof Date ? birthDate : new Date(birthDate);
  const ts = d.getTime();
  return Number.isNaN(ts) ? null : ts;
}

function getAncestorDistances(
  startId: string,
  parentsMap: Map<string, Set<string>>,
): Map<string, { dist: number; parentPath: string[] }> {
  const visited = new Map<string, { dist: number; parentPath: string[] }>();
  visited.set(startId, { dist: 0, parentPath: [startId] });
  const queue: string[] = [startId];

  while (queue.length > 0) {
    const curr = queue.shift()!;
    const currInfo = visited.get(curr)!;
    const parents = parentsMap.get(curr);
    if (!parents) continue;
    for (const p of parents) {
      if (!visited.has(p)) {
        visited.set(p, {
          dist: currInfo.dist + 1,
          parentPath: [...currInfo.parentPath, p],
        });
        queue.push(p);
      }
    }
  }
  return visited;
}

function findShortestPath(
  startId: string,
  targetId: string,
  adj: Map<string, Edge[]>,
): Array<{ id: string; stepFromPrev?: string }> | null {
  const visited = new Set<string>([startId]);
  const prev = new Map<string, { from: string; stepLabel: string }>();
  const queue: string[] = [startId];

  while (queue.length > 0) {
    const curr = queue.shift()!;
    if (curr === targetId) {
      const path: Array<{ id: string; stepFromPrev?: string }> = [];
      let node: string | undefined = targetId;
      while (node) {
        const p = prev.get(node);
        path.unshift({ id: node, stepFromPrev: p?.stepLabel });
        node = p?.from;
      }
      return path;
    }
    for (const edge of adj.get(curr) ?? []) {
      if (!visited.has(edge.to)) {
        visited.add(edge.to);
        prev.set(edge.to, { from: curr, stepLabel: edge.stepLabel });
        queue.push(edge.to);
      }
    }
  }
  return null;
}

export function findRelationship(
  persons: RelPerson[],
  unions: RelUnion[],
  unionChildren: RelUnionChild[],
  personAId: string,
  personBId: string,
): RelationshipResult {
  const personMap = new Map<string, RelPerson>();
  for (const p of persons) {
    personMap.set(p.id, p);
  }

  const personA = personMap.get(personAId);
  const personB = personMap.get(personBId);
  if (!personA || !personB) {
    throw new Error('Individu tidak ditemukan dalam pohon keluarga ini.');
  }

  const makeResult = (
    connected: boolean,
    relationCode: string,
    label: string,
    sentence: string,
    generationDiff: number | null,
    rawPath: Array<{ id: string; stepFromPrev?: string }>,
  ): RelationshipResult => ({
    connected,
    personA: { id: personA.id, full_name: personA.fullName },
    personB: { id: personB.id, full_name: personB.fullName },
    relation_code: relationCode,
    label,
    sentence,
    generation_diff: generationDiff,
    path: rawPath.map((node) => ({
      id: node.id,
      full_name: personMap.get(node.id)?.fullName ?? node.id,
      ...(node.stepFromPrev ? { step_from_prev: node.stepFromPrev } : {}),
    })),
  });

  // 1. Same person
  if (personAId === personBId) {
    return makeResult(
      true,
      'SELF',
      'Diri Sendiri',
      `${personA.fullName} adalah orang yang sama.`,
      0,
      [{ id: personAId }],
    );
  }

  // Build graph structures
  const parentsMap = new Map<string, Set<string>>();
  const childrenMap = new Map<string, Set<string>>();
  const spousesMap = new Map<string, Array<{ partnerId: string; status: RelUnion['status'] }>>();
  const adj = new Map<string, Edge[]>();

  const addAdj = (from: string, edge: Edge) => {
    const list = adj.get(from) ?? [];
    list.push(edge);
    adj.set(from, list);
  };

  const unionById = new Map<string, RelUnion>();
  for (const u of unions) {
    unionById.set(u.id, u);
    if (u.partner1Id && u.partner2Id) {
      const s1 = spousesMap.get(u.partner1Id) ?? [];
      s1.push({ partnerId: u.partner2Id, status: u.status });
      spousesMap.set(u.partner1Id, s1);

      const s2 = spousesMap.get(u.partner2Id) ?? [];
      s2.push({ partnerId: u.partner1Id, status: u.status });
      spousesMap.set(u.partner2Id, s2);

      const label = u.status === 'DIVORCED' ? 'mantan pasangan dari' : 'pasangan dari';
      addAdj(u.partner1Id, { to: u.partner2Id, type: 'SPOUSE', stepLabel: label });
      addAdj(u.partner2Id, { to: u.partner1Id, type: 'SPOUSE', stepLabel: label });
    }
  }

  for (const uc of unionChildren) {
    const union = unionById.get(uc.unionId);
    if (!union) continue;
    const parentIds = [union.partner1Id, union.partner2Id].filter(
      (id): id is string => Boolean(id),
    );
    for (const parentId of parentIds) {
      const pSet = parentsMap.get(uc.childId) ?? new Set<string>();
      pSet.add(parentId);
      parentsMap.set(uc.childId, pSet);

      const cSet = childrenMap.get(parentId) ?? new Set<string>();
      cSet.add(uc.childId);
      childrenMap.set(parentId, cSet);

      addAdj(parentId, { to: uc.childId, type: 'CHILD', stepLabel: 'orang tua dari' });
      addAdj(uc.childId, { to: parentId, type: 'PARENT', stepLabel: 'anak dari' });
    }
  }

  // 2. Direct Spouse check
  const directSpouse = (spousesMap.get(personAId) ?? []).find((s) => s.partnerId === personBId);
  if (directSpouse) {
    const isMale = personA.gender === 'MALE';
    const isDivorced = directSpouse.status === 'DIVORCED';
    const label = isDivorced
      ? isMale
        ? 'Mantan Suami'
        : 'Mantan Istri'
      : isMale
        ? 'Suami'
        : 'Istri';
    const code = isDivorced ? 'EX_SPOUSE' : 'SPOUSE';
    return makeResult(
      true,
      code,
      label,
      `${personA.fullName} adalah ${label} dari ${personB.fullName}.`,
      0,
      [
        { id: personAId },
        { id: personBId, stepFromPrev: isDivorced ? 'mantan pasangan dari' : 'pasangan dari' },
      ],
    );
  }

  // 3. Blood relationship via Lowest Common Ancestor (LCA)
  const ancA = getAncestorDistances(personAId, parentsMap);
  const ancB = getAncestorDistances(personBId, parentsMap);

  let bestLca: { id: string; up: number; down: number } | null = null;
  for (const [ancId, infoA] of ancA.entries()) {
    const infoB = ancB.get(ancId);
    if (!infoB) continue;
    const total = infoA.dist + infoB.dist;
    const bestTotal = bestLca ? bestLca.up + bestLca.down : Infinity;
    if (
      total < bestTotal ||
      (total === bestTotal &&
        bestLca &&
        Math.max(infoA.dist, infoB.dist) < Math.max(bestLca.up, bestLca.down))
    ) {
      bestLca = { id: ancId, up: infoA.dist, down: infoB.dist };
    }
  }

  if (bestLca) {
    const { id: lcaId, up, down } = bestLca;
    const isMale = personA.gender === 'MALE';
    const pathUp = ancA.get(lcaId)!.parentPath; // [A, ..., LCA]
    const pathDown = [...ancB.get(lcaId)!.parentPath].reverse().slice(1); // [..., B]

    const fullPath: Array<{ id: string; stepFromPrev?: string }> = [{ id: pathUp[0] }];
    for (let i = 1; i < pathUp.length; i++) {
      fullPath.push({ id: pathUp[i], stepFromPrev: 'anak dari' });
    }
    for (const nodeId of pathDown) {
      fullPath.push({ id: nodeId, stepFromPrev: 'orang tua dari' });
    }

    const genDiff = down - up; // positive means A is older generation than B

    const describeBlood = (): { code: string; label: string } => {
      // Direct ancestors (up === 0)
      if (up === 0 && down === 1) return { code: 'PARENT', label: isMale ? 'Ayah' : 'Ibu' };
      if (up === 0 && down === 2) return { code: 'GRANDPARENT', label: isMale ? 'Kakek' : 'Nenek' };
      if (up === 0 && down === 3)
        return { code: 'GREAT_GRANDPARENT', label: isMale ? 'Kakek Buyut' : 'Nenek Buyut' };
      if (up === 0 && down >= 4)
        return { code: 'ANCESTOR', label: `Leluhur (${down} generasi di atas)` };

      // Direct descendants (down === 0)
      if (down === 0 && up === 1)
        return { code: 'CHILD', label: isMale ? 'Anak Laki-laki' : 'Anak Perempuan' };
      if (down === 0 && up === 2) return { code: 'GRANDCHILD', label: 'Cucu' };
      if (down === 0 && up === 3) return { code: 'GREAT_GRANDCHILD', label: 'Cicit' };
      if (down === 0 && up >= 4)
        return { code: 'DESCENDANT', label: `Keturunan (${up} generasi di bawah)` };

      // Siblings (up === 1, down === 1)
      if (up === 1 && down === 1) {
        const parentsA = parentsMap.get(personAId) ?? new Set<string>();
        const parentsB = parentsMap.get(personBId) ?? new Set<string>();
        let sharedParents = 0;
        for (const p of parentsA) {
          if (parentsB.has(p)) sharedParents++;
        }
        const isHalf = sharedParents === 1 && (parentsA.size > 1 || parentsB.size > 1);
        if (isHalf) {
          return { code: 'HALF_SIBLING', label: 'Saudara Tiri (Seayah/Seibu)' };
        }
        const tsA = getBirthTimestamp(personA.birthDate);
        const tsB = getBirthTimestamp(personB.birthDate);
        if (tsA !== null && tsB !== null && tsA !== tsB) {
          return tsA < tsB
            ? { code: 'OLDER_SIBLING', label: 'Kakak Kandung' }
            : { code: 'YOUNGER_SIBLING', label: 'Adik Kandung' };
        }
        return { code: 'SIBLING', label: 'Saudara Kandung' };
      }

      // Uncle / Aunt
      if (up === 1 && down === 2) return { code: 'UNCLE_AUNT', label: isMale ? 'Paman' : 'Bibi' };
      if (up === 1 && down === 3)
        return { code: 'GREAT_UNCLE_AUNT', label: isMale ? 'Paman Buyut' : 'Bibi Buyut' };

      // Niece / Nephew
      if (up === 2 && down === 1) return { code: 'NIECE_NEPHEW', label: 'Keponakan' };
      if (up === 3 && down === 1) return { code: 'GRAND_NIECE_NEPHEW', label: 'Cucu Keponakan' };

      // Cousins
      if (up === 2 && down === 2) return { code: 'COUSIN', label: 'Sepupu' };
      if (up === down && up > 2) return { code: 'COUSIN', label: `Sepupu ke-${up - 1}` };
      if (up === 2 && down === 3)
        return { code: 'COUSIN_ONCE_REMOVED_UP', label: isMale ? 'Paman Sepupu' : 'Bibi Sepupu' };
      if (up === 3 && down === 2)
        return { code: 'COUSIN_ONCE_REMOVED_DOWN', label: 'Anak Sepupu' };

      return {
        code: 'BLOOD_RELATIVE',
        label: `Kerabat Sedarah (${up} naik, ${down} turun)`,
      };
    };

    const { code, label } = describeBlood();
    return makeResult(
      true,
      code,
      label,
      `${personA.fullName} adalah ${label} dari ${personB.fullName}.`,
      genDiff,
      fullPath,
    );
  }

  // 4. Marriage / In-Law checks (1 spouse hop)
  const isMale = personA.gender === 'MALE';
  const shortestPath = findShortestPath(personAId, personBId, adj);

  if (!shortestPath) {
    return makeResult(
      false,
      'UNRELATED',
      'Tidak Terhubung',
      `${personA.fullName} dan ${personB.fullName} belum memiliki jalur hubungan di bagan ini.`,
      null,
      [],
    );
  }

  const parentsB = parentsMap.get(personBId) ?? new Set<string>();
  const childrenB = childrenMap.get(personBId) ?? new Set<string>();
  const spousesA = new Set((spousesMap.get(personAId) ?? []).map((s) => s.partnerId));
  const spousesB = new Set((spousesMap.get(personBId) ?? []).map((s) => s.partnerId));

  // Step-parent: A is spouse of B's parent
  for (const pb of parentsB) {
    if (spousesA.has(pb)) {
      const label = isMale ? 'Ayah Tiri' : 'Ibu Tiri';
      return makeResult(
        true,
        'STEP_PARENT',
        label,
        `${personA.fullName} adalah ${label} dari ${personB.fullName}.`,
        1,
        shortestPath,
      );
    }
  }

  // Step-child: B is spouse of A's parent
  const parentsA = parentsMap.get(personAId) ?? new Set<string>();
  for (const pa of parentsA) {
    if (spousesB.has(pa)) {
      return makeResult(
        true,
        'STEP_CHILD',
        'Anak Tiri',
        `${personA.fullName} adalah Anak Tiri dari ${personB.fullName}.`,
        -1,
        shortestPath,
      );
    }
  }

  // Parent-in-law: A is parent of B's spouse
  for (const sb of spousesB) {
    if ((parentsMap.get(sb) ?? new Set()).has(personAId)) {
      const label = isMale ? 'Ayah Mertua' : 'Ibu Mertua';
      return makeResult(
        true,
        'PARENT_IN_LAW',
        label,
        `${personA.fullName} adalah ${label} dari ${personB.fullName}.`,
        1,
        shortestPath,
      );
    }
  }

  // Child-in-law: A is spouse of B's child
  for (const cb of childrenB) {
    if (spousesA.has(cb)) {
      return makeResult(
        true,
        'CHILD_IN_LAW',
        'Menantu',
        `${personA.fullName} adalah Menantu dari ${personB.fullName}.`,
        -1,
        shortestPath,
      );
    }
  }

  // Sibling-in-law: A is spouse of B's sibling, OR sibling of B's spouse
  const getSiblings = (id: string): Set<string> => {
    const sibs = new Set<string>();
    for (const p of parentsMap.get(id) ?? []) {
      for (const c of childrenMap.get(p) ?? []) {
        if (c !== id) sibs.add(c);
      }
    }
    return sibs;
  };

  const siblingsB = getSiblings(personBId);
  for (const sib of siblingsB) {
    if (spousesA.has(sib)) {
      return makeResult(
        true,
        'SIBLING_IN_LAW',
        'Ipar',
        `${personA.fullName} adalah Ipar dari ${personB.fullName}.`,
        0,
        shortestPath,
      );
    }
  }
  for (const sb of spousesB) {
    if (getSiblings(sb).has(personAId)) {
      return makeResult(
        true,
        'SIBLING_IN_LAW',
        'Ipar',
        `${personA.fullName} adalah Ipar dari ${personB.fullName}.`,
        0,
        shortestPath,
      );
    }
  }

  // Uncle/Aunt by marriage: A is spouse of B's parent's sibling
  for (const pb of parentsB) {
    for (const uncleOrAunt of getSiblings(pb)) {
      if (spousesA.has(uncleOrAunt)) {
        const label = isMale ? 'Paman (Menikah)' : 'Bibi (Menikah)';
        return makeResult(
          true,
          'UNCLE_AUNT_IN_LAW',
          label,
          `${personA.fullName} adalah ${label} dari ${personB.fullName}.`,
          1,
          shortestPath,
        );
      }
    }
  }

  // Niece/Nephew by marriage: B is spouse of A's parent's sibling
  for (const pa of parentsA) {
    for (const uncleOrAunt of getSiblings(pa)) {
      if (spousesB.has(uncleOrAunt)) {
        return makeResult(
          true,
          'NIECE_NEPHEW_IN_LAW',
          'Keponakan (Pernikahan)',
          `${personA.fullName} adalah Keponakan (melalui pernikahan) dari ${personB.fullName}.`,
          -1,
          shortestPath,
        );
      }
    }
  }

  // Fallback for distant in-law connection
  return makeResult(
    true,
    'IN_LAW_RELATIVE',
    'Kerabat melalui Pernikahan',
    `${personA.fullName} adalah Kerabat melalui Pernikahan dari ${personB.fullName} (${shortestPath.length - 1} langkah).`,
    null,
    shortestPath,
  );
}
