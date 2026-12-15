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
import { TreesService } from './trees.service';
import { CreateTreeDto } from './dto/create-tree.dto';
import { UpdateTreeDto } from './dto/update-tree.dto';

@Controller('trees')
export class TreesController {
  constructor(private readonly treesService: TreesService) {}

  @Get()
  findAll() {
    return this.treesService.findAll();
  }

  @Post()
  create(@Body() dto: CreateTreeDto) {
    return this.treesService.create(dto);
  }

  @Get('share/:shareToken')
  findByShareToken(@Param('shareToken') shareToken: string) {
    return this.treesService.findByShareToken(shareToken);
  }

  @Post(':treeId/rotate-share-token')
  rotateShareToken(
    @Param('treeId', new ParseUUIDPipe()) treeId: string,
    @Headers('x-share-token') shareToken?: string,
  ) {
    return this.treesService.rotateShareToken(treeId, shareToken);
  }

  @Get(':treeId')
  findOne(
    @Param('treeId', new ParseUUIDPipe()) treeId: string,
    @Headers('x-share-token') shareToken?: string,
  ) {
    return this.treesService.findOne(treeId, shareToken);
  }

  @Patch(':treeId')
  update(
    @Param('treeId', new ParseUUIDPipe()) treeId: string,
    @Body() dto: UpdateTreeDto,
    @Headers('x-share-token') shareToken?: string,
  ) {
    return this.treesService.update(treeId, dto, shareToken);
  }

  @Delete(':treeId')
  remove(
    @Param('treeId', new ParseUUIDPipe()) treeId: string,
    @Headers('x-share-token') shareToken?: string,
  ) {
    return this.treesService.remove(treeId, shareToken);
  }

  @Get(':treeId/graph')
  getGraph(
    @Param('treeId', new ParseUUIDPipe()) treeId: string,
    @Headers('x-share-token') shareToken?: string,
  ) {
    return this.treesService.getGraph(treeId, shareToken);
  }

  @Get(':treeId/relationship')
  getRelationship(
    @Param('treeId', new ParseUUIDPipe()) treeId: string,
    @Query('personA') personA: string,
    @Query('personB') personB: string,
    @Headers('x-share-token') shareToken?: string,
  ) {
    return this.treesService.getRelationship(treeId, personA, personB, shareToken);
  }
}
