import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { PropertyType, TaxMode } from '../../../shared';

export class CreateProjectDto {
  @IsString()
  name!: string;

  @IsString()
  location!: string;

  @IsOptional()
  @IsString()
  village?: string;

  @IsString()
  city!: string;

  @IsOptional()
  @IsString()
  zone?: string;

  @IsOptional()
  @IsString()
  reraNumber?: string;

  @IsOptional()
  @IsEnum(PropertyType)
  propertyType?: PropertyType;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsString()
  expectedCompletion?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  defaultGstPercent?: number;

  @IsOptional()
  @IsEnum(TaxMode)
  taxMode?: TaxMode;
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

  @IsOptional()
  @IsString()
  unitName?: string;

  @IsInt()
  @Min(0)
  floorNumber!: number;

  @IsString()
  unitType!: string;

  @IsOptional()
  @IsString()
  dimensions?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  widthFt?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  lengthFt?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  ratePerSqFt?: number;

  @IsNumber()
  @Min(1)
  carpetAreaSqFt!: number;

  @IsNumber()
  @Min(1)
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
  @Min(0)
  @Max(100)
  gstPercent?: number;

  @IsOptional()
  @IsEnum(TaxMode)
  taxMode?: TaxMode;

  @IsOptional()
  @IsBoolean()
  clientAgreementDone?: boolean;

  @IsOptional()
  @IsBoolean()
  withoutPossessionAgreementDone?: boolean;
}

export class UpdateProjectTaxDto {
  @IsNumber()
  @Min(0)
  @Max(100)
  defaultGstPercent!: number;

  @IsEnum(TaxMode)
  taxMode!: TaxMode;

  @IsOptional()
  @IsBoolean()
  applyToExistingUnits?: boolean;
}

export class UpdateUnitDetailsDto {
  @IsOptional()
  @IsString()
  unitNumber?: string;

  @IsOptional()
  @IsString()
  unitName?: string;

  @IsOptional()
  @IsString()
  unitType?: string;

  @IsOptional()
  @IsString()
  dimensions?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  widthFt?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  lengthFt?: number;

  @IsOptional()
  @IsNumber()
  @Min(1)
  carpetAreaSqFt?: number;

  @IsOptional()
  @IsNumber()
  @Min(1)
  superBuiltUpSqFt?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  ratePerSqFt?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  gstPercent?: number;

  @IsOptional()
  @IsEnum(TaxMode)
  taxMode?: TaxMode;

  @IsOptional()
  @IsNumber()
  @Min(0)
  basePrice?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  floorRiseAmount?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  plcAmount?: number;

  @IsOptional()
  @IsBoolean()
  clientAgreementDone?: boolean;

  @IsOptional()
  @IsBoolean()
  withoutPossessionAgreementDone?: boolean;
}

export class FloorPricingItemDto {
  @IsInt()
  @Min(0)
  floorNumber!: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  basePrice?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  floorRiseAmount?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  gstPercent?: number;

  @IsOptional()
  @IsEnum(TaxMode)
  taxMode?: TaxMode;
}

export class UpdateFloorPricingDto {
  @IsOptional()
  @IsString()
  towerId?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => FloorPricingItemDto)
  floors!: FloorPricingItemDto[];
}

export class PlanProjectUnitsDto {
  @IsOptional()
  @IsString()
  towerId?: string;

  @IsOptional()
  @IsString()
  towerName?: string;

  @IsOptional()
  @IsString()
  towerCode?: string;

  @IsOptional()
  @IsString()
  unitPrefix?: string;

  @IsOptional()
  @IsString()
  unitNamePrefix?: string;

  @IsInt()
  @Min(0)
  startFloor!: number;

  @IsInt()
  @Min(0)
  endFloor!: number;

  @IsInt()
  @Min(1)
  unitsPerFloor!: number;

  @IsString()
  unitType!: string;

  @IsOptional()
  @IsString()
  dimensions?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  widthFt?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  lengthFt?: number;

  @IsOptional()
  @IsNumber()
  @Min(1)
  carpetAreaSqFt?: number;

  @IsOptional()
  @IsNumber()
  @Min(1)
  superBuiltUpSqFt?: number;

  @IsOptional()
  @IsString()
  facing?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  ratePerSqFt?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  basePrice?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  floorRiseIncrement?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  plcAmount?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  gstPercent?: number;

  @IsOptional()
  @IsEnum(TaxMode)
  taxMode?: TaxMode;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => FloorPricingItemDto)
  floorOverrides?: FloorPricingItemDto[];

  @IsOptional()
  @IsBoolean()
  overwriteExisting?: boolean;
}

export class UpdateUnitStatusDto {
  @IsString()
  status!: string; // AVAILABLE, BOOKED, SOLD

  @IsOptional()
  @IsString()
  customerId?: string;

  @IsOptional()
  @IsString()
  buyerName?: string;

  @IsOptional()
  @IsString()
  buyerPhone?: string;

  @IsOptional()
  @IsString()
  buyerEmail?: string;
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
