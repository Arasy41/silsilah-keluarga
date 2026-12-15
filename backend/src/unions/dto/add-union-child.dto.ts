import { IsEnum, IsInt, IsOptional, IsUUID, Min } from 'class-validator';
import { ChildRelationType } from '@prisma/client';

export class AddUnionChildDto {
  @IsUUID()
  child_id: string;

  @IsOptional()
  @IsEnum(ChildRelationType)
  relation_type?: ChildRelationType;

  @IsOptional()
  @IsInt()
  @Min(1)
  birth_order?: number;
}
