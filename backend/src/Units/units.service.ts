// ही NestJS Service फाइल आहे: मुख्य Business Logic आणि MongoDB (Mongoose) सोबत डेटा व्यवहार येथे होतात.
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model, Types } from 'mongoose';
import { Property, PropertyDocument } from '../properties/schemas/property.schema.js';
import { Tenant, TenantDocument } from '../tenants/schemas/tenant.schema.js';
import { UnitItemDto } from './dto/sync-units.dto.js';
import { Unit, UnitDocument } from './Unit.schema.js';

@Injectable()
export class UnitsService {
    constructor(
        @InjectModel(Unit.name) private readonly unitModel: Model<UnitDocument>,
        @InjectModel(Property.name) private readonly propertyModel: Model<PropertyDocument>,
        @InjectModel(Tenant.name) private readonly tenantModel: Model<TenantDocument>,
    ) { }

    // All active units of one property, sorted A-101, A-102, A-201 ...
    async listForProperty(organizationId: string, propertyId: string): Promise<UnitDocument[]> {
        this.checkId(propertyId);

        const filter: Record<string, unknown> = {
            propertyId: new Types.ObjectId(propertyId),
            isDeleted: false,
        };
        if (organizationId && isValidObjectId(organizationId)) {
            filter.organizationId = new Types.ObjectId(organizationId);
        }

        const units = await this.unitModel
            .find(filter)
            .sort({ wing: 1, floor: 1, unitNumber: 1 })
            .exec();
        const occupiedUnits = units.filter((unit) => unit.status === 'occupied');
        const tenantIds = occupiedUnits
            .map((unit) => unit.tenantId)
            .filter((tenantId): tenantId is Types.ObjectId => Boolean(tenantId));
        const activeTenants = tenantIds.length > 0
            ? await this.tenantModel
                .find({
                    _id: { $in: tenantIds },
                    status: 'active',
                    approvalStatus: { $nin: ['pending', 'rejected'] },
                })
                .select('_id')
                .lean()
                .exec()
            : [];
        const activeTenantIds = new Set(activeTenants.map((tenant) => String(tenant._id)));
        const orphanedUnits = occupiedUnits.filter(
            (unit) => !unit.tenantId || !activeTenantIds.has(String(unit.tenantId)),
        );

        if (orphanedUnits.length === 0) return units;

        await this.unitModel
            .updateMany(
                { _id: { $in: orphanedUnits.map((unit) => unit._id) } },
                { $set: { status: 'vacant' }, $unset: { tenantId: 1 } },
            )
            .exec();
        await this.refreshPropertyCounts(new Types.ObjectId(propertyId));

        return this.unitModel
            .find(filter)
            .sort({ wing: 1, floor: 1, unitNumber: 1 })
            .exec();
    }

    // Makes the database match the list sent by the form:
    //   - new numbers      -> created
    //   - existing numbers -> updated
    //   - missing numbers  -> soft deleted
    async syncForProperty(
        organizationId: string,
        propertyId: string,
        items: UnitItemDto[],
    ): Promise<UnitDocument[]> {
        this.checkId(propertyId);

        // STEP 1: no duplicate numbers inside the list (A-101 and a-101 are the same)
        const duplicates = this.findDuplicates(items);
        if (duplicates.length > 0) {
            throw new BadRequestException(`Duplicate unit number: ${duplicates.join(', ')}`);
        }

        const orgId = organizationId && isValidObjectId(organizationId) ? new Types.ObjectId(organizationId) : new Types.ObjectId();
        const propId = new Types.ObjectId(propertyId);

        // STEP 2: what is already saved?
        const existing = await this.unitModel.find({ propertyId: propId, isDeleted: false }).exec();
        const existingByNumber = new Map(existing.map((unit) => [unit.unitNumber, unit]));
        const wantedNumbers = new Set(items.map((item) => this.normalize(item.unitNumber)));

        // A unit that has a tenant can never be removed from the list
        const blocked = existing
            .filter((unit) => unit.tenantId && !wantedNumbers.has(unit.unitNumber))
            .map((unit) => unit.unitNumber);
        if (blocked.length > 0) {
            throw new BadRequestException(`Cannot remove ${blocked.join(', ')}: a tenant is living there`);
        }

        // STEP 3: build the database operations
        const operations: Parameters<Model<UnitDocument>['bulkWrite']>[0] = [];

        for (const item of items) {
            const unitNumber = this.normalize(item.unitNumber);
            const values: Record<string, unknown> = {
                wing: (item.wing ?? '').trim().toUpperCase(),
                floor: item.floor ?? 0,
                type: (item.type ?? '').trim(),
                rentAmount: Number(item.rentAmount) || 0,
                depositAmount: Number(item.depositAmount) || 0,
                status: item.status ?? 'vacant',
            };

            if (item.carpetArea !== undefined) values.carpetArea = Number(item.carpetArea) || 0;
            if (item.builtUpArea !== undefined) values.builtUpArea = Number(item.builtUpArea) || 0;
            if (item.superBuiltUpArea !== undefined) values.superBuiltUpArea = Number(item.superBuiltUpArea) || 0;
            if (item.balconyArea !== undefined) values.balconyArea = Number(item.balconyArea) || 0;
            if (item.bedrooms !== undefined) values.bedrooms = Number(item.bedrooms) || 0;
            if (item.bathrooms !== undefined) values.bathrooms = Number(item.bathrooms) || 0;
            if (item.balconies !== undefined) values.balconies = Number(item.balconies) || 0;
            if (item.facing !== undefined) values.facing = item.facing;
            if (item.floorLabel !== undefined) values.floorLabel = item.floorLabel.trim();
            if (item.viewType !== undefined) values.viewType = item.viewType.trim();
            if (item.furnishingStatus !== undefined) values.furnishingStatus = item.furnishingStatus;
            if (item.furnishings !== undefined) values.furnishings = item.furnishings;
            if (item.amenities !== undefined) values.amenities = item.amenities;
            if (item.parkingSlots !== undefined) values.parkingSlots = Number(item.parkingSlots) || 0;
            if (item.parkingType !== undefined) values.parkingType = item.parkingType;
            if (item.maintenanceCharges !== undefined) values.maintenanceCharges = Number(item.maintenanceCharges) || 0;
            if (item.rentFrequency !== undefined) values.rentFrequency = item.rentFrequency;
            if (item.availableFrom !== undefined) values.availableFrom = item.availableFrom ? new Date(item.availableFrom) : null;
            if (item.isAvailableForRent !== undefined) values.isAvailableForRent = item.isAvailableForRent;
            if (item.floorPlanImage !== undefined) values.floorPlanImage = item.floorPlanImage;
            if (item.roomImages !== undefined) values.roomImages = item.roomImages;
            if (item.description !== undefined) values.description = item.description.trim();

            const current = existingByNumber.get(unitNumber);

            if (current) {
                // A unit with a tenant keeps its status. Only the tenant flow can change it.
                const { status, ...withoutStatus } = values;
                operations.push({
                    updateOne: {
                        filter: { _id: current._id },
                        update: { $set: current.tenantId ? withoutStatus : { ...withoutStatus, status } },
                    },
                });
            } else {
                operations.push({
                    insertOne: {
                        document: { organizationId: orgId, propertyId: propId, unitNumber, ...values, isDeleted: false },
                    },
                });
            }
        }

        for (const unit of existing) {
            if (!wantedNumbers.has(unit.unitNumber)) {
                operations.push({ updateOne: { filter: { _id: unit._id }, update: { $set: { isDeleted: true } } } });
            }
        }

        // STEP 4: run them. The unique index is the last safety net.
        if (operations.length > 0) {
            try {
                await this.unitModel.bulkWrite(operations);
            } catch (error) {
                if ((error as { code?: number }).code === 11000) {
                    throw new ConflictException('This unit number already exists in this property');
                }
                throw error;
            }
        }

        await this.refreshPropertyCounts(propId);
        return this.listForProperty(organizationId, propertyId);
    }

    // Puts a tenant into a Vacant unit. Two people can never get the same unit.
    async assign(
        organizationId: string,
        propertyId: string,
        unitNumber: string,
        tenantId: string,
    ): Promise<UnitDocument> {
        this.checkId(propertyId);
        const number = this.normalize(unitNumber);
        const filter: Record<string, unknown> = {
            propertyId: new Types.ObjectId(propertyId),
            unitNumber: number,
            isDeleted: false,
        };
        if (organizationId && isValidObjectId(organizationId)) {
            filter.organizationId = new Types.ObjectId(organizationId);
        }
        const tenant = new Types.ObjectId(tenantId);

        // One single database step: "if the unit is vacant (or already this tenant's), take it".
        const unit = await this.unitModel
            .findOneAndUpdate(
                { ...filter, $or: [{ status: 'vacant' }, { tenantId: tenant }] },
                { $set: { status: 'occupied', tenantId: tenant } },
                { returnDocument: 'after' },
            )
            .exec();

        if (!unit) {
            const exists = await this.unitModel.exists(filter);
            if (!exists) throw new NotFoundException(`Unit ${number} not found in this property`);
            throw new ConflictException(`Unit ${number} is not vacant`);
        }

        await this.refreshPropertyCounts(new Types.ObjectId(propertyId));
        return unit as UnitDocument;
    }

    // Frees a unit when its tenant leaves. Safe to call twice.
    async release(
        organizationId: string,
        propertyId: string,
        unitNumber: string,
        tenantId: string,
    ): Promise<{ released: boolean }> {
        this.checkId(propertyId);
        const propId = new Types.ObjectId(propertyId);

        const filter: Record<string, unknown> = {
            propertyId: propId,
            unitNumber: this.normalize(unitNumber),
            tenantId: new Types.ObjectId(tenantId),
            isDeleted: false,
        };
        if (organizationId && isValidObjectId(organizationId)) {
            filter.organizationId = new Types.ObjectId(organizationId);
        }

        const result = await this.unitModel
            .updateOne(
                filter,
                { $set: { status: 'vacant' }, $unset: { tenantId: 1 } },
            )
            .exec();

        await this.refreshPropertyCounts(propId);
        return { released: result.modifiedCount > 0 };
    }

    async releaseTenant(
        tenantId: string,
        propertyName?: string,
        unitNumber?: string,
    ): Promise<number> {
        const tenant = new Types.ObjectId(tenantId);
        const linkedUnits = await this.unitModel
            .find({ tenantId: tenant })
            .select('propertyId')
            .exec();

        let releasedCount = 0;
        const propertyIds = new Map<string, Types.ObjectId>();
        if (linkedUnits.length > 0) {
            const result = await this.unitModel
                .updateMany(
                    { tenantId: tenant },
                    { $set: { status: 'vacant' }, $unset: { tenantId: 1 } },
                )
                .exec();
            releasedCount += result.modifiedCount;
            for (const unit of linkedUnits) {
                propertyIds.set(unit.propertyId.toString(), unit.propertyId);
            }
        }

        if (propertyName && unitNumber) {
            const properties = await this.propertyModel
                .find({ name: propertyName })
                .select('_id')
                .exec();

            if (properties.length === 1) {
                const propertyId = properties[0]._id;
                const result = await this.unitModel
                    .updateOne(
                        {
                            propertyId,
                            unitNumber: this.normalize(unitNumber),
                            isDeleted: false,
                            status: 'occupied',
                            $or: [
                                { tenantId: { $exists: false } },
                                { tenantId: null },
                            ],
                        },
                        { $set: { status: 'vacant' } },
                    )
                    .exec();

                if (result.modifiedCount > 0) {
                    releasedCount += result.modifiedCount;
                    propertyIds.set(propertyId.toString(), propertyId);
                }
            }
        }

        await Promise.all(
            [...propertyIds.values()].map((propertyId) =>
                this.refreshPropertyCounts(propertyId),
            ),
        );

        return releasedCount;
    }

    // ---------- per-unit CRUD ----------

    async findOne(
        organizationId: string,
        propertyId: string,
        unitNumber: string,
    ): Promise<UnitDocument> {
        this.checkId(propertyId);
        const filter: Record<string, unknown> = {
            propertyId: new Types.ObjectId(propertyId),
            unitNumber: this.normalize(unitNumber),
            isDeleted: false,
        };
        if (organizationId && isValidObjectId(organizationId)) {
            filter.organizationId = new Types.ObjectId(organizationId);
        }

        const unit = await this.unitModel.findOne(filter).exec();
        if (!unit) {
            throw new NotFoundException(`Unit ${this.normalize(unitNumber)} not found`);
        }
        return unit;
    }

    async createOne(
        organizationId: string,
        propertyId: string,
        dto: UnitItemDto,
    ): Promise<UnitDocument> {
        this.checkId(propertyId);
        const propId = new Types.ObjectId(propertyId);
        const unitNumber = this.normalize(dto.unitNumber);

        const property = await this.propertyModel.findById(propId).lean().exec();
        if (!property) {
            throw new NotFoundException('Property not found');
        }

        const existing = await this.unitModel
            .findOne({ propertyId: propId, unitNumber, isDeleted: false })
            .lean()
            .exec();
        if (existing) {
            throw new ConflictException(`Unit ${unitNumber} already exists in this property`);
        }

        const orgId =
            organizationId && isValidObjectId(organizationId)
                ? new Types.ObjectId(organizationId)
                : new Types.ObjectId();

        const created = await this.unitModel.create({
            ...dto,
            organizationId: orgId,
            propertyId: propId,
            unitNumber,
            wing: (dto.wing ?? '').trim().toUpperCase(),
            floor: dto.floor ?? 0,
            type: (dto.type ?? '').trim(),
            rentAmount: Number(dto.rentAmount) || 0,
            depositAmount: Number(dto.depositAmount) || 0,
            status: dto.status ?? 'vacant',
            availableFrom: dto.availableFrom ? new Date(dto.availableFrom) : null,
            isDeleted: false,
        });

        await this.refreshPropertyCounts(propId);
        return created;
    }

    async updateOne(
        organizationId: string,
        propertyId: string,
        unitNumber: string,
        dto: Partial<UnitItemDto>,
    ): Promise<UnitDocument> {
        const current = await this.findOne(organizationId, propertyId, unitNumber);

        const updateData: Record<string, unknown> = { ...dto };
        if (dto.unitNumber !== undefined) {
            const nextNumber = this.normalize(dto.unitNumber);
            if (nextNumber !== current.unitNumber) {
                const duplicate = await this.unitModel
                    .findOne({
                        propertyId: current.propertyId,
                        unitNumber: nextNumber,
                        isDeleted: false,
                        _id: { $ne: current._id },
                    })
                    .lean()
                    .exec();
                if (duplicate) {
                    throw new ConflictException(`Unit ${nextNumber} already exists in this property`);
                }
            }
            updateData.unitNumber = nextNumber;
        }
        if (dto.wing !== undefined) updateData.wing = dto.wing.trim().toUpperCase();
        if (dto.type !== undefined) updateData.type = dto.type.trim();
        if (dto.availableFrom !== undefined) {
            updateData.availableFrom = dto.availableFrom ? new Date(dto.availableFrom) : null;
        }
        // Keep occupied status locked if a tenant lives in this unit
        if (current.tenantId && dto.status !== undefined) {
            delete updateData.status;
        }

        const updated = await this.unitModel
            .findOneAndUpdate(
                { _id: current._id, isDeleted: false },
                { $set: updateData },
                { returnDocument: 'after', runValidators: true },
            )
            .exec();

        if (!updated) {
            throw new NotFoundException(`Unit ${this.normalize(unitNumber)} not found`);
        }

        await this.refreshPropertyCounts(current.propertyId);
        return updated;
    }

    async removeOne(
        organizationId: string,
        propertyId: string,
        unitNumber: string,
    ): Promise<{ success: boolean; message: string }> {
        const current = await this.findOne(organizationId, propertyId, unitNumber);
        if (current.tenantId || current.status === 'occupied') {
            throw new ConflictException(
                `Cannot delete ${current.unitNumber}: a tenant is living there`,
            );
        }

        await this.unitModel
            .updateOne({ _id: current._id }, { $set: { isDeleted: true } })
            .exec();

        await this.refreshPropertyCounts(current.propertyId);
        return { success: true, message: `Unit ${current.unitNumber} deleted successfully` };
    }

    // ---------- small helpers ----------

    // Keeps the property's "units", "occupied" and "status" in step with its units.
    private async refreshPropertyCounts(propertyId: Types.ObjectId): Promise<void> {
        const [units, occupied] = await Promise.all([
            this.unitModel.countDocuments({ propertyId, isDeleted: false }),
            this.unitModel.countDocuments({ propertyId, isDeleted: false, status: 'occupied' }),
        ]);
        const vacant = units - occupied;

        await this.propertyModel
            .updateOne(
                { _id: propertyId },
                { $set: { units, occupied, status: vacant <= 0 ? 'Fully Leased' : `${vacant} Vacant` } },
            )
            .exec();
    }

    private normalize(unitNumber: string): string {
        return unitNumber.trim().toUpperCase();
    }

    private findDuplicates(items: UnitItemDto[]): string[] {
        const seen = new Set<string>();
        const duplicates = new Set<string>();

        for (const item of items) {
            const unitNumber = this.normalize(item.unitNumber);
            if (seen.has(unitNumber)) duplicates.add(unitNumber);
            seen.add(unitNumber);
        }
        return [...duplicates];
    }

    private checkId(propertyId: string): void {
        if (!isValidObjectId(propertyId)) throw new NotFoundException('Property not found');
    }
}