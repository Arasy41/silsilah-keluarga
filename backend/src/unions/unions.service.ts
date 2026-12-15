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
import { LinkRelationDto } from './dto/link-relation.dto';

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

  async linkRelation(
    treeId: string,
    dto: LinkRelationDto,
    ownerId?: string,
    shareToken?: string,
    returnGraph = true,
  ) {
    if (dto.source_person_id === dto.target_person_id) {
      throw new BadRequestException('Tidak dapat menghubungkan seseorang dengan dirinya sendiri.');
    }

    const [, foundPersons, allUnions, allUnionChildren] = await Promise.all([
      assertAccess(this.prisma, { ownerId, shareToken, treeId, requireWrite: true }),
      this.prisma.person.findMany({
        where: { id: { in: [dto.source_person_id, dto.target_person_id] }, treeId },
        select: { id: true },
      }),
      this.prisma.union.findMany({
        where: { treeId },
        select: { id: true, partner1Id: true, partner2Id: true, status: true },
      }),
      this.prisma.unionChild.findMany({
        where: { union: { treeId } },
        select: { id: true, unionId: true, childId: true },
      }),
    ]);

    if (foundPersons.length !== 2) {
      throw new BadRequestException('Anggota tidak ditemukan dalam pohon keluarga ini.');
    }

    const unionById = new Map(allUnions.map((u) => [u.id, u]));
    const parentsByChild = new Map<string, string[]>();
    for (const uc of allUnionChildren) {
      const u = unionById.get(uc.unionId);
      if (!u) continue;
      const list = parentsByChild.get(uc.childId) ?? [];
      if (u.partner1Id) list.push(u.partner1Id);
      if (u.partner2Id) list.push(u.partner2Id);
      parentsByChild.set(uc.childId, list);
    }

    const hasAncestor = (startId: string, candidateAncestorId: string): boolean => {
      const visited = new Set<string>([startId]);
      const queue = [startId];
      while (queue.length > 0) {
        const curr = queue.shift()!;
        for (const pId of parentsByChild.get(curr) ?? []) {
          if (pId === candidateAncestorId) return true;
          if (!visited.has(pId)) {
            visited.add(pId);
            queue.push(pId);
          }
        }
      }
      return false;
    };

    const sourceId = dto.source_person_id;
    const targetId = dto.target_person_id;

    if (dto.relation === 'PARTNER') {
      const duplicatePair = allUnions.some(
        (u) =>
          (u.partner1Id === sourceId && u.partner2Id === targetId) ||
          (u.partner1Id === targetId && u.partner2Id === sourceId),
      );
      if (duplicatePair) {
        throw new ConflictException('Kedua anggota sudah memiliki relasi pasangan.');
      }

      if (dto.union_id) {
        const openUnion = unionById.get(dto.union_id);
        if (
          !openUnion ||
          (openUnion.partner1Id !== sourceId && openUnion.partner2Id !== sourceId)
        ) {
          throw new BadRequestException('Relasi pasangan yang dipilih tidak valid.');
        }
        if (openUnion.partner1Id && openUnion.partner2Id) {
          throw new BadRequestException('Relasi pasangan tersebut sudah memiliki 2 partner.');
        }
        await this.prisma.union.update({
          where: { id: openUnion.id },
          data: {
            ...(openUnion.partner1Id ? { partner2Id: targetId } : { partner1Id: targetId }),
            ...(dto.union_status ? { status: dto.union_status } : {}),
            ...(dto.marriage_date !== undefined
              ? { marriageDate: toDateOrNull(dto.marriage_date) ?? null }
              : {}),
          },
        });
      } else {
        await this.prisma.union.create({
          data: {
            treeId,
            partner1Id: sourceId,
            partner2Id: targetId,
            status: dto.union_status ?? 'MARRIED',
            marriageDate: toDateOrNull(dto.marriage_date) ?? null,
          },
        });
      }
    } else if (dto.relation === 'CHILD') {
      if (hasAncestor(sourceId, targetId)) {
        throw new BadRequestException(
          'Tidak dapat menghubungkan leluhur sebagai anak (siklus silsilah).',
        );
      }

      let chosenUnion = dto.union_id ? unionById.get(dto.union_id) : undefined;
      if (dto.union_id) {
        if (
          !chosenUnion ||
          (chosenUnion.partner1Id !== sourceId && chosenUnion.partner2Id !== sourceId)
        ) {
          throw new BadRequestException('Relasi pasangan orang tua tidak valid.');
        }
      } else {
        chosenUnion = allUnions.find(
          (u) => u.partner1Id === sourceId || u.partner2Id === sourceId,
        );
      }

      if (
        chosenUnion &&
        allUnionChildren.some((uc) => uc.unionId === chosenUnion.id && uc.childId === targetId)
      ) {
        throw new ConflictException('Anggota tersebut sudah menjadi anak dari relasi ini.');
      }

      await this.prisma.$transaction(async (tx) => {
        if (dto.replace_existing_parents) {
          await tx.unionChild.deleteMany({
            where: {
              childId: targetId,
              ...(chosenUnion ? { unionId: { not: chosenUnion.id } } : {}),
            },
          });
        }

        const finalUnionId = chosenUnion
          ? chosenUnion.id
          : (
              await tx.union.create({
                data: {
                  treeId,
                  partner1Id: sourceId,
                  partner2Id: null,
                  status: dto.union_status ?? 'UNKNOWN',
                },
              })
            ).id;

        await tx.unionChild.create({
          data: {
            unionId: finalUnionId,
            childId: targetId,
            relationType: dto.relation_type ?? 'BIOLOGICAL',
          },
        });
      });
    } else {
      // relation === 'PARENT': sourceId is child, targetId is existing parent
      if (hasAncestor(targetId, sourceId)) {
        throw new BadRequestException(
          'Tidak dapat menghubungkan keturunan sebagai orang tua (siklus silsilah).',
        );
      }

      const existingChildLinks = allUnionChildren.filter((uc) => uc.childId === sourceId);

      if (dto.union_id) {
        const chosenUnion = unionById.get(dto.union_id);
        if (
          !chosenUnion ||
          (chosenUnion.partner1Id !== targetId && chosenUnion.partner2Id !== targetId)
        ) {
          throw new BadRequestException('Relasi keluarga orang tua yang dipilih tidak valid.');
        }
        if (existingChildLinks.some((uc) => uc.unionId === chosenUnion.id)) {
          throw new ConflictException('Orang tua tersebut sudah terhubung dengan anggota ini.');
        }

        await this.prisma.$transaction(async (tx) => {
          if (dto.replace_existing_parents) {
            await tx.unionChild.deleteMany({
              where: { childId: sourceId, unionId: { not: chosenUnion.id } },
            });
          }
          await tx.unionChild.create({
            data: {
              unionId: chosenUnion.id,
              childId: sourceId,
              relationType: dto.relation_type ?? 'BIOLOGICAL',
            },
          });
        });
      } else {
        const openLink = !dto.replace_existing_parents
          ? existingChildLinks.find((l) => {
              const u = unionById.get(l.unionId);
              return u && (!u.partner1Id || !u.partner2Id);
            })
          : undefined;
        const openUnion = openLink ? unionById.get(openLink.unionId) : undefined;

        if (openUnion) {
          const existingPartnerId = openUnion.partner1Id ?? openUnion.partner2Id;
          if (existingPartnerId === targetId) {
            throw new ConflictException('Orang tua tersebut sudah terhubung dengan anggota ini.');
          }
          const sharedUnion = existingPartnerId
            ? allUnions.find(
                (u) =>
                  u.id !== openUnion.id &&
                  ((u.partner1Id === existingPartnerId && u.partner2Id === targetId) ||
                    (u.partner1Id === targetId && u.partner2Id === existingPartnerId)),
              )
            : undefined;

          if (sharedUnion) {
            await this.prisma.$transaction(async (tx) => {
              await tx.unionChild.update({
                where: { id: openLink!.id },
                data: { unionId: sharedUnion.id },
              });
              const remaining = allUnionChildren.filter(
                (uc) => uc.unionId === openUnion.id && uc.id !== openLink!.id,
              );
              if (remaining.length === 0) {
                await tx.union.delete({ where: { id: openUnion.id } });
              }
            });
          } else {
            await this.prisma.union.update({
              where: { id: openUnion.id },
              data: openUnion.partner1Id ? { partner2Id: targetId } : { partner1Id: targetId },
            });
          }
        } else {
          if (!dto.replace_existing_parents && existingChildLinks.length > 0) {
            throw new ConflictException(
              'Anggota ini sudah memiliki orang tua terhubung. Lepas relasi lama atau aktifkan opsi pindah orang tua.',
            );
          }

          await this.prisma.$transaction(async (tx) => {
            if (dto.replace_existing_parents && existingChildLinks.length > 0) {
              await tx.unionChild.deleteMany({ where: { childId: sourceId } });
            }
            const createdUnion = await tx.union.create({
              data: {
                treeId,
                partner1Id: targetId,
                partner2Id: null,
                status: dto.union_status ?? 'UNKNOWN',
              },
            });
            await tx.unionChild.create({
              data: {
                unionId: createdUnion.id,
                childId: sourceId,
                relationType: dto.relation_type ?? 'BIOLOGICAL',
              },
            });
          });
        }
      }
    }

    const response = { linked: true };
    if (returnGraph) {
      const graph = await fetchAuthorizedTreeGraph(this.prisma, treeId);
      return { ...response, graph };
    }
    return response;
  }
}
