import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsOptional,
  IsUUID,
} from 'class-validator';
import { ChildRelationType, UnionStatus } from '@prisma/client';

export class LinkRelationDto {
  @IsUUID()
  source_person_id: string;

  @IsUUID()
  target_person_id: string;

  @IsIn(['PARTNER', 'CHILD', 'PARENT'])
  relation: 'PARTNER' | 'CHILD' | 'PARENT';

  @IsOptional()
  @IsUUID()
  union_id?: string | null;

  @IsOptional()
  @IsEnum(UnionStatus)
  union_status?: UnionStatus;

  @IsOptional()
  @IsDateString()
  marriage_date?: string | null;

  @IsOptional()
  @IsEnum(ChildRelationType)
  relation_type?: ChildRelationType;

  @IsOptional()
  @IsBoolean()
  replace_existing_parents?: boolean;
}
