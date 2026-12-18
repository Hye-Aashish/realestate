import { IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';

export class CreateTicketDto {
  @IsString()
  customerId!: string;

  @IsString()
  projectId!: string;

  @IsString()
  category!: string;

  @IsString()
  subject!: string;

  @IsString()
  description!: string;

  @IsOptional()
  @IsString()
  priority?: string;

  @IsOptional()
  @IsString()
  assignedToId?: string;
}

export class UpdateTicketDto {
  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsString()
  resolutionNote?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(5)
  csatRating?: number;

  @IsOptional()
  @IsString()
  assignedToId?: string;
}

export class CreateConstructionUpdateDto {
  @IsString()
  projectId!: string;

  @IsOptional()
  @IsString()
  towerId?: string;

  @IsString()
  milestoneTitle!: string;

  @IsOptional()
  @IsString()
  floorRange?: string;

  @IsNumber()
  @Min(0)
  @Max(100)
  progressPercent!: number;

  @IsOptional()
  @IsString()
  expectedCompletion?: string;

  @IsString()
  summary!: string;
}

export class CreateConstructionMilestoneDto {
  @IsString()
  projectId!: string;

  @IsOptional()
  @IsString()
  towerId?: string;

  @IsString()
  stageName!: string;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  weightPercent?: number;

  @IsOptional()
  @IsNumber()
  @Min(1)
  totalUnitsWork?: number;

  @IsOptional()
  @IsString()
  unitLabel?: string;

  @IsOptional()
  @IsNumber()
  order?: number;
}

export class UpdateConstructionMilestoneDto {
  @IsOptional()
  @IsNumber()
  @Min(0)
  completedUnitsWork?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  completionPercent?: number;

  @IsOptional()
  @IsString()
  note?: string;

  @IsOptional()
  @IsString()
  expectedCompletion?: string;
}
