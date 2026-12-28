// ही DTO / Validation फाइल आहे: Frontend कडून येणारा डेटा बरोबर आहे का ते तपासते.
import { Transform, Type } from 'class-transformer';
import {
    ArrayMaxSize,
    IsArray,
    IsBoolean,
    IsDateString,
    IsIn,
    IsInt,
    IsNumber,
    IsOptional,
    IsString,
    Matches,
    MaxLength,
    Min,
    ValidateNested,
} from 'class-validator';
import {
    FURNISHING_STATUSES,
    PARKING_TYPES,
    RENT_FREQUENCIES,
    UNIT_FACINGS,
    UNIT_STATUSES,
} from '../Unit.schema.js';
import type {
    FurnishingStatus,
    ParkingType,
    RentFrequency,
    UnitFacing,
    UnitStatus,
} from '../Unit.schema.js';

export class RoomImagesDto {
    @IsOptional()
    @IsString()
    living?: string;

    @IsOptional()
    @IsString()
    kitchen?: string;

    @IsOptional()
    @IsString()
    bedroom?: string;

    @IsOptional()
    @IsString()
    bathroom?: string;

    @IsOptional()
    @IsString()
    balcony?: string;
}

// One unit sent by the frontend form
export class UnitItemDto {
    @IsString()
    @MaxLength(20)
    @Matches(/^(?!.* {2})[A-Za-z0-9][A-Za-z0-9 /-]*$/, {
        message: 'Unit number can contain only letters, numbers, single spaces, - and /',
    })
    unitNumber: string;

    @IsOptional()
    @IsString()
    @MaxLength(10)
    wing?: string;

    @IsOptional()
    @IsInt()
    @Min(0)
    floor?: number;

    @IsOptional()
    @IsString()
    @MaxLength(30)
    type?: string;

    @Transform(({ value }: { value: unknown }) =>
        typeof value === 'string' ? value.toLowerCase() : value,
    )
    @IsIn(UNIT_STATUSES)
    status: UnitStatus;

    @IsNumber()
    @Min(0)
    rentAmount: number;

    @IsNumber()
    @Min(0)
    depositAmount: number;

    // --- Area Details ---
    @IsOptional()
    @IsNumber()
    @Min(0)
    carpetArea?: number;

    @IsOptional()
    @IsNumber()
    @Min(0)
    builtUpArea?: number;

    @IsOptional()
    @IsNumber()
    @Min(0)
    superBuiltUpArea?: number;

    @IsOptional()
    @IsNumber()
    @Min(0)
    balconyArea?: number;

    // --- Room Details ---
    @IsOptional()
    @IsInt()
    @Min(0)
    bedrooms?: number;

    @IsOptional()
    @IsInt()
    @Min(0)
    bathrooms?: number;

    @IsOptional()
    @IsInt()
    @Min(0)
    balconies?: number;

    // --- Unit Details ---
    @IsOptional()
    @IsIn(UNIT_FACINGS)
    facing?: UnitFacing;

    @IsOptional()
    @IsString()
    @MaxLength(30)
    floorLabel?: string;

    @IsOptional()
    @IsString()
    @MaxLength(50)
    viewType?: string;

    // --- Furnishing Details ---
    @IsOptional()
    @IsIn(FURNISHING_STATUSES)
    furnishingStatus?: FurnishingStatus;

    @IsOptional()
    @IsArray()
    @IsString({ each: true })
    furnishings?: string[];

    // --- Amenities & Parking ---
    @IsOptional()
    @IsArray()
    @IsString({ each: true })
    amenities?: string[];

    @IsOptional()
    @IsInt()
    @Min(0)
    parkingSlots?: number;

    @IsOptional()
    @IsIn(PARKING_TYPES)
    parkingType?: ParkingType;

    // --- Rental Details ---
    @IsOptional()
    @IsNumber()
    @Min(0)
    maintenanceCharges?: number;

    @IsOptional()
    @IsIn(RENT_FREQUENCIES)
    rentFrequency?: RentFrequency;

    @IsOptional()
    @IsDateString()
    availableFrom?: string | null;

    @IsOptional()
    @IsBoolean()
    isAvailableForRent?: boolean;

    // --- Images & Description ---
    @IsOptional()
    @IsString()
    floorPlanImage?: string;

    @IsOptional()
    @ValidateNested()
    @Type(() => RoomImagesDto)
    roomImages?: RoomImagesDto;

    @IsOptional()
    @IsString()
    @MaxLength(1000)
    description?: string;
}

// The full list of units of one property
export class SyncUnitsDto {
    @IsArray()
    @ArrayMaxSize(2000, { message: 'A property can have at most 2000 units' })
    @ValidateNested({ each: true })
    @Type(() => UnitItemDto)
    units: UnitItemDto[];
}