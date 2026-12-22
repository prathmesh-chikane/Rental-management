// ही NestJS Service फाइल आहे: मुख्य Business Logic आणि MongoDB (Mongoose) सोबत डेटा व्यवहार येथे होतात.

import {
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Lease, LeaseDocument } from './schemas/lease.schema.js';
import { CreateLeaseDto } from './dto/create-lease.dto.js';
import { UpdateLeaseDto } from './dto/update-lease.dto.js';
import { Tenant, TenantDocument } from '../tenants/schemas/tenant.schema.js';
import { Unit, UnitDocument } from '../Units/Unit.schema.js';
import { Property, PropertyDocument } from '../properties/schemas/property.schema.js';

@Injectable()
export class LeasesService {
  constructor(
    @InjectModel(Lease.name)
    private readonly leaseModel: Model<LeaseDocument>,
    @InjectModel(Tenant.name)
    private readonly tenantModel: Model<TenantDocument>,
    @InjectModel(Unit.name)
    private readonly unitModel: Model<UnitDocument>,
    @InjectModel(Property.name)
    private readonly propertyModel: Model<PropertyDocument>,
  ) { }

  private async syncUnitRent(
    tenantId: unknown,
    propertyName: unknown,
    unitNumber: unknown,
    monthlyRent: unknown,
  ): Promise<void> {
    const rent = Number(monthlyRent);
    const property = typeof propertyName === 'string' ? propertyName.trim() : '';
    const unit = typeof unitNumber === 'string' ? unitNumber.trim().toUpperCase() : '';
    if (!Number.isFinite(rent) || rent < 0 || !unit || !property) return;

    const tenant = Types.ObjectId.isValid(String(tenantId ?? ''))
      ? await this.tenantModel.findById(String(tenantId)).select('ownerId').lean().exec()
      : null;
    const propertyFilter: Record<string, unknown> = { name: property };
    if (tenant?.ownerId) propertyFilter.ownerId = tenant.ownerId;
    const matches = await this.propertyModel.find(propertyFilter).select('_id').limit(2).lean().exec();
    if (matches.length !== 1) return;

    await this.unitModel.findOneAndUpdate(
      { propertyId: matches[0]._id, unitNumber: unit, isDeleted: false },
      { $set: { rentAmount: rent } },
    ).exec();
  }

  private async syncTenantFinancials(
    tenantId: unknown,
    tenantName: unknown,
    propertyName: unknown,
    unit: unknown,
    monthlyRent: unknown,
    deposit: unknown,
  ): Promise<void> {
    const update: Record<string, number> = {};
    const rent = Number(monthlyRent);
    const securityDeposit = Number(deposit);

    if (Number.isFinite(rent) && rent > 0) {
      update.monthlyRent = rent;
    }
    if (Number.isFinite(securityDeposit) && securityDeposit >= 0) {
      update.securityDeposit = securityDeposit;
    }
    if (Object.keys(update).length === 0) return;

    const id = typeof tenantId === 'string' ? tenantId : '';
    const name = typeof tenantName === 'string' ? tenantName.trim() : '';
    const property = typeof propertyName === 'string' ? propertyName.trim() : '';
    const tenantUnit = typeof unit === 'string' ? unit.trim() : '';

    let filter: Record<string, unknown> | null = null;
    if (Types.ObjectId.isValid(id)) {
      filter = { _id: id };
    } else if (name) {
      filter = {
        $or: [
          { name: { $regex: `^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' } },
          ...(property && tenantUnit
            ? [{ propertyName: property, unit: tenantUnit }]
            : []),
        ],
      };
    }

    if (filter) {
      await this.tenantModel.findOneAndUpdate(filter, { $set: update }).exec();
    }
  }

  // 1. Get all leases and calculate status
  async findAll(userId?: string, email?: string, ownerId?: string): Promise<Lease[]> {
    let filter: Record<string, unknown> = {};

    if (userId || email) {
      const tenant = await this.tenantModel.findOne({
        $or: [
          ...(userId ? [{ userId }] : []),
          ...(email ? [{ email: email.toLowerCase().trim() }] : []),
        ],
      }).exec();

      if (tenant) {
        const escapedTenantName = tenant.name
          .trim()
          .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        filter = {
          $or: [
            { tenantId: tenant._id },
            { tenantName: { $regex: `^${escapedTenantName}$`, $options: 'i' } },
            {
              propertyName: tenant.propertyName,
              unit: tenant.unit,
            },
          ],
        };
      } else {
        return [];
      }
    } else if (ownerId) {
      const tenants = await this.tenantModel.find({ ownerId }).select('_id name propertyName unit').lean().exec();
      filter = { $or: [
        { tenantId: { $in: tenants.map((t) => t._id) } },
        ...tenants.map((t) => ({ tenantName: t.name, propertyName: t.propertyName, unit: t.unit })),
      ] };
    }

    const leases = await this.leaseModel
      .find(filter)
      .sort({ createdAt: -1 })
      .exec();

    await Promise.all(
      leases.map((lease) =>
        this.syncTenantFinancials(
          lease.tenantId,
          lease.tenantName,
          lease.propertyName,
          lease.unit,
          lease.monthlyRent,
          lease.deposit,
        ),
      ),
    );

    const now = new Date();
    const thirtyDaysLater = new Date();
    thirtyDaysLater.setDate(now.getDate() + 30);

    return leases.map((lease) => {
      const leaseObj = lease.toObject();

      const end = new Date(leaseObj.endDate);

      if (!isNaN(end.getTime())) {
        if (end < now) {
          leaseObj.status = 'Expired';
        } else if (end <= thirtyDaysLater) {
          leaseObj.status = 'Expiring Soon';
        } else {
          leaseObj.status = 'Active';
        }
      }

      return leaseObj;
    });
  }

  // 2. Get single lease
  async findOne(id: string, ownerId?: string): Promise<Lease> {
    const tenants = ownerId ? await this.tenantModel.find({ ownerId }).select('_id name propertyName unit').lean().exec() : [];
    const idFilter = Types.ObjectId.isValid(id) ? { _id: id } : { leaseNumber: id };
    const lease = await this.leaseModel.findOne({ ...idFilter, ...(ownerId ? { $or: [
      { tenantId: { $in: tenants.map((t) => t._id) } },
      ...tenants.map((t) => ({ tenantName: t.name, propertyName: t.propertyName, unit: t.unit })),
    ] } : {}) }).exec();

    if (!lease) {
      throw new NotFoundException(`Lease with ID ${id} not found`);
    }

    return lease;
  }

  // 3. Create lease
  async create(createLeaseDto: CreateLeaseDto, ownerId?: string): Promise<Lease> {
    if (ownerId) {
      const tenant = createLeaseDto.tenantId
        ? await this.tenantModel.findOne({ _id: createLeaseDto.tenantId, ownerId }).exec()
        : await this.tenantModel.findOne({ ownerId, name: createLeaseDto.tenantName, propertyName: createLeaseDto.propertyName, unit: createLeaseDto.unit }).exec();
      if (!tenant) throw new NotFoundException('Tenant not found');
      createLeaseDto = { ...createLeaseDto, tenantId: String(tenant._id), tenantName: tenant.name, propertyName: tenant.propertyName, unit: tenant.unit };
    }
    let leaseNumber = createLeaseDto.leaseNumber;

    if (!leaseNumber) {
      const year = new Date().getFullYear();
      const randomPart = Math.floor(100 + Math.random() * 900);
      leaseNumber = `LSE-${year}-${randomPart}`;
    }

    const created = new this.leaseModel(
      Object.assign({}, createLeaseDto, { leaseNumber }),
    );

    const saved = await created.save();
    await this.syncTenantFinancials(
      createLeaseDto.tenantId,
      createLeaseDto.tenantName,
      createLeaseDto.propertyName,
      createLeaseDto.unit,
      createLeaseDto.monthlyRent,
      createLeaseDto.deposit,
    );
    await this.syncUnitRent(createLeaseDto.tenantId, createLeaseDto.propertyName, createLeaseDto.unit, createLeaseDto.monthlyRent);
    return saved;
  }

  // 4. Update lease
  async update(
    id: string,
    updateLeaseDto: UpdateLeaseDto,
    ownerId?: string,
  ): Promise<Lease> {
    const filter = Types.ObjectId.isValid(id)
      ? { _id: id }
      : { leaseNumber: id };

    const tenantFilter = ownerId ? await this.ownedTenantLeaseFilter(ownerId) : {};
    const existing = await this.leaseModel.findOne({ ...filter, ...tenantFilter }).exec();
    if (!existing) {
      throw new NotFoundException(`Lease with ID ${id} not found`);
    }
    if (ownerId && (updateLeaseDto.tenantId || updateLeaseDto.tenantName || updateLeaseDto.propertyName || updateLeaseDto.unit)) {
      const tenant = updateLeaseDto.tenantId
        ? await this.tenantModel.findOne({ _id: updateLeaseDto.tenantId, ownerId }).exec()
        : await this.tenantModel.findOne({ ownerId, name: updateLeaseDto.tenantName ?? existing.tenantName, propertyName: updateLeaseDto.propertyName ?? existing.propertyName, unit: updateLeaseDto.unit ?? existing.unit }).exec();
      if (!tenant) throw new NotFoundException('Tenant not found');
      updateLeaseDto = { ...updateLeaseDto, tenantId: String(tenant._id), tenantName: tenant.name, propertyName: tenant.propertyName, unit: tenant.unit };
    }

    const updated = await this.leaseModel
      .findOneAndUpdate({ ...filter, ...tenantFilter }, updateLeaseDto, {
        returnDocument: 'after',
      })
      .exec();

    if (!updated) {
      throw new NotFoundException(`Lease with ID ${id} not found`);
    }

    await this.syncTenantFinancials(
      updateLeaseDto.tenantId ?? existing.tenantId,
      updateLeaseDto.tenantName ?? existing.tenantName,
      updateLeaseDto.propertyName ?? existing.propertyName,
      updateLeaseDto.unit ?? existing.unit,
      updateLeaseDto.monthlyRent ?? existing.monthlyRent,
      updateLeaseDto.deposit ?? existing.deposit,
    );
    await this.syncUnitRent(
      updateLeaseDto.tenantId ?? existing.tenantId,
      updateLeaseDto.propertyName ?? existing.propertyName,
      updateLeaseDto.unit ?? existing.unit,
      updateLeaseDto.monthlyRent ?? existing.monthlyRent,
    );

    return updated;
  }

  // 5. Delete lease
  async remove(
    id: string,
    ownerId?: string,
  ): Promise<{ success: boolean; message: string }> {
    const filter = Types.ObjectId.isValid(id)
      ? { _id: id }
      : { leaseNumber: id };

    const tenantFilter = ownerId ? await this.ownedTenantLeaseFilter(ownerId) : {};
    const deleted = await this.leaseModel
      .findOneAndDelete({ ...filter, ...tenantFilter })
      .exec();

    if (!deleted) {
      throw new NotFoundException(`Lease with ID ${id} not found`);
    }

    return {
      success: true,
      message: 'Lease deleted successfully',
    };
  }

  private async ownedTenantLeaseFilter(ownerId: string) {
    const tenants = await this.tenantModel.find({ ownerId }).select('_id name propertyName unit').lean().exec();
    return { $or: [
      { tenantId: { $in: tenants.map((t) => t._id) } },
      ...tenants.map((t) => ({ tenantName: t.name, propertyName: t.propertyName, unit: t.unit })),
    ] };
  }
}
