import { IsEmail, IsNumber, IsOptional, IsString } from 'class-validator';

export class CreateLeadDto {
  @IsString()
  fullName!: string;

  @IsString()
  phone!: string;

  @IsOptional()
  @IsString()
  secondaryPhone?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  city?: string;

  @IsString()
  projectId!: string;

  @IsString()
  sourceCode!: string;

  @IsOptional()
  @IsString()
  assignedToId?: string;

  @IsOptional()
  @IsString()
  priority?: string;

  @IsOptional()
  @IsNumber()
  budgetMin?: number;

  @IsOptional()
  @IsNumber()
  budgetMax?: number;

  @IsOptional()
  @IsString()
  preferredUnitType?: string;

  @IsOptional()
  @IsString()
  notesSummary?: string;
}

export class AssignLeadDto {
  @IsString()
  assignedToId!: string;

  @IsOptional()
  @IsString()
  reason?: string;
}

export class UpdateLeadStageDto {
  @IsString()
  stage!: string;

  @IsOptional()
  @IsString()
  lostReason?: string;

  @IsOptional()
  @IsString()
  note?: string;
}

export class CreateInteractionDto {
  @IsString()
  channel!: string; // CALL, WHATSAPP, EMAIL, NOTE

  @IsOptional()
  @IsString()
  direction?: string;

  @IsOptional()
  @IsString()
  outcome?: string;

  @IsString()
  summary!: string;

  @IsOptional()
  @IsNumber()
  durationSeconds?: number;
}

export class ImportLeadsCsvDto {
  @IsString()
  projectId!: string;

  @IsString()
  csvText!: string;
}

export class UpdateLeadPriorityDto {
  @IsString()
  priority!: string;
}
