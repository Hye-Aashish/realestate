import { IsArray, IsBoolean, IsDateString, IsInt, IsNumber, IsOptional, IsString, Min } from 'class-validator';

export class CreatePipelineStageDto {
  @IsString()
  name!: string;

  @IsOptional()
  @IsString()
  code?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  order?: number;

  @IsOptional()
  @IsString()
  color?: string;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;

  @IsOptional()
  @IsBoolean()
  isTerminalWon?: boolean;

  @IsOptional()
  @IsBoolean()
  isTerminalLost?: boolean;
}

export class UpdatePipelineStageDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  order?: number;

  @IsOptional()
  @IsString()
  color?: string;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;

  @IsOptional()
  @IsBoolean()
  isTerminalWon?: boolean;

  @IsOptional()
  @IsBoolean()
  isTerminalLost?: boolean;
}

export class ReorderStagesDto {
  @IsArray()
  @IsString({ each: true })
  stageIds!: string[];
}

export class CreateFollowUpDto {
  @IsString()
  leadId!: string;

  @IsDateString()
  scheduledAt!: string;

  @IsOptional()
  @IsString()
  channel?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class CompleteFollowUpDto {
  @IsString()
  outcome!: string;

  @IsOptional()
  @IsDateString()
  nextScheduledAt?: string;

  @IsOptional()
  @IsString()
  nextNotes?: string;
}

export class CreateSiteVisitDto {
  @IsString()
  leadId!: string;

  @IsDateString()
  scheduledAt!: string;

  @IsOptional()
  @IsString()
  interestedUnitId?: string;

  @IsOptional()
  @IsString()
  attendedById?: string;
}

export class CompleteSiteVisitDto {
  @IsString()
  discussionSummary!: string;

  @IsOptional()
  @IsNumber()
  budgetDiscussed?: number;

  @IsOptional()
  @IsString()
  feedback?: string;

  @IsOptional()
  @IsString()
  interestedUnitId?: string;
}

export class CreateTaskDto {
  @IsString()
  title!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  leadId?: string;

  @IsOptional()
  @IsString()
  projectId?: string;

  @IsDateString()
  dueDate!: string;

  @IsOptional()
  @IsString()
  priority?: string;
}

export class UpdateTaskStatusDto {
  @IsString()
  status!: string;
}
