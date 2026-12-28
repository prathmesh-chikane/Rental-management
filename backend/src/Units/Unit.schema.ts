// ही MongoDB (Mongoose) Schema फाइल आहे: Database मधील Collection ची रचना ठरवते.
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type UnitDocument = HydratedDocument<Unit>;

export const UNIT_STATUSES = ['vacant', 'occupied', 'maintenance'] as const;
export type UnitStatus = (typeof UNIT_STATUSES)[number];

export const UNIT_FACINGS = [
    '',
    'North',
    'South',
    'East',
    'West',
    'North-East',
    'North-West',
    'South-East',
    'South-West',
] as const;
export type UnitFacing = (typeof UNIT_FACINGS)[number];

export const FURNISHING_STATUSES = [
    'Furnished',
    'Semi-Furnished',
    'Unfurnished',
] as const;
export type FurnishingStatus = (typeof FURNISHING_STATUSES)[number];

export const PARKING_TYPES = ['', 'Covered', 'Open'] as const;
export type ParkingType = (typeof PARKING_TYPES)[number];

export const RENT_FREQUENCIES = ['Monthly', 'Quarterly', 'Yearly'] as const;
export type RentFrequency = (typeof RENT_FREQUENCIES)[number];

@Schema({ _id: false })
export class UnitRoomImages {
    @Prop({ type: String, default: '' })
    living: string;

    @Prop({ type: String, default: '' })
    kitchen: string;

    @Prop({ type: String, default: '' })
    bedroom: string;

    @Prop({ type: String, default: '' })
    bathroom: string;

    @Prop({ type: String, default: '' })
    balcony: string;
}

export const UnitRoomImagesSchema = SchemaFactory.createForClass(UnitRoomImages);

// One flat / shop / office, for example "A-101".
@Schema({ timestamps: true, collection: 'units' })
export class Unit {
    // Which landlord (organization) owns this unit
    @Prop({ type: Types.ObjectId, ref: 'Organization', required: true, index: true })
    organizationId: Types.ObjectId;

    // Which property (building) this unit is inside
    @Prop({ type: Types.ObjectId, ref: 'Property', required: true, index: true })
    propertyId: Types.ObjectId;

    // "A-101". Always saved in CAPITAL letters, so "a-101" and "A-101" are the same unit.
    @Prop({ type: String, required: true, trim: true, uppercase: true, maxlength: 20 })
    unitNumber: string;

    // "A", "B" ... (can be empty for a building without wings)
    @Prop({ type: String, trim: true, uppercase: true, default: '', maxlength: 10 })
    wing: string;

    @Prop({ type: Number, default: 0, min: 0 })
    floor: number;

    // "1 BHK", "2 BHK", "Shop", "Office" ...
    @Prop({ type: String, trim: true, default: '', maxlength: 30 })
    type: string;

    // --- Area Details (sq ft) ---
    @Prop({ type: Number, default: 0, min: 0 })
    carpetArea: number;

    @Prop({ type: Number, default: 0, min: 0 })
    builtUpArea: number;

    @Prop({ type: Number, default: 0, min: 0 })
    superBuiltUpArea: number;

    @Prop({ type: Number, default: 0, min: 0 })
    balconyArea: number;

    // --- Room Details ---
    @Prop({ type: Number, default: 0, min: 0 })
    bedrooms: number;

    @Prop({ type: Number, default: 0, min: 0 })
    bathrooms: number;

    @Prop({ type: Number, default: 0, min: 0 })
    balconies: number;

    // --- Unit Details ---
    @Prop({ type: String, enum: UNIT_FACINGS, default: '' })
    facing: UnitFacing;

    @Prop({ type: String, trim: true, default: '', maxlength: 30 })
    floorLabel: string;

    @Prop({ type: String, trim: true, default: '', maxlength: 50 })
    viewType: string;

    // --- Furnishing Details ---
    @Prop({ type: String, enum: FURNISHING_STATUSES, default: 'Unfurnished' })
    furnishingStatus: FurnishingStatus;

    @Prop({ type: [String], default: [] })
    furnishings: string[];

    // --- Amenities & Parking ---
    @Prop({ type: [String], default: [] })
    amenities: string[];

    @Prop({ type: Number, default: 0, min: 0 })
    parkingSlots: number;

    @Prop({ type: String, enum: PARKING_TYPES, default: '' })
    parkingType: ParkingType;

    // --- Rental Details ---
    @Prop({ type: Number, default: 0, min: 0 })
    rentAmount: number;

    @Prop({ type: Number, default: 0, min: 0 })
    depositAmount: number;

    @Prop({ type: Number, default: 0, min: 0 })
    maintenanceCharges: number;

    @Prop({ type: String, enum: RENT_FREQUENCIES, default: 'Monthly' })
    rentFrequency: RentFrequency;

    @Prop({ type: Date, default: null })
    availableFrom: Date | null;

    @Prop({ type: Boolean, default: true })
    isAvailableForRent: boolean;

    @Prop({ type: String, enum: UNIT_STATUSES, default: 'vacant' })
    status: UnitStatus;

    // --- Images & Description ---
    @Prop({ type: String, default: '' })
    floorPlanImage: string;

    @Prop({ type: UnitRoomImagesSchema, default: () => ({}) })
    roomImages: UnitRoomImages;

    @Prop({ type: String, trim: true, default: '', maxlength: 1000 })
    description: string;

    // The tenant living in this unit (empty when the unit is Vacant)
    @Prop({ type: Types.ObjectId, ref: 'Tenant', index: true })
    tenantId?: Types.ObjectId;

    // Soft delete: we never really remove a unit, we only hide it
    @Prop({ type: Boolean, default: false, index: true })
    isDeleted: boolean;
}

export const UnitSchema = SchemaFactory.createForClass(Unit);

// Same unit number can NEVER be used twice inside the same property.
// (Deleted units are ignored, so you can re-use a number after deleting it.)
UnitSchema.index(
    { propertyId: 1, unitNumber: 1 },
    { unique: true, partialFilterExpression: { isDeleted: false } },
);