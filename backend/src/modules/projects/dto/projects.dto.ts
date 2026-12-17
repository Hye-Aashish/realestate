import { IsBoolean, IsDateString, IsInt, IsNumber, IsOptional, IsString, Min } from 'class-validator';

export class CreateProjectDto {
  @IsString()
  name!: string;

  @IsString()
  location!: string;

  @IsString()
  city!: string;

  @IsOptional()
  @IsString()
  zone?: string;

  @IsOptional()
  @IsString()
  reraNumber?: string;

  @IsOptional()
  @IsString()
  propertyType?: string;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsString()
  expectedCompletion?: string;

  @IsOptional()
  @IsString()
  description?: string;
}

export class CreateTowerDto {
  @IsString()
  name!: string;

  @IsString()
  code!: string;

  @IsInt()
  @Min(1)
  totalFloors!: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  unitsPerFloor?: number;
}

export class CreateUnitDto {
  @IsString()
  towerId!: string;

  @IsString()
  unitNumber!: string;

  @IsInt()
  @Min(0)
  floorNumber!: number;

  @IsString()
  unitType!: string;

  @IsNumber()
  @Min(100)
  carpetAreaSqFt!: number;

  @IsNumber()
  @Min(100)
  superBuiltUpSqFt!: number;

  @IsOptional()
  @IsString()
  facing?: string;

  @IsNumber()
  @Min(0)
  basePrice!: number;

  @IsOptional()
  @IsNumber()
  floorRiseAmount?: number;

  @IsOptional()
  @IsNumber()
  plcAmount?: number;

  @IsOptional()
  @IsNumber()
  gstPercent?: number;
}

export class UpdateUnitStatusDto {
  @IsString()
  status!: string; // AVAILABLE, RESERVED, BOOKED, SOLD

  @IsOptional()
  @IsString()
  reservedForLeadId?: string;
}

export class CreateOfferDto {
  @IsString()
  title!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsString()
  discountType!: string; // FLAT, PERCENT

  @IsNumber()
  @Min(0)
  discountValue!: number;

  @IsDateString()
  validFrom!: string;

  @IsDateString()
  validTo!: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
