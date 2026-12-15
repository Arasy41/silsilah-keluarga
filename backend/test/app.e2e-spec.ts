import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import * as crypto from 'crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module';

describe('SilsilahKu API Integration (e2e)', () => {
  let app: INestApplication;
  const ownerA = crypto.randomUUID();
  const ownerB = crypto.randomUUID();

  let createdTreeId: string;
  let demoTreeId: string;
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
      await request(app.getHttpServer())
        .delete(`/api/trees/${createdTreeId}`)
        .set('x-owner-id', ownerA);
    }
    if (demoTreeId) {
      await request(app.getHttpServer())
        .delete(`/api/trees/${demoTreeId}`)
        .set('x-owner-id', ownerB);
    }
    await app.close();
  });

  it('rejects workspace requests without valid x-owner-id with HTTP 401', async () => {
    await request(app.getHttpServer()).get('/api/trees').expect(401);
    await request(app.getHttpServer())
      .get('/api/trees')
      .set('x-owner-id', 'not-a-valid-uuid')
      .expect(401);
  });

  it('GET /api/trees returns empty list for a brand new owner_id', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/trees')
      .set('x-owner-id', ownerA)
      .expect(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body).toHaveLength(0);
  });

  it('POST /api/trees creates a new workspace owned by x-owner-id', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/trees')
      .set('x-owner-id', ownerA)
      .send({
        name: 'Keluarga Uji Integrasi',
        description: 'Tree sementara untuk e2e test',
        privacy: 'PRIVATE',
        is_discoverable: true,
      })
      .expect(201);

    expect(res.body.id).toBeDefined();
    expect(res.body.name).toBe('Keluarga Uji Integrasi');
    expect(res.body.owner_id).toBe(ownerA);
    expect(res.body.share_token).toBeDefined();
    createdTreeId = res.body.id;
    shareToken = res.body.share_token;
  });

  it('isolates trees between ownerA and ownerB and returns HTTP 403 on cross-owner access', async () => {
    const listB = await request(app.getHttpServer())
      .get('/api/trees')
      .set('x-owner-id', ownerB)
      .expect(200);
    expect(listB.body.some((t: { id: string }) => t.id === createdTreeId)).toBe(false);

    await request(app.getHttpServer())
      .get(`/api/trees/${createdTreeId}/graph`)
      .set('x-owner-id', ownerB)
      .expect(403);

    await request(app.getHttpServer())
      .patch(`/api/trees/${createdTreeId}`)
      .set('x-owner-id', ownerB)
      .send({ name: 'Dibajak' })
      .expect(403);

    await request(app.getHttpServer())
      .delete(`/api/trees/${createdTreeId}`)
      .set('x-owner-id', ownerB)
      .expect(403);
  });

  it('POST /api/trees/demo creates a 3-generation demo tree for ownerB and supports returnGraph=true & includeFirstGraph=true', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/trees/demo?returnGraph=true')
      .set('x-owner-id', ownerB)
      .expect(201);

    expect(res.body.id).toBeDefined();
    expect(res.body.owner_id).toBe(ownerB);
    expect(res.body.person_count).toBe(10);
    expect(res.body.union_count).toBe(3);
    expect(res.body.graph).toBeDefined();
    expect(res.body.graph.persons).toHaveLength(10);
    expect(res.body.graph.unions).toHaveLength(3);
    demoTreeId = res.body.id;

    const initialLoadRes = await request(app.getHttpServer())
      .get('/api/trees?includeFirstGraph=true')
      .set('x-owner-id', ownerB)
      .expect(200);
    expect(initialLoadRes.body.trees).toHaveLength(1);
    expect(initialLoadRes.body.first_graph.persons).toHaveLength(10);
    expect(initialLoadRes.body.first_graph.unions).toHaveLength(3);
  });

  it('POST /api/trees/:treeId/persons creates person with NIK auto-fill & hashing without leaking raw NIK', async () => {
    const res = await request(app.getHttpServer())
      .post(`/api/trees/${createdTreeId}/persons`)
      .set('x-owner-id', ownerA)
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
    expect(res.body.nik).toBeUndefined();
    expect(res.body.nik_hash).toBeUndefined();
    expect(JSON.stringify(res.body)).not.toContain('3273011508901234');
    person1Id = res.body.id;
  });

  it('POST /api/trees/:treeId/persons creates second person with female +40 NIK', async () => {
    const res = await request(app.getHttpServer())
      .post(`/api/trees/${createdTreeId}/persons`)
      .set('x-owner-id', ownerA)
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
      .set('x-owner-id', ownerA)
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
      .set('x-owner-id', ownerA)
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
      .set('x-owner-id', ownerA)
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
      .set('x-owner-id', ownerA)
      .query({ personA: person1Id, personB: childId })
      .expect(200);

    expect(res.body.connected).toBe(true);
    expect(res.body.relation_code).toBe('PARENT');
    expect(res.body.label).toBe('Ayah');
  });

  it('PATCH /api/persons/:id updates person details', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/persons/${childId}`)
      .set('x-owner-id', ownerA)
      .send({
        nickname: 'Dek Bima',
        notes: 'Suka menggambar',
      })
      .expect(200);

    expect(res.body.nickname).toBe('Dek Bima');
    expect(res.body.notes).toBe('Suka menggambar');
  });

  it('GET /api/persons/check-nik-match finds matching NIK across discoverable trees', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/persons/check-nik-match')
      .set('x-owner-id', ownerA)
      .query({ nik: '3273011205450001', excludeTreeId: createdTreeId })
      .expect(200);

    expect(res.body.matched).toBe(true);
    expect(res.body.matches[0].full_name).toBe('H. Ahmad Wijaya');
    expect(res.body.matches[0].nik_last4).toBe('0001');
  });

  it('DELETE /api/persons/:id deletes person cleanly', async () => {
    const res = await request(app.getHttpServer())
      .delete(`/api/persons/${childId}`)
      .set('x-owner-id', ownerA)
      .expect(200);

    expect(res.body.deleted).toBe(true);

    const graphRes = await request(app.getHttpServer())
      .get(`/api/trees/${createdTreeId}/graph`)
      .set('x-owner-id', ownerA)
      .expect(200);
    expect(graphRes.body.persons).toHaveLength(2);
    expect(graphRes.body.union_children).toHaveLength(0);
  });

  it('Share token works WITHOUT x-owner-id: blocks PRIVATE, read-only LINK_ONLY, collaborative LINK_EDIT', async () => {
    await request(app.getHttpServer())
      .get(`/api/trees/share/${shareToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .patch(`/api/trees/${createdTreeId}`)
      .set('x-owner-id', ownerA)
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

    await request(app.getHttpServer())
      .patch(`/api/trees/${createdTreeId}`)
      .set('x-owner-id', ownerA)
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

    await request(app.getHttpServer())
      .patch(`/api/trees/${createdTreeId}`)
      .set('x-share-token', shareToken)
      .send({ privacy: 'PRIVATE' })
      .expect(403);

    await request(app.getHttpServer())
      .delete(`/api/persons/${guestCreated.body.id}`)
      .set('x-share-token', shareToken)
      .expect(200);

    const rotated = await request(app.getHttpServer())
      .post(`/api/trees/${createdTreeId}/rotate-share-token`)
      .set('x-owner-id', ownerA)
      .expect(201);
    expect(rotated.body.share_token).not.toBe(shareToken);

    await request(app.getHttpServer())
      .get(`/api/trees/share/${shareToken}`)
      .expect(404);
  });

  it('POST /api/trees/:treeId/relations/link links standalone existing persons without duplicating & prevents cycles', async () => {
    const orphanA = await request(app.getHttpServer())
      .post(`/api/trees/${createdTreeId}/persons`)
      .set('x-owner-id', ownerA)
      .send({ full_name: 'Kakek Terpisah', gender: 'MALE' })
      .expect(201);

    const orphanB = await request(app.getHttpServer())
      .post(`/api/trees/${createdTreeId}/persons`)
      .set('x-owner-id', ownerA)
      .send({ full_name: 'Cucu Terpisah', gender: 'FEMALE' })
      .expect(201);

    // Link orphanB as CHILD of orphanA (creates single-parent union + child link atomically)
    const linkChildRes = await request(app.getHttpServer())
      .post(`/api/trees/${createdTreeId}/relations/link`)
      .set('x-owner-id', ownerA)
      .send({
        source_person_id: orphanA.body.id,
        target_person_id: orphanB.body.id,
        relation: 'CHILD',
        relation_type: 'BIOLOGICAL',
      })
      .expect(201);

    expect(linkChildRes.body.linked).toBe(true);
    expect(
      linkChildRes.body.graph.union_children.some(
        (uc: { child_id: string }) => uc.child_id === orphanB.body.id,
      ),
    ).toBe(true);

    // Reject ancestor-as-child cycle (cannot make orphanA a child of orphanB)
    await request(app.getHttpServer())
      .post(`/api/trees/${createdTreeId}/relations/link`)
      .set('x-owner-id', ownerA)
      .send({
        source_person_id: orphanB.body.id,
        target_person_id: orphanA.body.id,
        relation: 'CHILD',
      })
      .expect(400);

    // Move orphanB to unionId created earlier via replace_existing_parents
    const moveRes = await request(app.getHttpServer())
      .post(`/api/trees/${createdTreeId}/relations/link`)
      .set('x-owner-id', ownerA)
      .send({
        source_person_id: person1Id,
        target_person_id: orphanB.body.id,
        relation: 'CHILD',
        union_id: unionId,
        replace_existing_parents: true,
      })
      .expect(201);

    const orphanBLinks = moveRes.body.graph.union_children.filter(
      (uc: { child_id: string }) => uc.child_id === orphanB.body.id,
    );
    expect(orphanBLinks).toHaveLength(1);
    expect(orphanBLinks[0].union_id).toBe(unionId);

    // Unlink orphanB from unionId
    const unlinkRes = await request(app.getHttpServer())
      .delete(`/api/unions/${unionId}/children/${orphanB.body.id}?returnGraph=true`)
      .set('x-owner-id', ownerA)
      .expect(200);
    expect(unlinkRes.body.deleted).toBe(true);
    expect(
      unlinkRes.body.graph.union_children.some(
        (uc: { child_id: string }) => uc.child_id === orphanB.body.id,
      ),
    ).toBe(false);
  });
});
