import { IsBoolean, IsEnum, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { TreePrivacy } from '@prisma/client';

export class CreateTreeDto {
  @IsString()
  @MinLength(1)
  @MaxLength(150)
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsUUID()
  owner_id?: string;

  @IsOptional()
  @IsEnum(TreePrivacy)
  privacy?: TreePrivacy;

  @IsOptional()
  @IsBoolean()
  is_discoverable?: boolean;
}
