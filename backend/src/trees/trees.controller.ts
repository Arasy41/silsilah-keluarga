import {
  Body,
  Controller,
  Delete,
  Get,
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

  @Get(':treeId')
  findOne(@Param('treeId', new ParseUUIDPipe()) treeId: string) {
    return this.treesService.findOne(treeId);
  }

  @Patch(':treeId')
  update(
    @Param('treeId', new ParseUUIDPipe()) treeId: string,
    @Body() dto: UpdateTreeDto,
  ) {
    return this.treesService.update(treeId, dto);
  }

  @Delete(':treeId')
  remove(@Param('treeId', new ParseUUIDPipe()) treeId: string) {
    return this.treesService.remove(treeId);
  }

  @Get(':treeId/graph')
  getGraph(@Param('treeId', new ParseUUIDPipe()) treeId: string) {
    return this.treesService.getGraph(treeId);
  }

  @Get(':treeId/relationship')
  getRelationship(
    @Param('treeId', new ParseUUIDPipe()) treeId: string,
    @Query('personA') personA: string,
    @Query('personB') personB: string,
  ) {
    return this.treesService.getRelationship(treeId, personA, personB);
  }
}
