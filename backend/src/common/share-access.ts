import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export interface ShareAccessContext {
  treeId?: string;
  personId?: string;
  unionId?: string;
  requireWrite?: boolean;
}

export async function assertShareAccess(
  prisma: PrismaService,
  shareToken: string | undefined,
  ctx: ShareAccessContext,
): Promise<void> {
  if (!shareToken || !shareToken.trim()) {
    return;
  }

  const token = shareToken.trim();
  const sharedTree = await prisma.tree.findUnique({ where: { shareToken: token } });
  if (!sharedTree) {
    throw new ForbiddenException('Tautan berbagi tidak valid.');
  }

  if (sharedTree.privacy === 'PRIVATE') {
    throw new ForbiddenException('Pohon keluarga ini bersifat Private dan tidak dapat diakses via tautan.');
  }

  let targetTreeId = ctx.treeId;
  if (!targetTreeId && ctx.personId) {
    const person = await prisma.person.findUnique({
      where: { id: ctx.personId },
      select: { treeId: true },
    });
    if (!person) {
      throw new NotFoundException(`Individu dengan ID ${ctx.personId} tidak ditemukan.`);
    }
    targetTreeId = person.treeId;
  }

  if (!targetTreeId && ctx.unionId) {
    const union = await prisma.union.findUnique({
      where: { id: ctx.unionId },
      select: { treeId: true },
    });
    if (!union) {
      throw new NotFoundException(`Relasi pasangan dengan ID ${ctx.unionId} tidak ditemukan.`);
    }
    targetTreeId = union.treeId;
  }

  if (targetTreeId && targetTreeId !== sharedTree.id) {
    throw new ForbiddenException('Tautan berbagi tidak berlaku untuk pohon keluarga ini.');
  }

  if (ctx.requireWrite && sharedTree.privacy !== 'LINK_EDIT') {
    throw new ForbiddenException('Tautan ini hanya untuk melihat (Read-Only).');
  }
}
