import { Injectable, NotFoundException, Logger } from '@nestjs/common';

import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';

import { Tenant, TenantDocument } from './schemas/tenant.schema.js';
import { CreateTenantDto } from './dto/create-tenant.dto.js';
import { UpdateTenantDto } from './dto/update-tenant.dto.js';

import {
  Property,
  PropertyDocument,
} from '../properties/schemas/property.schema.js';

import { User, UserDocument } from '../users/schemas/user.schema.js';
import { Lease, LeaseDocument } from '../leases/schemas/lease.schema.js';
import { Invoice, InvoiceDocument } from '../invoices/schemas/invoice.schema.js';
import {
  RentPayment,
  RentPaymentDocument,
} from '../rent-payments/schemas/rent-payment.schema.js';
import {
  DocumentRecord,
  DocumentRecordDocument,
} from '../documents/schemas/document.schema.js';
import { UnitsService } from '../Units/units.service.js';

@Injectable()
export class TenantsService {
  private readonly logger = new Logger(TenantsService.name);

  constructor(
    @InjectModel(Tenant.name)
    private readonly tenantModel: Model<TenantDocument>,

    @InjectModel(Property.name)
    private readonly propertyModel: Model<PropertyDocument>,

    @InjectModel(User.name)
    private readonly userModel: Model<UserDocument>,

    @InjectModel(Lease.name)
    private readonly leaseModel: Model<LeaseDocument>,

    @InjectModel(Invoice.name)
    private readonly invoiceModel: Model<InvoiceDocument>,

    @InjectModel(RentPayment.name)
    private readonly rentPaymentModel: Model<RentPaymentDocument>,

    @InjectModel(DocumentRecord.name)
    private readonly documentModel: Model<DocumentRecordDocument>,

    private readonly unitsService: UnitsService,
  ) {}

  // Check whether tenant should occupy a property unit
  private isOccupying(tenant: { status?: string; approvalStatus?: string }): boolean {
    return (
      tenant.status === 'active' &&
      tenant.approvalStatus !== 'pending' &&
      tenant.approvalStatus !== 'rejected'
    );
  }

  // 1. GET ALL TENANTS
  async findAll(ownerId?: string, userId?: string): Promise<Tenant[]> {
    const filter = userId ? { userId } : ownerId ? { ownerId } : {};

    return this.tenantModel.find(filter).sort({ createdAt: -1 }).exec();
  }

  // 2. GET SINGLE TENANT
  async findOne(id: string): Promise<Tenant> {
    const tenant = await this.tenantModel.findById(id).exec();

    if (!tenant) {
      throw new NotFoundException(`Tenant with ID ${id} not found`);
    }

    return tenant;
  }

  // 3. CREATE TENANT
  async create(createTenantDto: CreateTenantDto): Promise<Tenant> {
    const createdTenant = new this.tenantModel(createTenantDto);

    const savedTenant = await createdTenant.save();

    // Update occupancy only when tenant is active and approved
    if (savedTenant.propertyName && this.isOccupying(savedTenant)) {
      await this.incrementPropertyOccupied(savedTenant.propertyName, 1);
    }

    return savedTenant;
  }

  // 4. UPDATE TENANT
  async update(id: string, updateTenantDto: UpdateTenantDto): Promise<Tenant> {
    const oldTenant = await this.tenantModel.findById(id).exec();

    if (!oldTenant) {
      throw new NotFoundException(`Tenant with ID ${id} not found`);
    }

    const updatedTenant = await this.tenantModel
      .findByIdAndUpdate(
        id,
        { $set: updateTenantDto },
        {
          returnDocument: 'after',
          runValidators: true,
        },
      )
      .exec();

    if (!updatedTenant) {
      throw new NotFoundException(`Tenant with ID ${id} not found`);
    }

    const oldProperty = oldTenant.propertyName;
    const newProperty = updatedTenant.propertyName;

    const wasOccupying = this.isOccupying(oldTenant);
    const isOccupyingNow = this.isOccupying(updatedTenant);

    // Property changed
    if (oldProperty !== newProperty) {
      if (wasOccupying && oldProperty) {
        await this.incrementPropertyOccupied(oldProperty, -1);
      }

      if (isOccupyingNow && newProperty) {
        await this.incrementPropertyOccupied(newProperty, 1);
      }
    } else {
      // Same property, only status changed
      if (wasOccupying && !isOccupyingNow && oldProperty) {
        await this.incrementPropertyOccupied(oldProperty, -1);
      } else if (!wasOccupying && isOccupyingNow && newProperty) {
        await this.incrementPropertyOccupied(newProperty, 1);
      }
    }

    return updatedTenant;
  }

  // 5. DELETE TENANT
  async remove(id: string): Promise<{ success: boolean; message: string }> {
    const tenant = await this.tenantModel.findById(id).exec();

    if (!tenant) {
      throw new NotFoundException(`Tenant with ID ${id} not found`);
    }

    const tenantName = this.exactMatch(tenant.name);
    const propertyName = this.exactMatch(tenant.propertyName);
    const unit = this.exactMatch(tenant.unit);
    const tenantRecordFilter = {
      tenantName,
      propertyName,
      unit,
    };
    const leaseFilter = {
      $or: [{ tenantId: tenant._id }, tenantRecordFilter],
    };
    const relatedLeases = await this.leaseModel
      .find(leaseFilter)
      .select('_id')
      .exec();
    const relatedLeaseIds = relatedLeases.map((lease) => lease._id);

    const [, , , , releasedUnits] = await Promise.all([
      this.leaseModel.deleteMany(leaseFilter).exec(),
      this.documentModel
        .deleteMany({ tenantName, propertyName })
        .exec(),
      this.invoiceModel
        .deleteMany({
          $or: [
            ...(relatedLeaseIds.length > 0
              ? [{ leaseId: { $in: relatedLeaseIds } }]
              : []),
            tenantRecordFilter,
            ...(tenant.email
              ? [{ tenantEmail: this.exactMatch(tenant.email) }]
              : []),
          ],
        })
        .exec(),
      this.rentPaymentModel.deleteMany(tenantRecordFilter).exec(),
      this.unitsService.releaseTenant(
        String(tenant._id),
        tenant.propertyName,
        tenant.unit,
      ),
    ]);

    // Delete tenant and associated tenant user account after related records are cleared.
    await this.tenantModel.findByIdAndDelete(id).exec();

    if (tenant.userId) {
      await this.userModel.findByIdAndDelete(tenant.userId).exec();
    } else if (tenant.email) {
      await this.userModel
        .deleteOne({
          email: tenant.email.toLowerCase().trim(),
          role: 'tenant',
        })
        .exec();
    }

    // Legacy tenants without a linked unit use property names as their only relation.
    if (releasedUnits === 0 && tenant.propertyName) {
      await this.refreshPropertyOccupancyByName(tenant.propertyName);
    }

    return {
      success: true,
      message: 'Tenant deleted successfully',
    };
  }

  private exactMatch(value: string) {
    const escaped = value.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return { $regex: `^${escaped}$`, $options: 'i' };
  }

  private async refreshPropertyOccupancyByName(
    propertyName: string,
  ): Promise<void> {
    const [properties, occupiedTenants] = await Promise.all([
      this.propertyModel.find({ name: propertyName }).exec(),
      this.tenantModel
        .countDocuments({
          propertyName,
          status: 'active',
          approvalStatus: { $nin: ['pending', 'rejected'] },
        })
        .exec(),
    ]);

    await Promise.all(
      properties.map((property) => {
        const totalUnits = Number(property.units) || 0;
        const occupied = Math.min(totalUnits, occupiedTenants);
        const vacant = totalUnits - occupied;
        return this.propertyModel
          .findByIdAndUpdate(
            property._id,
            {
              $set: {
                occupied,
                status: vacant <= 0 ? 'Fully Leased' : `${vacant} Vacant`,
              },
            },
            { runValidators: true },
          )
          .exec();
      }),
    );
  }

  // 6. PROPERTY OCCUPANCY HELPER
  private async incrementPropertyOccupied(
    propertyName: string,
    delta: number,
  ): Promise<void> {
    if (!propertyName || delta === 0) {
      return;
    }

    try {
      const property = await this.propertyModel
        .findOne({ name: propertyName })
        .exec();

      if (!property) {
        this.logger.warn(`Property "${propertyName}" not found`);
        return;
      }

      const totalUnits = Number(property.units) || 0;
      const currentOccupied = Number(property.occupied) || 0;

      const newOccupied = Math.max(
        0,
        Math.min(totalUnits, currentOccupied + delta),
      );

      const vacant = totalUnits - newOccupied;

      const newStatus = vacant <= 0 ? 'Fully Leased' : `${vacant} Vacant`;

      await this.propertyModel
        .findByIdAndUpdate(
          property._id,
          {
            $set: {
              occupied: newOccupied,
              status: newStatus,
            },
          },
          { runValidators: true },
        )
        .exec();

      this.logger.log(
        `Property "${propertyName}": Occupied ${currentOccupied} -> ${newOccupied}`,
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);

      this.logger.error(`Could not update property occupancy: ${message}`);
    }
  }

  // 7. GET TENANT REQUESTS
  async findRequests() {
    return this.tenantModel
      .find({
        approvalStatus: {
          $in: ['pending', 'rejected'],
        },
      })
      .sort({ createdAt: -1 })
      .lean()
      .exec();
  }

  // 8. APPROVE TENANT
  async approve(id: string): Promise<Tenant> {
    const tenant = await this.tenantModel.findById(id).exec();

    if (!tenant) {
      throw new NotFoundException(`Tenant with ID ${id} not found`);
    }

    // Prevent duplicate approval
    const wasOccupying = this.isOccupying(tenant);

    tenant.approvalStatus = 'approved';
    tenant.status = 'active';
    tenant.rejectionReason = '';

    await tenant.save();

    // Activate tenant login account
    if (tenant.userId) {
      await this.userModel
        .findByIdAndUpdate(tenant.userId, { $set: { isActive: true } })
        .exec();
    } else if (tenant.email) {
      await this.userModel
        .findOneAndUpdate(
          {
            email: tenant.email.toLowerCase().trim(),
            role: 'tenant',
          },
          { $set: { isActive: true } },
        )
        .exec();
    }

    // Increase occupancy only if tenant was not already occupying
    if (!wasOccupying && tenant.propertyName) {
      await this.incrementPropertyOccupied(tenant.propertyName, 1);
    }

    return tenant;
  }

  // 9. REJECT TENANT
  async reject(id: string, reason?: string): Promise<Tenant> {
    const tenant = await this.tenantModel.findById(id).exec();

    if (!tenant) {
      throw new NotFoundException(`Tenant with ID ${id} not found`);
    }

    const wasOccupying = this.isOccupying(tenant);

    tenant.approvalStatus = 'rejected';
    tenant.status = 'inactive';

    tenant.rejectionReason = reason?.trim() || 'Rejected by admin';

    await tenant.save();

    // Disable tenant login account
    if (tenant.userId) {
      await this.userModel
        .findByIdAndUpdate(tenant.userId, { $set: { isActive: false } })
        .exec();
    } else if (tenant.email) {
      await this.userModel
        .findOneAndUpdate(
          {
            email: tenant.email.toLowerCase().trim(),
            role: 'tenant',
          },
          { $set: { isActive: false } },
        )
        .exec();
    }

    // Decrease occupancy if tenant was occupying
    if (wasOccupying && tenant.propertyName) {
      await this.incrementPropertyOccupied(tenant.propertyName, -1);
    }

    return tenant;
  }
}
