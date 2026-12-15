import { findRelationship, RelPerson, RelUnion, RelUnionChild } from './relationship.util';

describe('Relationship Finder Utility', () => {
  // 3-generation family fixture + 1 disconnected outsider
  const persons: RelPerson[] = [
    { id: 'kakek', fullName: 'H. Ahmad', gender: 'MALE', birthDate: '1945-05-12' },
    { id: 'nenek', fullName: 'Hj. Siti', gender: 'FEMALE', birthDate: '1948-11-03' },
    { id: 'budi', fullName: 'Budi Santoso', gender: 'MALE', birthDate: '1970-03-10' },
    { id: 'ratna', fullName: 'Ratna Dewi', gender: 'FEMALE', birthDate: '1973-07-22' },
    { id: 'dewi', fullName: 'Dewi Lestari', gender: 'FEMALE', birthDate: '1975-09-14' },
    { id: 'hendra', fullName: 'Hendra Gunawan', gender: 'MALE', birthDate: '1974-01-30' },
    { id: 'andi', fullName: 'Andi Pratama', gender: 'MALE', birthDate: '1998-06-01' },
    { id: 'putri', fullName: 'Putri Ayu', gender: 'FEMALE', birthDate: '2002-02-18' },
    { id: 'rizky', fullName: 'Rizky Ramadhan', gender: 'MALE', birthDate: '2000-11-11' },
    { id: 'orang-lain', fullName: 'Tamu Tak Terhubung', gender: 'MALE', birthDate: '1990-01-01' },
  ];

  const unions: RelUnion[] = [
    { id: 'u1', partner1Id: 'kakek', partner2Id: 'nenek', status: 'WIDOWED' },
    { id: 'u2', partner1Id: 'budi', partner2Id: 'ratna', status: 'MARRIED' },
    { id: 'u3', partner1Id: 'dewi', partner2Id: 'hendra', status: 'DIVORCED' },
  ];

  const unionChildren: RelUnionChild[] = [
    { unionId: 'u1', childId: 'budi' },
    { unionId: 'u1', childId: 'dewi' },
    { unionId: 'u2', childId: 'andi' },
    { unionId: 'u2', childId: 'putri' },
    { unionId: 'u3', childId: 'rizky' },
  ];

  it('detects self', () => {
    const res = findRelationship(persons, unions, unionChildren, 'budi', 'budi');
    expect(res.relation_code).toBe('SELF');
    expect(res.label).toBe('Diri Sendiri');
  });

  it('detects spouse and ex-spouse', () => {
    const married = findRelationship(persons, unions, unionChildren, 'budi', 'ratna');
    expect(married.relation_code).toBe('SPOUSE');
    expect(married.label).toBe('Suami');

    const divorced = findRelationship(persons, unions, unionChildren, 'dewi', 'hendra');
    expect(divorced.relation_code).toBe('EX_SPOUSE');
    expect(divorced.label).toBe('Mantan Istri');
  });

  it('detects parent and child', () => {
    const father = findRelationship(persons, unions, unionChildren, 'budi', 'andi');
    expect(father.relation_code).toBe('PARENT');
    expect(father.label).toBe('Ayah');

    const daughter = findRelationship(persons, unions, unionChildren, 'putri', 'ratna');
    expect(daughter.relation_code).toBe('CHILD');
    expect(daughter.label).toBe('Anak Perempuan');
  });

  it('detects grandparent and grandchild', () => {
    const gp = findRelationship(persons, unions, unionChildren, 'kakek', 'rizky');
    expect(gp.relation_code).toBe('GRANDPARENT');
    expect(gp.label).toBe('Kakek');

    const gc = findRelationship(persons, unions, unionChildren, 'andi', 'nenek');
    expect(gc.relation_code).toBe('GRANDCHILD');
    expect(gc.label).toBe('Cucu');
  });

  it('detects older and younger siblings', () => {
    const older = findRelationship(persons, unions, unionChildren, 'budi', 'dewi');
    expect(older.relation_code).toBe('OLDER_SIBLING');
    expect(older.label).toBe('Kakak Kandung');

    const younger = findRelationship(persons, unions, unionChildren, 'putri', 'andi');
    expect(younger.relation_code).toBe('YOUNGER_SIBLING');
    expect(younger.label).toBe('Adik Kandung');
  });

  it('detects uncle/aunt and niece/nephew', () => {
    const uncle = findRelationship(persons, unions, unionChildren, 'budi', 'rizky');
    expect(uncle.relation_code).toBe('UNCLE_AUNT');
    expect(uncle.label).toBe('Paman');

    const aunt = findRelationship(persons, unions, unionChildren, 'dewi', 'andi');
    expect(aunt.relation_code).toBe('UNCLE_AUNT');
    expect(aunt.label).toBe('Tante');

    const nephew = findRelationship(persons, unions, unionChildren, 'rizky', 'budi');
    expect(nephew.relation_code).toBe('NIECE_NEPHEW');
    expect(nephew.label).toBe('Keponakan');
  });

  it('detects cousins (Sepupu)', () => {
    const cousin = findRelationship(persons, unions, unionChildren, 'andi', 'rizky');
    expect(cousin.relation_code).toBe('COUSIN');
    expect(cousin.label).toBe('Sepupu');
    expect(cousin.sentence).toContain('Sepupu');
  });

  it('detects in-law relationships (Mertua, Menantu, Ipar, Tante Menikah)', () => {
    const mertua = findRelationship(persons, unions, unionChildren, 'kakek', 'ratna');
    expect(mertua.relation_code).toBe('PARENT_IN_LAW');
    expect(mertua.label).toBe('Ayah Mertua');

    const menantu = findRelationship(persons, unions, unionChildren, 'ratna', 'nenek');
    expect(menantu.relation_code).toBe('CHILD_IN_LAW');
    expect(menantu.label).toBe('Menantu');

    const ipar = findRelationship(persons, unions, unionChildren, 'ratna', 'dewi');
    expect(ipar.relation_code).toBe('SIBLING_IN_LAW');
    expect(ipar.label).toBe('Ipar');

    const tanteMenikah = findRelationship(persons, unions, unionChildren, 'ratna', 'rizky');
    expect(tanteMenikah.relation_code).toBe('UNCLE_AUNT_IN_LAW');
    expect(tanteMenikah.label).toBe('Tante (Menikah)');
  });

  it('handles disconnected persons gracefully', () => {
    const res = findRelationship(persons, unions, unionChildren, 'andi', 'orang-lain');
    expect(res.connected).toBe(false);
    expect(res.relation_code).toBe('UNRELATED');
  });
});
