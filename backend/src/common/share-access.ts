import { ForbiddenException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export interface AccessContext {
  ownerId?: string;
  shareToken?: string;
  treeId?: string;
  personId?: string;
  unionId?: string;
  requireWrite?: boolean;
}

export async function assertAccess(
  prisma: PrismaService,
  ctx: AccessContext,
): Promise<string> {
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

  if (!targetTreeId) {
    throw new NotFoundException('Pohon keluarga tidak ditemukan.');
  }

  if (ctx.shareToken && ctx.shareToken.trim().length > 0) {
    const token = ctx.shareToken.trim();
    const sharedTree = await prisma.tree.findUnique({ where: { shareToken: token } });
    if (!sharedTree) {
      throw new ForbiddenException('Tautan berbagi tidak valid.');
    }
    if (sharedTree.privacy === 'PRIVATE') {
      throw new ForbiddenException(
        'Pohon keluarga ini bersifat Private dan tidak dapat diakses via tautan.',
      );
    }
    if (sharedTree.id !== targetTreeId) {
      throw new ForbiddenException('Tautan berbagi tidak berlaku untuk pohon keluarga ini.');
    }
    if (ctx.requireWrite && sharedTree.privacy !== 'LINK_EDIT') {
      throw new ForbiddenException('Tautan ini hanya untuk melihat (Read-Only).');
    }
    return targetTreeId;
  }

  if (!ctx.ownerId) {
    throw new UnauthorizedException('Header x-owner-id wajib disertakan.');
  }

  const tree = await prisma.tree.findUnique({
    where: { id: targetTreeId },
    select: { id: true, ownerId: true },
  });
  if (!tree) {
    throw new NotFoundException(`Pohon keluarga dengan ID ${targetTreeId} tidak ditemukan.`);
  }

  if (tree.ownerId.toLowerCase() !== ctx.ownerId.toLowerCase()) {
    throw new ForbiddenException('Anda tidak memiliki akses ke pohon keluarga ini.');
  }

  return targetTreeId;
}
