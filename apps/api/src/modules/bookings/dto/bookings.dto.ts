import { IsBoolean, IsNumber, IsOptional, IsString, Min } from 'class-validator';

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

  @IsNumber()
  @Min(0)
  totalDealAmount!: number;

  @IsNumber()
  @Min(1)
  bookingAmount!: number;

  @IsOptional()
  @IsString()
  paymentMode?: string;

  @IsOptional()
  @IsString()
  referenceNo?: string;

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
  @IsString()
  notes?: string;
}

export class RecordPaymentDto {
  @IsString()
  milestone!: string;

  @IsNumber()
  @Min(1)
  amount!: number;

  @IsOptional()
  @IsString()
  paymentMode?: string;

  @IsOptional()
  @IsString()
  referenceNo?: string;

  @IsOptional()
  @IsString()
  remarks?: string;
}

export class CancelBookingDto {
  @IsString()
  cancellationReason!: string;

  @IsNumber()
  @Min(0)
  deductionAmount!: number;
}
