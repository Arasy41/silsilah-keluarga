import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { Gender } from '@prisma/client';

export class UpdatePersonDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(150)
  full_name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  nickname?: string | null;

  @IsOptional()
  @IsEnum(Gender)
  gender?: Gender;

  @IsOptional()
  @IsDateString()
  birth_date?: string | null;

  @IsOptional()
  @IsDateString()
  death_date?: string | null;

  @IsOptional()
  @IsBoolean()
  is_alive?: boolean;

  @IsOptional()
  @IsString()
  photo_url?: string | null;

  @IsOptional()
  @IsString()
  nik?: string | null;

  @IsOptional()
  @IsBoolean()
  clear_nik?: boolean;

  @IsOptional()
  @IsString()
  notes?: string | null;
}
