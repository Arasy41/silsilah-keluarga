import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { hashNIK } from '../src/utils/nik.util';

const prisma = new PrismaClient();

const DEFAULT_TREE_ID = '11111111-1111-4111-8111-111111111111';
const DEFAULT_OWNER_ID = '00000000-0000-4000-8000-000000000001';

const IDS = {
  // Generasi 1 (Kakek - Nenek)
  kakek: '20000000-0000-4000-8000-000000000001',
  nenek: '20000000-0000-4000-8000-000000000002',
  // Generasi 2 (2 Anak & Pasangan)
  anak1: '20000000-0000-4000-8000-000000000003',
  pasangan1: '20000000-0000-4000-8000-000000000004',
  anak2: '20000000-0000-4000-8000-000000000005',
  pasangan2: '20000000-0000-4000-8000-000000000006',
  // Generasi 3 (4 Cucu)
  cucu1: '20000000-0000-4000-8000-000000000007',
  cucu2: '20000000-0000-4000-8000-000000000008',
  cucu3: '20000000-0000-4000-8000-000000000009',
  cucu4: '20000000-0000-4000-8000-000000000010',
  // Unions
  unionGen1: '30000000-0000-4000-8000-000000000001',
  unionGen2A: '30000000-0000-4000-8000-000000000002',
  unionGen2B: '30000000-0000-4000-8000-000000000003',
};

function d(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

async function main() {
  const secret = process.env.NIK_HASH_SECRET ?? 'silsilahku-dev-pepper-change-in-production-9f8e7d6c5b4a3210';

  // Clean existing default seeded tree for idempotency
  await prisma.tree.deleteMany({ where: { id: DEFAULT_TREE_ID } });

  const tree = await prisma.tree.create({
    data: {
      id: DEFAULT_TREE_ID,
      name: 'Keluarga Besar Bani Ahmad',
      description: 'Silsilah 3 generasi keluarga besar H. Ahmad Wijaya & Hj. Siti Aminah',
      ownerId: DEFAULT_OWNER_ID,
      privacy: 'LINK_ONLY',
      isDiscoverable: true,
    },
  });

  const kakekNik = hashNIK('3273011205450001', secret);
  const nenekNik = hashNIK('3273014311480002', secret);
  const anak1Nik = hashNIK('3273011003700003', secret);
  const anak2Nik = hashNIK('3273015409750005', secret);

  await prisma.person.createMany({
    data: [
      {
        id: IDS.kakek,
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
        id: IDS.nenek,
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
        id: IDS.anak1,
        treeId: tree.id,
        fullName: 'Budi Santoso',
        nickname: 'Mas Budi',
        gender: 'MALE',
        birthDate: d('1970-03-10'),
        isAlive: true,
        nikHash: anak1Nik.nikHash,
        nikLast4: anak1Nik.nikLast4,
        notes: 'Anak pertama, berdomisili di Jakarta.',
      },
      {
        id: IDS.pasangan1,
        treeId: tree.id,
        fullName: 'Ratna Dewi',
        nickname: 'Mbak Ratna',
        gender: 'FEMALE',
        birthDate: d('1973-07-22'),
        isAlive: true,
        notes: 'Menantu pertama.',
      },
      {
        id: IDS.anak2,
        treeId: tree.id,
        fullName: 'Dewi Lestari',
        nickname: 'Mbak Dewi',
        gender: 'FEMALE',
        birthDate: d('1975-09-14'),
        isAlive: true,
        nikHash: anak2Nik.nikHash,
        nikLast4: anak2Nik.nikLast4,
        notes: 'Anak kedua, arsitek di Surabaya.',
      },
      {
        id: IDS.pasangan2,
        treeId: tree.id,
        fullName: 'Hendra Gunawan',
        nickname: 'Mas Hendra',
        gender: 'MALE',
        birthDate: d('1974-01-30'),
        isAlive: true,
        notes: 'Mantan suami Dewi Lestari.',
      },
      {
        id: IDS.cucu1,
        treeId: tree.id,
        fullName: 'Andi Pratama',
        nickname: 'Andi',
        gender: 'MALE',
        birthDate: d('1998-06-01'),
        isAlive: true,
        notes: 'Software Engineer.',
      },
      {
        id: IDS.cucu2,
        treeId: tree.id,
        fullName: 'Putri Ayu',
        nickname: 'Putri',
        gender: 'FEMALE',
        birthDate: d('2002-02-18'),
        isAlive: true,
        notes: 'Mahasiswa Kedokteran.',
      },
      {
        id: IDS.cucu3,
        treeId: tree.id,
        fullName: 'Rizky Ramadhan',
        nickname: 'Rizky',
        gender: 'MALE',
        birthDate: d('2000-11-11'),
        isAlive: true,
        notes: 'Desainer Produk.',
      },
      {
        id: IDS.cucu4,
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

  await prisma.union.createMany({
    data: [
      {
        id: IDS.unionGen1,
        treeId: tree.id,
        partner1Id: IDS.kakek,
        partner2Id: IDS.nenek,
        status: 'WIDOWED',
        marriageDate: d('1968-06-15'),
      },
      {
        id: IDS.unionGen2A,
        treeId: tree.id,
        partner1Id: IDS.anak1,
        partner2Id: IDS.pasangan1,
        status: 'MARRIED',
        marriageDate: d('1996-08-17'),
      },
      {
        id: IDS.unionGen2B,
        treeId: tree.id,
        partner1Id: IDS.anak2,
        partner2Id: IDS.pasangan2,
        status: 'DIVORCED',
        marriageDate: d('1999-05-20'),
      },
    ],
  });

  await prisma.unionChild.createMany({
    data: [
      { unionId: IDS.unionGen1, childId: IDS.anak1, relationType: 'BIOLOGICAL', birthOrder: 1 },
      { unionId: IDS.unionGen1, childId: IDS.anak2, relationType: 'BIOLOGICAL', birthOrder: 2 },
      { unionId: IDS.unionGen2A, childId: IDS.cucu1, relationType: 'BIOLOGICAL', birthOrder: 1 },
      { unionId: IDS.unionGen2A, childId: IDS.cucu2, relationType: 'BIOLOGICAL', birthOrder: 2 },
      { unionId: IDS.unionGen2B, childId: IDS.cucu3, relationType: 'BIOLOGICAL', birthOrder: 1 },
      { unionId: IDS.unionGen2B, childId: IDS.cucu4, relationType: 'BIOLOGICAL', birthOrder: 2 },
    ],
  });

  console.log(`Seed complete: "${tree.name}" (${tree.id}) with 10 persons, 3 unions, 6 children links.`);
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
