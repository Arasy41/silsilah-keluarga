import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { serializeUnion, serializeUnionChild } from '../common/serializers';
import { assertAccess } from '../common/share-access';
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

  async create(treeId: string, dto: CreateUnionDto, ownerId?: string, shareToken?: string) {
    await assertAccess(this.prisma, { ownerId, shareToken, treeId, requireWrite: true });
    const tree = await this.prisma.tree.findUnique({ where: { id: treeId } });
    if (!tree) {
      throw new NotFoundException(`Pohon keluarga dengan ID ${treeId} tidak ditemukan.`);
    }

    if (!dto.partner1_id && !dto.partner2_id) {
      throw new BadRequestException('Minimal satu partner (partner1_id atau partner2_id) wajib diisi.');
    }

    if (dto.partner1_id && dto.partner2_id && dto.partner1_id === dto.partner2_id) {
      throw new BadRequestException('partner1_id dan partner2_id tidak boleh orang yang sama.');
    }

    const partnerIds = [dto.partner1_id, dto.partner2_id].filter((id): id is string => Boolean(id));
    const foundPartners = await this.prisma.person.findMany({
      where: { id: { in: partnerIds }, treeId },
    });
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

    return serializeUnion(union);
  }

  async update(id: string, dto: UpdateUnionDto, ownerId?: string, shareToken?: string) {
    await assertAccess(this.prisma, { ownerId, shareToken, unionId: id, requireWrite: true });
    const existing = await this.prisma.union.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`Relasi pasangan dengan ID ${id} tidak ditemukan.`);
    }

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
        ...(dto.marriage_date !== undefined ? { marriageDate: toDateOrNull(dto.marriage_date) } : {}),
      },
    });

    return serializeUnion(updated);
  }

  async remove(id: string, ownerId?: string, shareToken?: string) {
    await assertAccess(this.prisma, { ownerId, shareToken, unionId: id, requireWrite: true });
    const existing = await this.prisma.union.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`Relasi pasangan dengan ID ${id} tidak ditemukan.`);
    }
    await this.prisma.union.delete({ where: { id } });
    return { deleted: true, id };
  }

  async addChild(unionId: string, dto: AddUnionChildDto, ownerId?: string, shareToken?: string) {
    await assertAccess(this.prisma, { ownerId, shareToken, unionId, requireWrite: true });
    const union = await this.prisma.union.findUnique({ where: { id: unionId } });
    if (!union) {
      throw new NotFoundException(`Relasi pasangan dengan ID ${unionId} tidak ditemukan.`);
    }

    const child = await this.prisma.person.findUnique({ where: { id: dto.child_id } });
    if (!child || child.treeId !== union.treeId) {
      throw new BadRequestException('Anak tidak ditemukan dalam pohon keluarga ini.');
    }

    if (child.id === union.partner1Id || child.id === union.partner2Id) {
      throw new BadRequestException('Individu tidak bisa menjadi anak dari pernikahannya sendiri.');
    }

    const duplicate = await this.prisma.unionChild.findUnique({
      where: { unionId_childId: { unionId, childId: dto.child_id } },
    });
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

    return serializeUnionChild(link);
  }

  async removeChild(unionId: string, childId: string, ownerId?: string, shareToken?: string) {
    await assertAccess(this.prisma, { ownerId, shareToken, unionId, requireWrite: true });
    const existing = await this.prisma.unionChild.findUnique({
      where: { unionId_childId: { unionId, childId } },
    });
    if (!existing) {
      throw new NotFoundException('Relasi anak tidak ditemukan.');
    }
    await this.prisma.unionChild.delete({ where: { id: existing.id } });
    return { deleted: true, union_id: unionId, child_id: childId };
  }
}
