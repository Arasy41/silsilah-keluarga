import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Gender, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { fetchAuthorizedTreeGraph } from '../common/graph-query';
import {
  serializePerson,
  serializeUnion,
  serializeUnionChild,
} from '../common/serializers';
import { assertAccess, verifyTreeAccessMeta } from '../common/share-access';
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
    const person = await this.prisma.person.findUnique({
      where: { id },
      include: {
        tree: { select: { id: true, ownerId: true, privacy: true, shareToken: true } },
      },
    });
    if (!person) {
      throw new NotFoundException(`Individu dengan ID ${id} tidak ditemukan.`);
    }
    verifyTreeAccessMeta(person.tree, { ownerId, shareToken, personId: id, requireWrite: false });
    return serializePerson(person);
  }

  async create(
    treeId: string,
    dto: CreatePersonDto,
    ownerId?: string,
    shareToken?: string,
    returnGraph = false,
  ) {
    await assertAccess(this.prisma, { ownerId, shareToken, treeId, requireWrite: true });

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

    const personCreateData = {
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
    };

    const hasRelationLinks = Boolean(
      dto.union_id ||
        dto.partner_of_person_id ||
        dto.parent_of_person_id ||
        dto.child_of_person_id,
    );

    const result = hasRelationLinks
      ? await this.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
          const person = await tx.person.create({ data: personCreateData });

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
            const target = await tx.person.findUnique({
              where: { id: dto.partner_of_person_id },
              select: { id: true, treeId: true },
            });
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
            const child = await tx.person.findUnique({
              where: { id: dto.parent_of_person_id },
              select: { id: true, treeId: true },
            });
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
            const parent = await tx.person.findUnique({
              where: { id: dto.child_of_person_id },
              select: { id: true, treeId: true },
            });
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
        })
      : {
          person: await this.prisma.person.create({ data: personCreateData }),
          linkedUnion: null,
          linkedChild: null,
        };

    const payload = {
      ...serializePerson(result.person),
      ...(result.linkedUnion ? { linked_union: serializeUnion(result.linkedUnion) } : {}),
      ...(result.linkedChild ? { linked_child: serializeUnionChild(result.linkedChild) } : {}),
    };

    if (returnGraph) {
      const graph = await fetchAuthorizedTreeGraph(this.prisma, treeId);
      return { ...payload, graph };
    }

    return payload;
  }

  async update(
    id: string,
    dto: UpdatePersonDto,
    ownerId?: string,
    shareToken?: string,
    returnGraph = false,
  ) {
    const existing = await this.prisma.person.findUnique({
      where: { id },
      include: {
        tree: { select: { id: true, ownerId: true, privacy: true, shareToken: true } },
      },
    });
    if (!existing) {
      throw new NotFoundException(`Individu dengan ID ${id} tidak ditemukan.`);
    }
    verifyTreeAccessMeta(existing.tree, { ownerId, shareToken, personId: id, requireWrite: true });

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

    const serialized = serializePerson(updated);
    if (returnGraph) {
      const graph = await fetchAuthorizedTreeGraph(this.prisma, existing.treeId);
      return { ...serialized, graph };
    }
    return serialized;
  }

  async getDeleteImpact(id: string, ownerId?: string, shareToken?: string) {
    const [person, unions, parentCount] = await Promise.all([
      this.prisma.person.findUnique({
        where: { id },
        include: {
          tree: { select: { id: true, ownerId: true, privacy: true, shareToken: true } },
        },
      }),
      this.prisma.union.findMany({
        where: { OR: [{ partner1Id: id }, { partner2Id: id }] },
        select: {
          id: true,
          partner1Id: true,
          partner2Id: true,
          _count: { select: { children: true } },
        },
      }),
      this.prisma.unionChild.count({ where: { childId: id } }),
    ]);

    if (!person) {
      throw new NotFoundException(`Individu dengan ID ${id} tidak ditemukan.`);
    }
    verifyTreeAccessMeta(person.tree, { ownerId, shareToken, personId: id, requireWrite: false });

    const hasParents = parentCount > 0;
    const totalChildren = unions.reduce((acc, u) => acc + u._count.children, 0);
    const orphanedChildrenCount = unions.reduce((acc, u) => {
      const otherPartnerExists =
        (u.partner1Id && u.partner1Id !== id) || (u.partner2Id && u.partner2Id !== id);
      return acc + (otherPartnerExists ? 0 : u._count.children);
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

  async remove(id: string, ownerId?: string, shareToken?: string, returnGraph = false) {
    // Single read: fetch person + tree ownership + partner unions to compute orphaned unions in-memory
    const [person, unions] = await Promise.all([
      this.prisma.person.findUnique({
        where: { id },
        include: {
          tree: { select: { id: true, ownerId: true, privacy: true, shareToken: true } },
        },
      }),
      this.prisma.union.findMany({
        where: { OR: [{ partner1Id: id }, { partner2Id: id }] },
        select: {
          id: true,
          partner1Id: true,
          partner2Id: true,
          _count: { select: { children: true } },
        },
      }),
    ]);

    if (!person) {
      throw new NotFoundException(`Individu dengan ID ${id} tidak ditemukan.`);
    }
    verifyTreeAccessMeta(person.tree, { ownerId, shareToken, personId: id, requireWrite: true });

    const orphanedUnionIds: string[] = [];
    let orphanedChildrenCount = 0;
    for (const u of unions) {
      const otherPartnerExists =
        (u.partner1Id && u.partner1Id !== id) || (u.partner2Id && u.partner2Id !== id);
      if (!otherPartnerExists) {
        orphanedUnionIds.push(u.id);
        orphanedChildrenCount += u._count.children;
      }
    }

    if (orphanedUnionIds.length > 0) {
      await this.prisma.$transaction([
        this.prisma.union.deleteMany({ where: { id: { in: orphanedUnionIds } } }),
        this.prisma.person.delete({ where: { id } }),
      ]);
    } else {
      await this.prisma.person.delete({ where: { id } });
    }

    const response = {
      deleted: true,
      id,
      warning: null as string | null,
      affected_unions_count: unions.length,
      orphaned_children_count: orphanedChildrenCount,
    };

    if (returnGraph) {
      const graph = await fetchAuthorizedTreeGraph(this.prisma, person.treeId);
      return { ...response, graph };
    }
    return response;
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
      const person = await this.prisma.person.findUnique({
        where: { id: personId },
        include: {
          tree: { select: { id: true, ownerId: true, privacy: true, shareToken: true } },
        },
      });
      if (!person) {
        throw new NotFoundException(`Individu dengan ID ${personId} tidak ditemukan.`);
      }
      verifyTreeAccessMeta(person.tree, {
        ownerId,
        shareToken,
        personId,
        requireWrite: false,
      });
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
      select: {
        id: true,
        fullName: true,
        nikLast4: true,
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
