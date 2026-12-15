import {
  Body,
  Controller,
  Delete,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { UnionsService } from './unions.service';
import { CreateUnionDto } from './dto/create-union.dto';
import { UpdateUnionDto } from './dto/update-union.dto';
import { AddUnionChildDto } from './dto/add-union-child.dto';

@Controller()
export class UnionsController {
  constructor(private readonly unionsService: UnionsService) {}

  @Post('trees/:treeId/unions')
  create(
    @Param('treeId', new ParseUUIDPipe()) treeId: string,
    @Body() dto: CreateUnionDto,
  ) {
    return this.unionsService.create(treeId, dto);
  }

  @Patch('unions/:id')
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateUnionDto,
  ) {
    return this.unionsService.update(id, dto);
  }

  @Delete('unions/:id')
  remove(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.unionsService.remove(id);
  }

  @Post('unions/:unionId/children')
  addChild(
    @Param('unionId', new ParseUUIDPipe()) unionId: string,
    @Body() dto: AddUnionChildDto,
  ) {
    return this.unionsService.addChild(unionId, dto);
  }

  @Delete('unions/:unionId/children/:childId')
  removeChild(
    @Param('unionId', new ParseUUIDPipe()) unionId: string,
    @Param('childId', new ParseUUIDPipe()) childId: string,
  ) {
    return this.unionsService.removeChild(unionId, childId);
  }
}
