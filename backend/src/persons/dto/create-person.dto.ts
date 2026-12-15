import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { ChildRelationType, Gender, UnionStatus } from '@prisma/client';

export class CreatePersonDto {
  @IsString()
  @MinLength(1)
  @MaxLength(150)
  full_name: string;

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
  @IsString()
  notes?: string | null;

  // Contextual quick-add options
  @IsOptional()
  @IsUUID()
  union_id?: string;

  @IsOptional()
  @IsIn(['CHILD', 'PARTNER'])
  link_as?: 'CHILD' | 'PARTNER';

  @IsOptional()
  @IsEnum(ChildRelationType)
  relation_type?: ChildRelationType;

  @IsOptional()
  @IsInt()
  @Min(1)
  birth_order?: number;

  @IsOptional()
  @IsUUID()
  partner_of_person_id?: string;

  @IsOptional()
  @IsEnum(UnionStatus)
  union_status?: UnionStatus;

  @IsOptional()
  @IsDateString()
  marriage_date?: string | null;

  @IsOptional()
  @IsUUID()
  parent_of_person_id?: string;

  @IsOptional()
  @IsUUID()
  child_of_person_id?: string;
}
