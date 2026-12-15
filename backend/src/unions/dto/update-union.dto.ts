import { IsDateString, IsEnum, IsOptional, IsUUID } from 'class-validator';
import { UnionStatus } from '@prisma/client';

export class UpdateUnionDto {
  @IsOptional()
  @IsUUID()
  partner1_id?: string | null;

  @IsOptional()
  @IsUUID()
  partner2_id?: string | null;

  @IsOptional()
  @IsEnum(UnionStatus)
  status?: UnionStatus;

  @IsOptional()
  @IsDateString()
  marriage_date?: string | null;
}
