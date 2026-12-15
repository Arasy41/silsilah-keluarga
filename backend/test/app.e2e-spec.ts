import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';

describe('SilsilahKu API Integration (e2e)', () => {
  let app: INestApplication;
  let createdTreeId: string;
  let person1Id: string;
  let person2Id: string;
  let childId: string;
  let unionId: string;
  let shareToken: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    app.enableCors({ origin: true, credentials: true });
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: false,
        transform: true,
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    if (createdTreeId) {
      await request(app.getHttpServer()).delete(`/api/trees/${createdTreeId}`);
    }
    await app.close();
  });

  it('GET /api/trees returns seeded family tree', async () => {
    const res = await request(app.getHttpServer()).get('/api/trees').expect(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBeGreaterThanOrEqual(1);
    const seeded = res.body.find((t: { name: string }) => t.name === 'Keluarga Besar Bani Ahmad');
    expect(seeded).toBeDefined();
    expect(seeded.person_count).toBe(10);
  });

  it('POST /api/trees creates a new workspace', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/trees')
      .send({
        name: 'Keluarga Uji Integrasi',
        description: 'Tree sementara untuk e2e test',
        privacy: 'PRIVATE',
        is_discoverable: true,
      })
      .expect(201);

    expect(res.body.id).toBeDefined();
    expect(res.body.name).toBe('Keluarga Uji Integrasi');
    expect(res.body.share_token).toBeDefined();
    createdTreeId = res.body.id;
    shareToken = res.body.share_token;
  });

  it('POST /api/trees/:treeId/persons creates person with NIK auto-fill & hashing without leaking raw NIK', async () => {
    // Valid male NIK: 3273011508901234 -> MALE, 1990-08-15, last4: 1234
    const res = await request(app.getHttpServer())
      .post(`/api/trees/${createdTreeId}/persons`)
      .send({
        full_name: 'Fajar Nugroho',
        nik: '3273011508901234',
      })
      .expect(201);

    expect(res.body.id).toBeDefined();
    expect(res.body.gender).toBe('MALE');
    expect(res.body.birth_date).toBe('1990-08-15');
    expect(res.body.nik_last4).toBe('1234');
    expect(res.body.has_nik).toBe(true);
    // Ensure raw NIK and hash are never returned
    expect(res.body.nik).toBeUndefined();
    expect(res.body.nik_hash).toBeUndefined();
    expect(JSON.stringify(res.body)).not.toContain('3273011508901234');
    person1Id = res.body.id;
  });

  it('POST /api/trees/:treeId/persons creates second person with female +40 NIK', async () => {
    // Valid female NIK: day 20 + 40 = 60, month 03, year 1992 -> FEMALE, 1992-03-20
    const res = await request(app.getHttpServer())
      .post(`/api/trees/${createdTreeId}/persons`)
      .send({
        full_name: 'Sari Wulandari',
        nik: '3273016003925678',
      })
      .expect(201);

    expect(res.body.gender).toBe('FEMALE');
    expect(res.body.birth_date).toBe('1992-03-20');
    expect(res.body.nik_last4).toBe('5678');
    person2Id = res.body.id;
  });

  it('POST /api/trees/:treeId/unions creates marriage union between two persons', async () => {
    const res = await request(app.getHttpServer())
      .post(`/api/trees/${createdTreeId}/unions`)
      .send({
        partner1_id: person1Id,
        partner2_id: person2Id,
        status: 'MARRIED',
        marriage_date: '2016-05-10',
      })
      .expect(201);

    expect(res.body.id).toBeDefined();
    expect(res.body.status).toBe('MARRIED');
    unionId = res.body.id;
  });

  it('POST /api/trees/:treeId/persons attaches child directly to union_id', async () => {
    const res = await request(app.getHttpServer())
      .post(`/api/trees/${createdTreeId}/persons`)
      .send({
        full_name: 'Bima Nugroho',
        gender: 'MALE',
        birth_date: '2018-09-01',
        union_id: unionId,
        link_as: 'CHILD',
        relation_type: 'BIOLOGICAL',
        birth_order: 1,
      })
      .expect(201);

    expect(res.body.id).toBeDefined();
    expect(res.body.linked_child.union_id).toBe(unionId);
    childId = res.body.id;
  });

  it('GET /api/trees/:treeId/graph returns persons, unions, union_children without raw NIK', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/trees/${createdTreeId}/graph`)
      .expect(200);

    expect(res.body.tree.id).toBe(createdTreeId);
    expect(res.body.persons).toHaveLength(3);
    expect(res.body.unions).toHaveLength(1);
    expect(res.body.union_children).toHaveLength(1);
    expect(JSON.stringify(res.body)).not.toContain('3273011508901234');
  });

  it('GET /api/trees/:treeId/relationship computes kinship accurately', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/trees/${createdTreeId}/relationship`)
      .query({ personA: person1Id, personB: childId })
      .expect(200);

    expect(res.body.connected).toBe(true);
    expect(res.body.relation_code).toBe('PARENT');
    expect(res.body.label).toBe('Ayah');
  });

  it('PATCH /api/persons/:id updates person details', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/persons/${childId}`)
      .send({
        nickname: 'Dek Bima',
        notes: 'Suka menggambar',
      })
      .expect(200);

    expect(res.body.nickname).toBe('Dek Bima');
    expect(res.body.notes).toBe('Suka menggambar');
  });

  it('GET /api/persons/check-nik-match finds matching NIK across discoverable trees', async () => {
    // Seeded tree has H. Ahmad Wijaya with NIK 3273011205450001 and is_discoverable=true
    const res = await request(app.getHttpServer())
      .get('/api/persons/check-nik-match')
      .query({ nik: '3273011205450001', excludeTreeId: createdTreeId })
      .expect(200);

    expect(res.body.matched).toBe(true);
    expect(res.body.matches[0].full_name).toBe('H. Ahmad Wijaya');
    expect(res.body.matches[0].nik_last4).toBe('0001');
  });

  it('DELETE /api/persons/:id deletes person cleanly', async () => {
    const res = await request(app.getHttpServer())
      .delete(`/api/persons/${childId}`)
      .expect(200);

    expect(res.body.deleted).toBe(true);

    const graphRes = await request(app.getHttpServer())
      .get(`/api/trees/${createdTreeId}/graph`)
      .expect(200);
    expect(graphRes.body.persons).toHaveLength(2);
    expect(graphRes.body.union_children).toHaveLength(0);
  });

  it('Share token blocks PRIVATE, allows read-only on LINK_ONLY, and allows collaborative edit on LINK_EDIT', async () => {
    // 1. PRIVATE blocks share lookup
    await request(app.getHttpServer())
      .get(`/api/trees/share/${shareToken}`)
      .expect(403);

    // 2. Switch to LINK_ONLY -> lookup succeeds with access_mode VIEW, writes blocked
    await request(app.getHttpServer())
      .patch(`/api/trees/${createdTreeId}`)
      .send({ privacy: 'LINK_ONLY' })
      .expect(200);

    const viewShare = await request(app.getHttpServer())
      .get(`/api/trees/share/${shareToken}`)
      .expect(200);
    expect(viewShare.body.access_mode).toBe('VIEW');

    await request(app.getHttpServer())
      .post(`/api/trees/${createdTreeId}/persons`)
      .set('x-share-token', shareToken)
      .send({ full_name: 'Guest Blocked', gender: 'MALE' })
      .expect(403);

    // 3. Switch to LINK_EDIT -> lookup succeeds with access_mode EDIT, guest can add/edit/delete without login
    await request(app.getHttpServer())
      .patch(`/api/trees/${createdTreeId}`)
      .send({ privacy: 'LINK_EDIT' })
      .expect(200);

    const editShare = await request(app.getHttpServer())
      .get(`/api/trees/share/${shareToken}`)
      .expect(200);
    expect(editShare.body.access_mode).toBe('EDIT');

    const guestCreated = await request(app.getHttpServer())
      .post(`/api/trees/${createdTreeId}/persons`)
      .set('x-share-token', shareToken)
      .send({ full_name: 'Kolaborator Tamu', gender: 'FEMALE' })
      .expect(201);
    expect(guestCreated.body.full_name).toBe('Kolaborator Tamu');

    // Guest cannot change tree privacy via share token
    await request(app.getHttpServer())
      .patch(`/api/trees/${createdTreeId}`)
      .set('x-share-token', shareToken)
      .send({ privacy: 'PRIVATE' })
      .expect(403);

    // Guest can delete the person they added
    await request(app.getHttpServer())
      .delete(`/api/persons/${guestCreated.body.id}`)
      .set('x-share-token', shareToken)
      .expect(200);

    // 4. Rotate share token invalidates old token
    const rotated = await request(app.getHttpServer())
      .post(`/api/trees/${createdTreeId}/rotate-share-token`)
      .expect(201);
    expect(rotated.body.share_token).not.toBe(shareToken);

    await request(app.getHttpServer())
      .get(`/api/trees/share/${shareToken}`)
      .expect(404);
  });
});
