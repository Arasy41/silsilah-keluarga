import {
  Body,
  Controller,
  Delete,
  Headers,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { AllowShareToken, OwnerId } from '../common/workspace-auth.guard';
import { UnionsService } from './unions.service';
import { CreateUnionDto } from './dto/create-union.dto';
import { UpdateUnionDto } from './dto/update-union.dto';
import { AddUnionChildDto } from './dto/add-union-child.dto';

@Controller()
export class UnionsController {
  constructor(private readonly unionsService: UnionsService) {}

  @AllowShareToken()
  @Post('trees/:treeId/unions')
  create(
    @Param('treeId', new ParseUUIDPipe()) treeId: string,
    @Body() dto: CreateUnionDto,
    @OwnerId() ownerId?: string,
    @Headers('x-share-token') shareToken?: string,
  ) {
    return this.unionsService.create(treeId, dto, ownerId, shareToken);
  }

  @AllowShareToken()
  @Patch('unions/:id')
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateUnionDto,
    @OwnerId() ownerId?: string,
    @Headers('x-share-token') shareToken?: string,
  ) {
    return this.unionsService.update(id, dto, ownerId, shareToken);
  }

  @AllowShareToken()
  @Delete('unions/:id')
  remove(
    @Param('id', new ParseUUIDPipe()) id: string,
    @OwnerId() ownerId?: string,
    @Headers('x-share-token') shareToken?: string,
  ) {
    return this.unionsService.remove(id, ownerId, shareToken);
  }

  @AllowShareToken()
  @Post('unions/:unionId/children')
  addChild(
    @Param('unionId', new ParseUUIDPipe()) unionId: string,
    @Body() dto: AddUnionChildDto,
    @OwnerId() ownerId?: string,
    @Headers('x-share-token') shareToken?: string,
  ) {
    return this.unionsService.addChild(unionId, dto, ownerId, shareToken);
  }

  @AllowShareToken()
  @Delete('unions/:unionId/children/:childId')
  removeChild(
    @Param('unionId', new ParseUUIDPipe()) unionId: string,
    @Param('childId', new ParseUUIDPipe()) childId: string,
    @OwnerId() ownerId?: string,
    @Headers('x-share-token') shareToken?: string,
  ) {
    return this.unionsService.removeChild(unionId, childId, ownerId, shareToken);
  }
}
