import { IsBoolean, IsEnum, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { TreePrivacy } from '@prisma/client';

export class UpdateTreeDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(150)
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(TreePrivacy)
  privacy?: TreePrivacy;

  @IsOptional()
  @IsBoolean()
  is_discoverable?: boolean;
}
