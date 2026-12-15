import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { fetchAuthorizedTreeGraph } from '../common/graph-query';
import { serializeUnion, serializeUnionChild } from '../common/serializers';
import { assertAccess, verifyTreeAccessMeta } from '../common/share-access';
import { CreateUnionDto } from './dto/create-union.dto';
import { UpdateUnionDto } from './dto/update-union.dto';
import { AddUnionChildDto } from './dto/add-union-child.dto';

function toDateOrNull(val?: string | null): Date | null | undefined {
  if (val === undefined) return undefined;
  if (val === null || val === '') return null;
  return new Date(`${val.slice(0, 10)}T00:00:00.000Z`);
}

@Injectable()
export class UnionsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    treeId: string,
    dto: CreateUnionDto,
    ownerId?: string,
    shareToken?: string,
    returnGraph = false,
  ) {
    if (!dto.partner1_id && !dto.partner2_id) {
      throw new BadRequestException(
        'Minimal satu partner (partner1_id atau partner2_id) wajib diisi.',
      );
    }

    if (dto.partner1_id && dto.partner2_id && dto.partner1_id === dto.partner2_id) {
      throw new BadRequestException('partner1_id dan partner2_id tidak boleh orang yang sama.');
    }

    const partnerIds = [dto.partner1_id, dto.partner2_id].filter((id): id is string =>
      Boolean(id),
    );

    const [, foundPartners] = await Promise.all([
      assertAccess(this.prisma, { ownerId, shareToken, treeId, requireWrite: true }),
      this.prisma.person.findMany({
        where: { id: { in: partnerIds }, treeId },
        select: { id: true },
      }),
    ]);

    if (foundPartners.length !== partnerIds.length) {
      throw new BadRequestException('Partner tidak ditemukan dalam pohon keluarga ini.');
    }

    const union = await this.prisma.union.create({
      data: {
        treeId,
        partner1Id: dto.partner1_id ?? null,
        partner2Id: dto.partner2_id ?? null,
        status: dto.status ?? 'MARRIED',
        marriageDate: toDateOrNull(dto.marriage_date) ?? null,
      },
    });

    const serialized = serializeUnion(union);
    if (returnGraph) {
      const graph = await fetchAuthorizedTreeGraph(this.prisma, treeId);
      return { ...serialized, graph };
    }
    return serialized;
  }

  async update(
    id: string,
    dto: UpdateUnionDto,
    ownerId?: string,
    shareToken?: string,
    returnGraph = false,
  ) {
    const existing = await this.prisma.union.findUnique({
      where: { id },
      include: {
        tree: { select: { id: true, ownerId: true, privacy: true, shareToken: true } },
      },
    });
    if (!existing) {
      throw new NotFoundException(`Relasi pasangan dengan ID ${id} tidak ditemukan.`);
    }
    verifyTreeAccessMeta(existing.tree, { ownerId, shareToken, unionId: id, requireWrite: true });

    const nextP1 = dto.partner1_id !== undefined ? dto.partner1_id : existing.partner1Id;
    const nextP2 = dto.partner2_id !== undefined ? dto.partner2_id : existing.partner2Id;
    if (nextP1 && nextP2 && nextP1 === nextP2) {
      throw new BadRequestException('partner1_id dan partner2_id tidak boleh orang yang sama.');
    }

    const updated = await this.prisma.union.update({
      where: { id },
      data: {
        ...(dto.partner1_id !== undefined ? { partner1Id: dto.partner1_id } : {}),
        ...(dto.partner2_id !== undefined ? { partner2Id: dto.partner2_id } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(dto.marriage_date !== undefined
          ? { marriageDate: toDateOrNull(dto.marriage_date) }
          : {}),
      },
    });

    const serialized = serializeUnion(updated);
    if (returnGraph) {
      const graph = await fetchAuthorizedTreeGraph(this.prisma, existing.treeId);
      return { ...serialized, graph };
    }
    return serialized;
  }

  async remove(id: string, ownerId?: string, shareToken?: string, returnGraph = false) {
    const existing = await this.prisma.union.findUnique({
      where: { id },
      include: {
        tree: { select: { id: true, ownerId: true, privacy: true, shareToken: true } },
      },
    });
    if (!existing) {
      throw new NotFoundException(`Relasi pasangan dengan ID ${id} tidak ditemukan.`);
    }
    verifyTreeAccessMeta(existing.tree, { ownerId, shareToken, unionId: id, requireWrite: true });

    await this.prisma.union.delete({ where: { id } });
    const response = { deleted: true, id };
    if (returnGraph) {
      const graph = await fetchAuthorizedTreeGraph(this.prisma, existing.treeId);
      return { ...response, graph };
    }
    return response;
  }

  async addChild(
    unionId: string,
    dto: AddUnionChildDto,
    ownerId?: string,
    shareToken?: string,
    returnGraph = false,
  ) {
    const [union, child, duplicate] = await Promise.all([
      this.prisma.union.findUnique({
        where: { id: unionId },
        include: {
          tree: { select: { id: true, ownerId: true, privacy: true, shareToken: true } },
        },
      }),
      this.prisma.person.findUnique({
        where: { id: dto.child_id },
        select: { id: true, treeId: true },
      }),
      this.prisma.unionChild.findUnique({
        where: { unionId_childId: { unionId, childId: dto.child_id } },
        select: { id: true },
      }),
    ]);

    if (!union) {
      throw new NotFoundException(`Relasi pasangan dengan ID ${unionId} tidak ditemukan.`);
    }
    verifyTreeAccessMeta(union.tree, { ownerId, shareToken, unionId, requireWrite: true });

    if (!child || child.treeId !== union.treeId) {
      throw new BadRequestException('Anak tidak ditemukan dalam pohon keluarga ini.');
    }

    if (child.id === union.partner1Id || child.id === union.partner2Id) {
      throw new BadRequestException('Individu tidak bisa menjadi anak dari pernikahannya sendiri.');
    }

    if (duplicate) {
      throw new ConflictException('Anak sudah terhubung ke relasi pasangan ini.');
    }

    const link = await this.prisma.unionChild.create({
      data: {
        unionId,
        childId: dto.child_id,
        relationType: dto.relation_type ?? 'BIOLOGICAL',
        birthOrder: dto.birth_order ?? null,
      },
    });

    const serialized = serializeUnionChild(link);
    if (returnGraph) {
      const graph = await fetchAuthorizedTreeGraph(this.prisma, union.treeId);
      return { ...serialized, graph };
    }
    return serialized;
  }

  async removeChild(
    unionId: string,
    childId: string,
    ownerId?: string,
    shareToken?: string,
    returnGraph = false,
  ) {
    const existing = await this.prisma.unionChild.findUnique({
      where: { unionId_childId: { unionId, childId } },
      include: {
        union: {
          select: {
            treeId: true,
            tree: { select: { id: true, ownerId: true, privacy: true, shareToken: true } },
          },
        },
      },
    });
    if (!existing) {
      throw new NotFoundException('Relasi anak tidak ditemukan.');
    }
    verifyTreeAccessMeta(existing.union.tree, {
      ownerId,
      shareToken,
      unionId,
      requireWrite: true,
    });

    await this.prisma.unionChild.delete({ where: { id: existing.id } });
    const response = { deleted: true, union_id: unionId, child_id: childId };
    if (returnGraph) {
      const graph = await fetchAuthorizedTreeGraph(this.prisma, existing.union.treeId);
      return { ...response, graph };
    }
    return response;
  }
}
