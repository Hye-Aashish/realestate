import { IsArray, IsBoolean, IsEmail, IsInt, IsNumber, IsOptional, IsString, Min, MinLength } from 'class-validator';

export class CreateEmployeeDto {
  @IsString()
  fullName!: string;

  @IsEmail()
  email!: string;

  @IsString()
  phone!: string;

  @IsOptional()
  @IsString()
  designation?: string;

  @IsString()
  roleCode!: string;

  @IsOptional()
  @IsString()
  managerId?: string;

  @IsOptional()
  @IsArray()
  siteIds?: string[];

  @IsString()
  @MinLength(6)
  password!: string;
}

export class UpdateEmployeeDto {
  @IsOptional()
  @IsString()
  fullName?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  designation?: string;

  @IsOptional()
  @IsString()
  roleCode?: string;

  @IsOptional()
  @IsString()
  managerId?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CheckInDto {
  @IsOptional()
  @IsString()
  projectId?: string;

  @IsOptional()
  @IsString()
  locationTag?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class CreateLeaveDto {
  @IsString()
  startDate!: string;

  @IsString()
  endDate!: string;

  @IsString()
  leaveType!: string;

  @IsString()
  reason!: string;
}

export class UpsertTargetDto {
  @IsString()
  userId!: string;

  @IsOptional()
  @IsString()
  projectId?: string;

  @IsString()
  month!: string; // YYYY-MM

  @IsInt()
  @Min(0)
  leadsTarget!: number;

  @IsInt()
  @Min(0)
  visitsTarget!: number;

  @IsInt()
  @Min(0)
  bookingsTarget!: number;
}

export class AssignSitesDto {
  @IsArray()
  @IsString({ each: true })
  siteIds!: string[];
}

export class DecideLeaveDto {
  @IsString()
  status!: string;

  @IsOptional()
  @IsString()
  reviewNote?: string;
}
