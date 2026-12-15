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
import { PersonsService } from './persons.service';
import { CreatePersonDto } from './dto/create-person.dto';
import { UpdatePersonDto } from './dto/update-person.dto';

@Controller()
export class PersonsController {
  constructor(private readonly personsService: PersonsService) {}

  @Post('trees/:treeId/persons')
  create(
    @Param('treeId', new ParseUUIDPipe()) treeId: string,
    @Body() dto: CreatePersonDto,
    @Headers('x-share-token') shareToken?: string,
  ) {
    return this.personsService.create(treeId, dto, shareToken);
  }

  // Must come before persons/:id to avoid UUID pipe matching "check-nik-match"
  @Get('persons/check-nik-match')
  checkNikMatch(
    @Query('nik') nik?: string,
    @Query('personId') personId?: string,
    @Query('excludeTreeId') excludeTreeId?: string,
  ) {
    return this.personsService.checkNikMatch(nik, personId, excludeTreeId);
  }

  @Get('persons/:id')
  findOne(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Headers('x-share-token') shareToken?: string,
  ) {
    return this.personsService.findOne(id, shareToken);
  }

  @Get('persons/:id/delete-impact')
  getDeleteImpact(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Headers('x-share-token') shareToken?: string,
  ) {
    return this.personsService.getDeleteImpact(id, shareToken);
  }

  @Patch('persons/:id')
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdatePersonDto,
    @Headers('x-share-token') shareToken?: string,
  ) {
    return this.personsService.update(id, dto, shareToken);
  }

  @Delete('persons/:id')
  remove(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Headers('x-share-token') shareToken?: string,
  ) {
    return this.personsService.remove(id, shareToken);
  }
}
