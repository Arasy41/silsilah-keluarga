import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Gender, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  serializePerson,
  serializeUnion,
  serializeUnionChild,
} from '../common/serializers';
import { assertAccess } from '../common/share-access';
import { hashNIK, parseNIK } from '../utils/nik.util';
import { CreatePersonDto } from './dto/create-person.dto';
import { UpdatePersonDto } from './dto/update-person.dto';

function toDateOrNull(val?: string | null): Date | null | undefined {
  if (val === undefined) return undefined;
  if (val === null || val === '') return null;
  return new Date(`${val.slice(0, 10)}T00:00:00.000Z`);
}

@Injectable()
export class PersonsService {
  constructor(private readonly prisma: PrismaService) {}

  async findOne(id: string, ownerId?: string, shareToken?: string) {
    await assertAccess(this.prisma, { ownerId, shareToken, personId: id, requireWrite: false });
    const person = await this.prisma.person.findUnique({ where: { id } });
    if (!person) {
      throw new NotFoundException(`Individu dengan ID ${id} tidak ditemukan.`);
    }
    return serializePerson(person);
  }

  async create(treeId: string, dto: CreatePersonDto, ownerId?: string, shareToken?: string) {
    await assertAccess(this.prisma, { ownerId, shareToken, treeId, requireWrite: true });
    const tree = await this.prisma.tree.findUnique({ where: { id: treeId } });
    if (!tree) {
      throw new NotFoundException(`Pohon keluarga dengan ID ${treeId} tidak ditemukan.`);
    }

    let resolvedGender: Gender | undefined = dto.gender;
    let resolvedBirthDate = toDateOrNull(dto.birth_date);
    let nikHash: string | null = null;
    let nikLast4: string | null = null;

    if (dto.nik && dto.nik.trim().length > 0) {
      const parsed = parseNIK(dto.nik);
      if (!parsed.valid) {
        throw new BadRequestException(parsed.error);
      }
      const hashed = hashNIK(dto.nik);
      nikHash = hashed.nikHash;
      nikLast4 = hashed.nikLast4;
      if (!resolvedGender) {
        resolvedGender = parsed.gender;
      }
      if (!resolvedBirthDate) {
        resolvedBirthDate = toDateOrNull(parsed.birthDate);
      }
    }

    if (!resolvedGender) {
      throw new BadRequestException('Field gender wajib diisi (MALE atau FEMALE).');
    }

    const deathDate = toDateOrNull(dto.death_date) ?? null;
    const isAlive = dto.is_alive !== undefined ? dto.is_alive : deathDate === null;

    const result = await this.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      const person = await tx.person.create({
        data: {
          treeId,
          fullName: dto.full_name.trim(),
          nickname: dto.nickname?.trim() || null,
          gender: resolvedGender,
          birthDate: resolvedBirthDate ?? null,
          deathDate,
          isAlive,
          photoUrl: dto.photo_url?.trim() || null,
          nikHash,
          nikLast4,
          notes: dto.notes?.trim() || null,
        },
      });

      let linkedUnion = null;
      let linkedChild = null;

      // Option 1: Attach to an existing union (as CHILD or PARTNER)
      if (dto.union_id) {
        const union = await tx.union.findUnique({ where: { id: dto.union_id } });
        if (!union || union.treeId !== treeId) {
          throw new BadRequestException('union_id tidak ditemukan di pohon keluarga ini.');
        }

        if (dto.link_as === 'PARTNER') {
          if (union.partner1Id && union.partner2Id) {
            throw new BadRequestException('Relasi pasangan tersebut sudah memiliki 2 partner.');
          }
          linkedUnion = await tx.union.update({
            where: { id: union.id },
            data: union.partner1Id ? { partner2Id: person.id } : { partner1Id: person.id },
          });
        } else {
          linkedChild = await tx.unionChild.create({
            data: {
              unionId: union.id,
              childId: person.id,
              relationType: dto.relation_type ?? 'BIOLOGICAL',
              birthOrder: dto.birth_order ?? null,
            },
          });
          linkedUnion = union;
        }
      }

      // Option 2: Create a new union as partner of an existing person
      if (dto.partner_of_person_id) {
        const target = await tx.person.findUnique({ where: { id: dto.partner_of_person_id } });
        if (!target || target.treeId !== treeId) {
          throw new BadRequestException('partner_of_person_id tidak ditemukan di pohon ini.');
        }
        linkedUnion = await tx.union.create({
          data: {
            treeId,
            partner1Id: target.id,
            partner2Id: person.id,
            status: dto.union_status ?? 'MARRIED',
            marriageDate: toDateOrNull(dto.marriage_date) ?? null,
          },
        });
      }

      // Option 3: Create as parent of an existing person
      if (dto.parent_of_person_id) {
        const child = await tx.person.findUnique({ where: { id: dto.parent_of_person_id } });
        if (!child || child.treeId !== treeId) {
          throw new BadRequestException('parent_of_person_id tidak ditemukan di pohon ini.');
        }

        const existingChildLinks = await tx.unionChild.findMany({
          where: { childId: child.id },
          include: { union: true },
        });
        const openParentUnion = existingChildLinks.find(
          (l) => !l.union.partner1Id || !l.union.partner2Id,
        )?.union;

        if (openParentUnion) {
          linkedUnion = await tx.union.update({
            where: { id: openParentUnion.id },
            data: openParentUnion.partner1Id
              ? { partner2Id: person.id }
              : { partner1Id: person.id },
          });
        } else {
          linkedUnion = await tx.union.create({
            data: {
              treeId,
              partner1Id: person.id,
              partner2Id: null,
              status: dto.union_status ?? 'MARRIED',
              marriageDate: toDateOrNull(dto.marriage_date) ?? null,
            },
          });
          linkedChild = await tx.unionChild.create({
            data: {
              unionId: linkedUnion.id,
              childId: child.id,
              relationType: dto.relation_type ?? 'BIOLOGICAL',
            },
          });
        }
      }

      // Option 4: Create as child of an existing person (creates single-parent union if needed)
      if (dto.child_of_person_id && !dto.union_id) {
        const parent = await tx.person.findUnique({ where: { id: dto.child_of_person_id } });
        if (!parent || parent.treeId !== treeId) {
          throw new BadRequestException('child_of_person_id tidak ditemukan di pohon ini.');
        }

        const existingUnion = await tx.union.findFirst({
          where: {
            treeId,
            OR: [{ partner1Id: parent.id }, { partner2Id: parent.id }],
          },
          orderBy: { createdAt: 'desc' },
        });

        const targetUnion =
          existingUnion ??
          (await tx.union.create({
            data: {
              treeId,
              partner1Id: parent.id,
              partner2Id: null,
              status: 'UNKNOWN',
            },
          }));

        linkedUnion = targetUnion;
        linkedChild = await tx.unionChild.create({
          data: {
            unionId: targetUnion.id,
            childId: person.id,
            relationType: dto.relation_type ?? 'BIOLOGICAL',
            birthOrder: dto.birth_order ?? null,
          },
        });
      }

      return { person, linkedUnion, linkedChild };
    });

    return {
      ...serializePerson(result.person),
      ...(result.linkedUnion ? { linked_union: serializeUnion(result.linkedUnion) } : {}),
      ...(result.linkedChild ? { linked_child: serializeUnionChild(result.linkedChild) } : {}),
    };
  }

  async update(id: string, dto: UpdatePersonDto, ownerId?: string, shareToken?: string) {
    await assertAccess(this.prisma, { ownerId, shareToken, personId: id, requireWrite: true });
    const existing = await this.prisma.person.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`Individu dengan ID ${id} tidak ditemukan.`);
    }

    const updateData: Prisma.PersonUpdateInput = {};

    if (dto.full_name !== undefined) updateData.fullName = dto.full_name.trim();
    if (dto.nickname !== undefined) updateData.nickname = dto.nickname?.trim() || null;
    if (dto.gender !== undefined) updateData.gender = dto.gender;
    if (dto.birth_date !== undefined) updateData.birthDate = toDateOrNull(dto.birth_date);
    if (dto.death_date !== undefined) updateData.deathDate = toDateOrNull(dto.death_date);
    if (dto.is_alive !== undefined) updateData.isAlive = dto.is_alive;
    if (dto.photo_url !== undefined) updateData.photoUrl = dto.photo_url?.trim() || null;
    if (dto.notes !== undefined) updateData.notes = dto.notes?.trim() || null;

    if (dto.clear_nik) {
      updateData.nikHash = null;
      updateData.nikLast4 = null;
    } else if (dto.nik && dto.nik.trim().length > 0) {
      const parsed = parseNIK(dto.nik);
      if (!parsed.valid) {
        throw new BadRequestException(parsed.error);
      }
      const hashed = hashNIK(dto.nik);
      updateData.nikHash = hashed.nikHash;
      updateData.nikLast4 = hashed.nikLast4;
      if (dto.gender === undefined && !existing.gender) {
        updateData.gender = parsed.gender;
      }
      if (dto.birth_date === undefined && !existing.birthDate) {
        updateData.birthDate = toDateOrNull(parsed.birthDate);
      }
    }

    const updated = await this.prisma.person.update({
      where: { id },
      data: updateData,
    });

    return serializePerson(updated);
  }

  async getDeleteImpact(id: string, ownerId?: string, shareToken?: string) {
    await assertAccess(this.prisma, { ownerId, shareToken, personId: id, requireWrite: false });
    const person = await this.prisma.person.findUnique({ where: { id } });
    if (!person) {
      throw new NotFoundException(`Individu dengan ID ${id} tidak ditemukan.`);
    }

    const [unions, parentLinks] = await Promise.all([
      this.prisma.union.findMany({
        where: { OR: [{ partner1Id: id }, { partner2Id: id }] },
        include: { children: true },
      }),
      this.prisma.unionChild.findMany({ where: { childId: id } }),
    ]);

    const hasParents = parentLinks.length > 0;
    const totalChildren = unions.reduce((acc, u) => acc + u.children.length, 0);
    const orphanedChildrenCount = unions.reduce((acc, u) => {
      const otherPartnerExists =
        (u.partner1Id && u.partner1Id !== id) || (u.partner2Id && u.partner2Id !== id);
      return acc + (otherPartnerExists ? 0 : u.children.length);
    }, 0);

    const mayDisconnectBranch = (hasParents && totalChildren > 0) || orphanedChildrenCount > 0;
    let warning: string | null = null;
    if (orphanedChildrenCount > 0) {
      warning = `Menghapus ${person.fullName} akan memutus hubungan orang tua untuk ${orphanedChildrenCount} anak karena tidak ada pasangan lain di relasi tersebut.`;
    } else if (mayDisconnectBranch) {
      warning = `Menghapus ${person.fullName} dapat memutus kesinambungan cabang antara leluhur dan ${totalChildren} anak.`;
    }

    return {
      person_id: id,
      full_name: person.fullName,
      affected_unions_count: unions.length,
      children_count: totalChildren,
      orphaned_children_count: orphanedChildrenCount,
      may_disconnect_branch: mayDisconnectBranch,
      warning,
    };
  }

  async remove(id: string, ownerId?: string, shareToken?: string) {
    await assertAccess(this.prisma, { ownerId, shareToken, personId: id, requireWrite: true });
    const impact = await this.getDeleteImpact(id, ownerId, shareToken);

    await this.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      await tx.person.delete({ where: { id } });
      // Clean up unions that now have neither partner
      await tx.union.deleteMany({
        where: { partner1Id: null, partner2Id: null },
      });
    });

    return {
      deleted: true,
      id,
      warning: impact.warning,
      affected_unions_count: impact.affected_unions_count,
      orphaned_children_count: impact.orphaned_children_count,
    };
  }

  async checkNikMatch(
    nik?: string,
    personId?: string,
    excludeTreeId?: string,
    ownerId?: string,
    shareToken?: string,
  ) {
    let targetHash: string | null = null;
    let resolvedExcludeTreeId = excludeTreeId;

    if (nik && nik.trim().length > 0) {
      const parsed = parseNIK(nik);
      if (!parsed.valid) {
        throw new BadRequestException(parsed.error);
      }
      targetHash = hashNIK(nik).nikHash;
    } else if (personId) {
      await assertAccess(this.prisma, { ownerId, shareToken, personId, requireWrite: false });
      const person = await this.prisma.person.findUnique({ where: { id: personId } });
      if (!person) {
        throw new NotFoundException(`Individu dengan ID ${personId} tidak ditemukan.`);
      }
      targetHash = person.nikHash;
      if (!resolvedExcludeTreeId) {
        resolvedExcludeTreeId = person.treeId;
      }
    } else {
      throw new BadRequestException('Sertakan parameter nik atau personId untuk pengecekan.');
    }

    if (!targetHash) {
      return { matched: false, count: 0, matches: [] };
    }

    const matches = await this.prisma.person.findMany({
      where: {
        nikHash: targetHash,
        ...(resolvedExcludeTreeId ? { treeId: { not: resolvedExcludeTreeId } } : {}),
        tree: { isDiscoverable: true },
      },
      include: {
        tree: { select: { id: true, name: true } },
      },
    });

    return {
      matched: matches.length > 0,
      count: matches.length,
      matches: matches.map((m) => ({
        person_id: m.id,
        full_name: m.fullName,
        nik_last4: m.nikLast4,
        tree_id: m.tree.id,
        tree_name: m.tree.name,
      })),
    };
  }
}
