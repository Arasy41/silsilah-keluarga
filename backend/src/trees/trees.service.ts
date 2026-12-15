import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import * as crypto from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import {
  serializePerson,
  serializeTree,
  serializeUnion,
  serializeUnionChild,
} from '../common/serializers';
import { findRelationship } from '../utils/relationship.util';
import { CreateTreeDto } from './dto/create-tree.dto';
import { UpdateTreeDto } from './dto/update-tree.dto';

@Injectable()
export class TreesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll() {
    const trees = await this.prisma.tree.findMany({
      orderBy: { createdAt: 'asc' },
      include: {
        _count: { select: { persons: true, unions: true } },
      },
    });
    return trees.map((t) => ({
      ...serializeTree(t),
      person_count: t._count.persons,
      union_count: t._count.unions,
    }));
  }

  async create(dto: CreateTreeDto) {
    const tree = await this.prisma.tree.create({
      data: {
        name: dto.name.trim(),
        description: dto.description?.trim() || null,
        ownerId: dto.owner_id ?? crypto.randomUUID(),
        privacy: dto.privacy ?? 'PRIVATE',
        isDiscoverable: dto.is_discoverable ?? false,
      },
    });
    return serializeTree(tree);
  }

  async findOne(treeId: string) {
    const tree = await this.prisma.tree.findUnique({ where: { id: treeId } });
    if (!tree) {
      throw new NotFoundException(`Pohon keluarga dengan ID ${treeId} tidak ditemukan.`);
    }
    return serializeTree(tree);
  }

  async update(treeId: string, dto: UpdateTreeDto) {
    await this.findOne(treeId);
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

  async remove(treeId: string) {
    await this.findOne(treeId);
    await this.prisma.tree.delete({ where: { id: treeId } });
    return { deleted: true, id: treeId };
  }

  async getGraph(treeId: string) {
    const tree = await this.prisma.tree.findUnique({ where: { id: treeId } });
    if (!tree) {
      throw new NotFoundException(`Pohon keluarga dengan ID ${treeId} tidak ditemukan.`);
    }

    const [persons, unions] = await Promise.all([
      this.prisma.person.findMany({
        where: { treeId },
        orderBy: [{ birthDate: 'asc' }, { createdAt: 'asc' }],
      }),
      this.prisma.union.findMany({
        where: { treeId },
        orderBy: { createdAt: 'asc' },
      }),
    ]);

    const unionIds = unions.map((u) => u.id);
    const unionChildren =
      unionIds.length > 0
        ? await this.prisma.unionChild.findMany({
            where: { unionId: { in: unionIds } },
            orderBy: [{ birthOrder: 'asc' }, { id: 'asc' }],
          })
        : [];

    return {
      tree: serializeTree(tree),
      persons: persons.map(serializePerson),
      unions: unions.map(serializeUnion),
      union_children: unionChildren.map(serializeUnionChild),
    };
  }

  async getRelationship(treeId: string, personAId: string, personBId: string) {
    if (!personAId || !personBId) {
      throw new BadRequestException('Parameter query personA dan personB wajib diisi.');
    }

    const tree = await this.prisma.tree.findUnique({ where: { id: treeId } });
    if (!tree) {
      throw new NotFoundException(`Pohon keluarga dengan ID ${treeId} tidak ditemukan.`);
    }

    const [persons, unions] = await Promise.all([
      this.prisma.person.findMany({ where: { treeId } }),
      this.prisma.union.findMany({ where: { treeId } }),
    ]);

    const unionIds = unions.map((u) => u.id);
    const unionChildren =
      unionIds.length > 0
        ? await this.prisma.unionChild.findMany({ where: { unionId: { in: unionIds } } })
        : [];

    const hasA = persons.some((p) => p.id === personAId);
    const hasB = persons.some((p) => p.id === personBId);
    if (!hasA || !hasB) {
      throw new NotFoundException('Salah satu atau kedua individu tidak ditemukan di pohon ini.');
    }

    return findRelationship(
      persons.map((p) => ({
        id: p.id,
        fullName: p.fullName,
        gender: p.gender,
        birthDate: p.birthDate,
      })),
      unions.map((u) => ({
        id: u.id,
        partner1Id: u.partner1Id,
        partner2Id: u.partner2Id,
        status: u.status,
      })),
      unionChildren.map((uc) => ({
        unionId: uc.unionId,
        childId: uc.childId,
        relationType: uc.relationType,
      })),
      personAId,
      personBId,
    );
  }
}
