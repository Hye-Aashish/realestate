import { IsBoolean, IsOptional, IsString } from 'class-validator';

export class CreateBookingDto {
  @IsString()
  customerId!: string;

  @IsOptional()
  @IsString()
  leadId?: string;

  @IsString()
  projectId!: string;

  @IsString()
  unitId!: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class UpdateBookingDto {
  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsString()
  agreementStatus?: string;

  @IsOptional()
  @IsBoolean()
  kycPanVerified?: boolean;

  @IsOptional()
  @IsBoolean()
  kycAadhaarDone?: boolean;

  @IsOptional()
  @IsBoolean()
  allotmentIssued?: boolean;

  @IsOptional()
  @IsBoolean()
  clientAgreementDone?: boolean;

  @IsOptional()
  @IsBoolean()
  withoutPossessionAgreementDone?: boolean;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class CancelBookingDto {
  @IsString()
  cancellationReason!: string;
}
