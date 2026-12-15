import * as crypto from 'crypto';
import { Prisma } from '@prisma/client';
import { hashNIK } from '../utils/nik.util';

function d(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

export async function createDemoTreeForOwner(
  tx: Prisma.TransactionClient,
  ownerId: string,
) {
  const secret =
    process.env.NIK_HASH_SECRET ??
    'silsilahku-dev-pepper-change-in-production-9f8e7d6c5b4a3210';

  const tree = await tx.tree.create({
    data: {
      name: 'Keluarga Besar Bani Ahmad',
      description: 'Contoh silsilah 3 generasi keluarga H. Ahmad Wijaya & Hj. Siti Aminah',
      ownerId,
      privacy: 'PRIVATE',
      isDiscoverable: false,
    },
  });

  const ids = {
    kakek: crypto.randomUUID(),
    nenek: crypto.randomUUID(),
    anak1: crypto.randomUUID(),
    pasangan1: crypto.randomUUID(),
    anak2: crypto.randomUUID(),
    pasangan2: crypto.randomUUID(),
    cucu1: crypto.randomUUID(),
    cucu2: crypto.randomUUID(),
    cucu3: crypto.randomUUID(),
    cucu4: crypto.randomUUID(),
    unionGen1: crypto.randomUUID(),
    unionGen2A: crypto.randomUUID(),
    unionGen2B: crypto.randomUUID(),
  };

  const kakekNik = hashNIK('3273011205450001', secret);
  const nenekNik = hashNIK('3273014311480002', secret);
  const anak1Nik = hashNIK('3273011003700003', secret);
  const anak2Nik = hashNIK('3273015409750005', secret);

  await tx.person.createMany({
    data: [
      {
        id: ids.kakek,
        treeId: tree.id,
        fullName: 'H. Ahmad Wijaya',
        nickname: 'Kakek Ahmad',
        gender: 'MALE',
        birthDate: d('1945-05-12'),
        deathDate: d('2021-08-19'),
        isAlive: false,
        nikHash: kakekNik.nikHash,
        nikLast4: kakekNik.nikLast4,
        notes: 'Pendiri keluarga besar Bani Ahmad, pensiunan guru di Bandung.',
      },
      {
        id: ids.nenek,
        treeId: tree.id,
        fullName: 'Hj. Siti Aminah',
        nickname: 'Nenek Siti',
        gender: 'FEMALE',
        birthDate: d('1948-11-03'),
        isAlive: true,
        nikHash: nenekNik.nikHash,
        nikLast4: nenekNik.nikLast4,
        notes: 'Ibu rumah tangga, gemar berkebun dan memasak.',
      },
      {
        id: ids.anak1,
        treeId: tree.id,
        fullName: 'Budi Santoso',
        nickname: 'Om Budi',
        gender: 'MALE',
        birthDate: d('1970-03-10'),
        isAlive: true,
        nikHash: anak1Nik.nikHash,
        nikLast4: anak1Nik.nikLast4,
        notes: 'Anak pertama, berdomisili di Jakarta.',
      },
      {
        id: ids.pasangan1,
        treeId: tree.id,
        fullName: 'Ratna Dewi',
        nickname: 'Tante Ratna',
        gender: 'FEMALE',
        birthDate: d('1973-07-22'),
        isAlive: true,
        notes: 'Menantu pertama.',
      },
      {
        id: ids.anak2,
        treeId: tree.id,
        fullName: 'Dewi Lestari',
        nickname: 'Tante Dewi',
        gender: 'FEMALE',
        birthDate: d('1975-09-14'),
        isAlive: true,
        nikHash: anak2Nik.nikHash,
        nikLast4: anak2Nik.nikLast4,
        notes: 'Anak kedua, arsitek di Surabaya.',
      },
      {
        id: ids.pasangan2,
        treeId: tree.id,
        fullName: 'Hendra Gunawan',
        nickname: 'Om Hendra',
        gender: 'MALE',
        birthDate: d('1974-01-30'),
        isAlive: true,
        notes: 'Mantan suami Dewi Lestari.',
      },
      {
        id: ids.cucu1,
        treeId: tree.id,
        fullName: 'Andi Pratama',
        nickname: 'Andi',
        gender: 'MALE',
        birthDate: d('1998-06-01'),
        isAlive: true,
        notes: 'Software Engineer.',
      },
      {
        id: ids.cucu2,
        treeId: tree.id,
        fullName: 'Putri Ayu',
        nickname: 'Putri',
        gender: 'FEMALE',
        birthDate: d('2002-02-18'),
        isAlive: true,
        notes: 'Mahasiswa Kedokteran.',
      },
      {
        id: ids.cucu3,
        treeId: tree.id,
        fullName: 'Rizky Ramadhan',
        nickname: 'Rizky',
        gender: 'MALE',
        birthDate: d('2000-11-11'),
        isAlive: true,
        notes: 'Desainer Produk.',
      },
      {
        id: ids.cucu4,
        treeId: tree.id,
        fullName: 'Nadia Safira',
        nickname: 'Nadia',
        gender: 'FEMALE',
        birthDate: d('2005-04-25'),
        isAlive: true,
        notes: 'Mahasiswa Desain Komunikasi Visual.',
      },
    ],
  });

  await tx.union.createMany({
    data: [
      {
        id: ids.unionGen1,
        treeId: tree.id,
        partner1Id: ids.kakek,
        partner2Id: ids.nenek,
        status: 'WIDOWED',
        marriageDate: d('1968-06-15'),
      },
      {
        id: ids.unionGen2A,
        treeId: tree.id,
        partner1Id: ids.anak1,
        partner2Id: ids.pasangan1,
        status: 'MARRIED',
        marriageDate: d('1996-08-17'),
      },
      {
        id: ids.unionGen2B,
        treeId: tree.id,
        partner1Id: ids.anak2,
        partner2Id: ids.pasangan2,
        status: 'DIVORCED',
        marriageDate: d('1999-05-20'),
      },
    ],
  });

  await tx.unionChild.createMany({
    data: [
      { unionId: ids.unionGen1, childId: ids.anak1, relationType: 'BIOLOGICAL', birthOrder: 1 },
      { unionId: ids.unionGen1, childId: ids.anak2, relationType: 'BIOLOGICAL', birthOrder: 2 },
      { unionId: ids.unionGen2A, childId: ids.cucu1, relationType: 'BIOLOGICAL', birthOrder: 1 },
      { unionId: ids.unionGen2A, childId: ids.cucu2, relationType: 'BIOLOGICAL', birthOrder: 2 },
      { unionId: ids.unionGen2B, childId: ids.cucu3, relationType: 'BIOLOGICAL', birthOrder: 1 },
      { unionId: ids.unionGen2B, childId: ids.cucu4, relationType: 'BIOLOGICAL', birthOrder: 2 },
    ],
  });

  return tree;
}
