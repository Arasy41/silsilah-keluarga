import {
  Body,
  Controller,
  Delete,
  Headers,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { AllowShareToken, OwnerId } from '../common/workspace-auth.guard';
import { UnionsService } from './unions.service';
import { CreateUnionDto } from './dto/create-union.dto';
import { UpdateUnionDto } from './dto/update-union.dto';
import { AddUnionChildDto } from './dto/add-union-child.dto';
import { LinkRelationDto } from './dto/link-relation.dto';

@Controller()
export class UnionsController {
  constructor(private readonly unionsService: UnionsService) {}

  @AllowShareToken()
  @Post('trees/:treeId/unions')
  create(
    @Param('treeId', new ParseUUIDPipe()) treeId: string,
    @Body() dto: CreateUnionDto,
    @Query('returnGraph') returnGraph?: string,
    @OwnerId() ownerId?: string,
    @Headers('x-share-token') shareToken?: string,
  ) {
    return this.unionsService.create(
      treeId,
      dto,
      ownerId,
      shareToken,
      returnGraph === 'true',
    );
  }

  @AllowShareToken()
  @Patch('unions/:id')
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateUnionDto,
    @Query('returnGraph') returnGraph?: string,
    @OwnerId() ownerId?: string,
    @Headers('x-share-token') shareToken?: string,
  ) {
    return this.unionsService.update(
      id,
      dto,
      ownerId,
      shareToken,
      returnGraph === 'true',
    );
  }

  @AllowShareToken()
  @Delete('unions/:id')
  remove(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query('returnGraph') returnGraph?: string,
    @OwnerId() ownerId?: string,
    @Headers('x-share-token') shareToken?: string,
  ) {
    return this.unionsService.remove(id, ownerId, shareToken, returnGraph === 'true');
  }

  @AllowShareToken()
  @Post('trees/:treeId/relations/link')
  linkRelation(
    @Param('treeId', new ParseUUIDPipe()) treeId: string,
    @Body() dto: LinkRelationDto,
    @Query('returnGraph') returnGraph?: string,
    @OwnerId() ownerId?: string,
    @Headers('x-share-token') shareToken?: string,
  ) {
    return this.unionsService.linkRelation(
      treeId,
      dto,
      ownerId,
      shareToken,
      returnGraph !== 'false',
    );
  }

  @AllowShareToken()
  @Post('unions/:unionId/children')
  addChild(
    @Param('unionId', new ParseUUIDPipe()) unionId: string,
    @Body() dto: AddUnionChildDto,
    @Query('returnGraph') returnGraph?: string,
    @OwnerId() ownerId?: string,
    @Headers('x-share-token') shareToken?: string,
  ) {
    return this.unionsService.addChild(
      unionId,
      dto,
      ownerId,
      shareToken,
      returnGraph === 'true',
    );
  }

  @AllowShareToken()
  @Delete('unions/:unionId/children/:childId')
  removeChild(
    @Param('unionId', new ParseUUIDPipe()) unionId: string,
    @Param('childId', new ParseUUIDPipe()) childId: string,
    @Query('returnGraph') returnGraph?: string,
    @OwnerId() ownerId?: string,
    @Headers('x-share-token') shareToken?: string,
  ) {
    return this.unionsService.removeChild(
      unionId,
      childId,
      ownerId,
      shareToken,
      returnGraph === 'true',
    );
  }
}
