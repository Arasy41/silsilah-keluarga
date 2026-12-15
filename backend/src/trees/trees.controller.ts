import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  AllowShareToken,
  OwnerId,
  PublicShare,
} from '../common/workspace-auth.guard';
import { TreesService } from './trees.service';
import { CreateTreeDto } from './dto/create-tree.dto';
import { UpdateTreeDto } from './dto/update-tree.dto';

@Controller('trees')
export class TreesController {
  constructor(private readonly treesService: TreesService) {}

  @Get()
  findAll(
    @OwnerId() ownerId: string,
    @Query('includeFirstGraph') includeFirstGraph?: string,
  ) {
    return this.treesService.findAll(ownerId, includeFirstGraph === 'true');
  }

  @Post()
  create(@Body() dto: CreateTreeDto, @OwnerId() ownerId: string) {
    return this.treesService.create(dto, ownerId);
  }

  @Post('demo')
  createDemo(
    @OwnerId() ownerId: string,
    @Query('returnGraph') returnGraph?: string,
  ) {
    return this.treesService.createDemo(ownerId, returnGraph === 'true');
  }

  @PublicShare()
  @Get('share/:shareToken')
  findByShareToken(@Param('shareToken') shareToken: string) {
    return this.treesService.findByShareToken(shareToken);
  }

  @Post(':treeId/rotate-share-token')
  rotateShareToken(
    @Param('treeId', new ParseUUIDPipe()) treeId: string,
    @OwnerId() ownerId?: string,
    @Headers('x-share-token') shareToken?: string,
  ) {
    return this.treesService.rotateShareToken(treeId, ownerId, shareToken);
  }

  @AllowShareToken()
  @Get(':treeId')
  findOne(
    @Param('treeId', new ParseUUIDPipe()) treeId: string,
    @OwnerId() ownerId?: string,
    @Headers('x-share-token') shareToken?: string,
  ) {
    return this.treesService.findOne(treeId, ownerId, shareToken);
  }

  @Patch(':treeId')
  update(
    @Param('treeId', new ParseUUIDPipe()) treeId: string,
    @Body() dto: UpdateTreeDto,
    @OwnerId() ownerId?: string,
    @Headers('x-share-token') shareToken?: string,
  ) {
    return this.treesService.update(treeId, dto, ownerId, shareToken);
  }

  @Delete(':treeId')
  remove(
    @Param('treeId', new ParseUUIDPipe()) treeId: string,
    @OwnerId() ownerId?: string,
    @Headers('x-share-token') shareToken?: string,
  ) {
    return this.treesService.remove(treeId, ownerId, shareToken);
  }

  @AllowShareToken()
  @Get(':treeId/graph')
  getGraph(
    @Param('treeId', new ParseUUIDPipe()) treeId: string,
    @OwnerId() ownerId?: string,
    @Headers('x-share-token') shareToken?: string,
  ) {
    return this.treesService.getGraph(treeId, ownerId, shareToken);
  }

  @AllowShareToken()
  @Get(':treeId/relationship')
  getRelationship(
    @Param('treeId', new ParseUUIDPipe()) treeId: string,
    @Query('personA') personA: string,
    @Query('personB') personB: string,
    @OwnerId() ownerId?: string,
    @Headers('x-share-token') shareToken?: string,
  ) {
    return this.treesService.getRelationship(treeId, personA, personB, ownerId, shareToken);
  }
}
