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
import { AllowShareToken, OwnerId } from '../common/workspace-auth.guard';
import { PersonsService } from './persons.service';
import { CreatePersonDto } from './dto/create-person.dto';
import { UpdatePersonDto } from './dto/update-person.dto';

@Controller()
export class PersonsController {
  constructor(private readonly personsService: PersonsService) {}

  @AllowShareToken()
  @Post('trees/:treeId/persons')
  create(
    @Param('treeId', new ParseUUIDPipe()) treeId: string,
    @Body() dto: CreatePersonDto,
    @Query('returnGraph') returnGraph?: string,
    @OwnerId() ownerId?: string,
    @Headers('x-share-token') shareToken?: string,
  ) {
    return this.personsService.create(
      treeId,
      dto,
      ownerId,
      shareToken,
      returnGraph === 'true',
    );
  }

  // Must come before persons/:id to avoid UUID pipe matching "check-nik-match"
  @AllowShareToken()
  @Get('persons/check-nik-match')
  checkNikMatch(
    @Query('nik') nik?: string,
    @Query('personId') personId?: string,
    @Query('excludeTreeId') excludeTreeId?: string,
    @OwnerId() ownerId?: string,
    @Headers('x-share-token') shareToken?: string,
  ) {
    return this.personsService.checkNikMatch(nik, personId, excludeTreeId, ownerId, shareToken);
  }

  @AllowShareToken()
  @Get('persons/:id')
  findOne(
    @Param('id', new ParseUUIDPipe()) id: string,
    @OwnerId() ownerId?: string,
    @Headers('x-share-token') shareToken?: string,
  ) {
    return this.personsService.findOne(id, ownerId, shareToken);
  }

  @AllowShareToken()
  @Get('persons/:id/delete-impact')
  getDeleteImpact(
    @Param('id', new ParseUUIDPipe()) id: string,
    @OwnerId() ownerId?: string,
    @Headers('x-share-token') shareToken?: string,
  ) {
    return this.personsService.getDeleteImpact(id, ownerId, shareToken);
  }

  @AllowShareToken()
  @Patch('persons/:id')
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdatePersonDto,
    @Query('returnGraph') returnGraph?: string,
    @OwnerId() ownerId?: string,
    @Headers('x-share-token') shareToken?: string,
  ) {
    return this.personsService.update(
      id,
      dto,
      ownerId,
      shareToken,
      returnGraph === 'true',
    );
  }

  @AllowShareToken()
  @Delete('persons/:id')
  remove(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query('returnGraph') returnGraph?: string,
    @OwnerId() ownerId?: string,
    @Headers('x-share-token') shareToken?: string,
  ) {
    return this.personsService.remove(
      id,
      ownerId,
      shareToken,
      returnGraph === 'true',
    );
  }
}
