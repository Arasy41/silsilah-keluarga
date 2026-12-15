import { NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  serializePerson,
  serializeTree,
  serializeUnion,
  serializeUnionChild,
} from './serializers';
import { AccessContext, verifyTreeAccessMeta } from './share-access';

export async function fetchAuthorizedTreeGraph(
  prisma: PrismaService,
  treeId: string,
  accessCtx?: AccessContext,
) {
  const [tree, persons, unions, unionChildren] = await Promise.all([
    prisma.tree.findUnique({
      where: { id: treeId },
      select: {
        id: true,
        name: true,
        description: true,
        ownerId: true,
        privacy: true,
        shareToken: true,
        isDiscoverable: true,
        createdAt: true,
      },
    }),
    prisma.person.findMany({
      where: { treeId },
      orderBy: [{ birthDate: 'asc' }, { createdAt: 'asc' }],
      select: {
        id: true,
        treeId: true,
        fullName: true,
        nickname: true,
        gender: true,
        birthDate: true,
        deathDate: true,
        isAlive: true,
        photoUrl: true,
        nikHash: true,
        nikLast4: true,
        notes: true,
        createdAt: true,
        updatedAt: true,
      },
    }),
    prisma.union.findMany({
      where: { treeId },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        treeId: true,
        partner1Id: true,
        partner2Id: true,
        status: true,
        marriageDate: true,
        createdAt: true,
      },
    }),
    prisma.unionChild.findMany({
      where: { union: { treeId } },
      orderBy: [{ birthOrder: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        unionId: true,
        childId: true,
        relationType: true,
        birthOrder: true,
      },
    }),
  ]);

  if (!tree) {
    throw new NotFoundException(`Pohon keluarga dengan ID ${treeId} tidak ditemukan.`);
  }

  if (accessCtx) {
    verifyTreeAccessMeta(tree, accessCtx);
  }

  return {
    tree: serializeTree(tree),
    persons: persons.map(serializePerson),
    unions: unions.map(serializeUnion),
    union_children: unionChildren.map(serializeUnionChild),
  };
}
