import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { PrismaModule } from './prisma/prisma.module';
import { TreesModule } from './trees/trees.module';
import { PersonsModule } from './persons/persons.module';
import { UnionsModule } from './unions/unions.module';
import { WorkspaceAuthGuard } from './common/workspace-auth.guard';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    TreesModule,
    PersonsModule,
    UnionsModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: WorkspaceAuthGuard,
    },
  ],
})
export class AppModule {}
