import { ForbiddenException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { TreePrivacy } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface TreeAccessMeta {
  id: string;
  ownerId: string;
  privacy: TreePrivacy;
  shareToken: string;
}

export interface AccessContext {
  ownerId?: string;
  shareToken?: string;
  treeId?: string;
  personId?: string;
  unionId?: string;
  requireWrite?: boolean;
}

export function verifyTreeAccessMeta(tree: TreeAccessMeta, ctx: AccessContext): void {
  if (ctx.shareToken && ctx.shareToken.trim().length > 0) {
    const token = ctx.shareToken.trim();
    if (tree.shareToken !== token) {
      throw new ForbiddenException('Tautan berbagi tidak berlaku untuk pohon keluarga ini.');
    }
    if (tree.privacy === 'PRIVATE') {
      throw new ForbiddenException(
        'Pohon keluarga ini bersifat Private dan tidak dapat diakses via tautan.',
      );
    }
    if (ctx.requireWrite && tree.privacy !== 'LINK_EDIT') {
      throw new ForbiddenException('Tautan ini hanya untuk melihat (Read-Only).');
    }
    return;
  }

  if (!ctx.ownerId) {
    throw new UnauthorizedException('Header x-owner-id wajib disertakan.');
  }

  if (tree.ownerId.toLowerCase() !== ctx.ownerId.toLowerCase()) {
    throw new ForbiddenException('Anda tidak memiliki akses ke pohon keluarga ini.');
  }
}

export async function assertAccess(
  prisma: PrismaService,
  ctx: AccessContext,
): Promise<string> {
  if (ctx.treeId) {
    const tree = await prisma.tree.findUnique({
      where: { id: ctx.treeId },
      select: { id: true, ownerId: true, privacy: true, shareToken: true },
    });
    if (!tree) {
      throw new NotFoundException(`Pohon keluarga dengan ID ${ctx.treeId} tidak ditemukan.`);
    }
    verifyTreeAccessMeta(tree, ctx);
    return tree.id;
  }

  if (ctx.personId) {
    const person = await prisma.person.findUnique({
      where: { id: ctx.personId },
      select: {
        id: true,
        treeId: true,
        tree: { select: { id: true, ownerId: true, privacy: true, shareToken: true } },
      },
    });
    if (!person) {
      throw new NotFoundException(`Individu dengan ID ${ctx.personId} tidak ditemukan.`);
    }
    verifyTreeAccessMeta(person.tree, ctx);
    return person.treeId;
  }

  if (ctx.unionId) {
    const union = await prisma.union.findUnique({
      where: { id: ctx.unionId },
      select: {
        id: true,
        treeId: true,
        tree: { select: { id: true, ownerId: true, privacy: true, shareToken: true } },
      },
    });
    if (!union) {
      throw new NotFoundException(`Relasi pasangan dengan ID ${ctx.unionId} tidak ditemukan.`);
    }
    verifyTreeAccessMeta(union.tree, ctx);
    return union.treeId;
  }

  throw new NotFoundException('Pohon keluarga tidak ditemukan.');
}
