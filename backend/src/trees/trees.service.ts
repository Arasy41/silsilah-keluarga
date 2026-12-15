import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { fetchAuthorizedTreeGraph } from '../common/graph-query';
import { serializeTree } from '../common/serializers';
import { assertAccess } from '../common/share-access';
import { findRelationship } from '../utils/relationship.util';
import { createDemoTreeForOwner } from './demo-tree.helper';
import { CreateTreeDto } from './dto/create-tree.dto';
import { UpdateTreeDto } from './dto/update-tree.dto';

@Injectable()
export class TreesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(ownerId: string, includeFirstGraph = false) {
    const trees = await this.prisma.tree.findMany({
      where: { ownerId },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        name: true,
        description: true,
        ownerId: true,
        privacy: true,
        shareToken: true,
        isDiscoverable: true,
        createdAt: true,
        _count: { select: { persons: true, unions: true } },
      },
    });

    const serialized = trees.map((t) => ({
      ...serializeTree(t),
      person_count: t._count.persons,
      union_count: t._count.unions,
    }));

    if (!includeFirstGraph) {
      return serialized;
    }

    const firstGraph =
      serialized.length > 0
        ? await fetchAuthorizedTreeGraph(this.prisma, serialized[0].id, {
            ownerId,
            treeId: serialized[0].id,
            requireWrite: false,
          })
        : null;

    return {
      trees: serialized,
      first_graph: firstGraph,
    };
  }

  async create(dto: CreateTreeDto, ownerId: string) {
    const tree = await this.prisma.tree.create({
      data: {
        name: dto.name.trim(),
        description: dto.description?.trim() || null,
        ownerId,
        privacy: dto.privacy ?? 'PRIVATE',
        isDiscoverable: dto.is_discoverable ?? false,
      },
    });
    return serializeTree(tree);
  }

  async createDemo(ownerId: string, returnGraph = false) {
    const tree = await this.prisma.$transaction((tx) => createDemoTreeForOwner(tx, ownerId));
    const base = {
      ...serializeTree(tree),
      person_count: 10,
      union_count: 3,
    };
    if (!returnGraph) {
      return base;
    }
    const graph = await fetchAuthorizedTreeGraph(this.prisma, tree.id);
    return {
      ...base,
      graph,
    };
  }

  async findByShareToken(shareToken: string) {
    const tree = await this.prisma.tree.findUnique({
      where: { shareToken },
      select: { id: true, privacy: true },
    });
    if (!tree) {
      throw new NotFoundException('Tautan silsilah tidak ditemukan atau sudah tidak berlaku.');
    }
    if (tree.privacy === 'PRIVATE') {
      throw new ForbiddenException(
        'Pohon keluarga ini bersifat Private. Minta pemilik untuk mengaktifkan Link-Only atau Edit Bersama.',
      );
    }

    const graph = await fetchAuthorizedTreeGraph(this.prisma, tree.id);
    return {
      ...graph,
      access_mode: tree.privacy === 'LINK_EDIT' ? ('EDIT' as const) : ('VIEW' as const),
    };
  }

  async rotateShareToken(treeId: string, ownerId?: string, shareToken?: string) {
    if (shareToken?.trim()) {
      throw new ForbiddenException('Hanya pemilik workspace yang dapat mereset tautan berbagi.');
    }
    await assertAccess(this.prisma, { ownerId, treeId, requireWrite: true });
    const updated = await this.prisma.tree.update({
      where: { id: treeId },
      data: { shareToken: crypto.randomBytes(16).toString('hex') },
    });
    return serializeTree(updated);
  }

  async findOne(treeId: string, ownerId?: string, shareToken?: string) {
    await assertAccess(this.prisma, { ownerId, shareToken, treeId, requireWrite: false });
    const tree = await this.prisma.tree.findUnique({ where: { id: treeId } });
    if (!tree) {
      throw new NotFoundException(`Pohon keluarga dengan ID ${treeId} tidak ditemukan.`);
    }
    return serializeTree(tree);
  }

  async update(treeId: string, dto: UpdateTreeDto, ownerId?: string, shareToken?: string) {
    if (shareToken?.trim()) {
      throw new ForbiddenException(
        'Hanya pemilik workspace yang dapat mengubah pengaturan atau privasi pohon.',
      );
    }
    await assertAccess(this.prisma, { ownerId, treeId, requireWrite: true });
    const updated = await this.prisma.tree.update({
      where: { id: treeId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description?.trim() || null } : {}),
        ...(dto.privacy !== undefined ? { privacy: dto.privacy } : {}),
        ...(dto.is_discoverable !== undefined ? { isDiscoverable: dto.is_discoverable } : {}),
      },
    });
    return serializeTree(updated);
  }

  async remove(treeId: string, ownerId?: string, shareToken?: string) {
    if (shareToken?.trim()) {
      throw new ForbiddenException('Hanya pemilik workspace yang dapat menghapus pohon keluarga.');
    }
    await assertAccess(this.prisma, { ownerId, treeId, requireWrite: true });
    await this.prisma.tree.delete({ where: { id: treeId } });
    return { deleted: true, id: treeId };
  }

  async getGraph(treeId: string, ownerId?: string, shareToken?: string) {
    return fetchAuthorizedTreeGraph(this.prisma, treeId, {
      ownerId,
      shareToken,
      treeId,
      requireWrite: false,
    });
  }

  async getRelationship(
    treeId: string,
    personAId: string,
    personBId: string,
    ownerId?: string,
    shareToken?: string,
  ) {
    if (!personAId || !personBId) {
      throw new BadRequestException('Parameter query personA dan personB wajib diisi.');
    }

    const [, persons, unions, unionChildren] = await Promise.all([
      assertAccess(this.prisma, { ownerId, shareToken, treeId, requireWrite: false }),
      this.prisma.person.findMany({
        where: { treeId },
        select: { id: true, fullName: true, gender: true, birthDate: true },
      }),
      this.prisma.union.findMany({
        where: { treeId },
        select: { id: true, partner1Id: true, partner2Id: true, status: true },
      }),
      this.prisma.unionChild.findMany({
        where: { union: { treeId } },
        select: { unionId: true, childId: true, relationType: true },
      }),
    ]);

    const hasA = persons.some((p) => p.id === personAId);
    const hasB = persons.some((p) => p.id === personBId);
    if (!hasA || !hasB) {
      throw new NotFoundException('Salah satu atau kedua individu tidak ditemukan di pohon ini.');
    }

    return findRelationship(persons, unions, unionChildren, personAId, personBId);
  }
}
