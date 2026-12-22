
import { Injectable, NotFoundException, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';

import {
  encryptText,
  decryptText,
  maskAadhaar,
} from '../common/crypto.util.js';

import { Tenant, TenantDocument } from './schemas/tenant.schema.js';
import { CreateTenantDto } from './dto/create-tenant.dto.js';
import { UpdateTenantDto } from './dto/update-tenant.dto.js';

import {
  Property,
  PropertyDocument,
} from '../properties/schemas/property.schema.js';

import { User, UserDocument } from '../users/schemas/user.schema.js';
import { Lease, LeaseDocument } from '../leases/schemas/lease.schema.js';
import {
  Invoice,
  InvoiceDocument,
} from '../invoices/schemas/invoice.schema.js';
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
  ) { }

  // Check whether tenant should occupy a property unit
  private isOccupying(tenant: {
    status?: string;
    approvalStatus?: string;
  }): boolean {
    return (
      tenant.status === 'active' &&
      tenant.approvalStatus !== 'pending' &&
      tenant.approvalStatus !== 'rejected'
    );
  }

  // Convert tenant document into a safe API response.
  // Aadhaar is decrypted only inside backend and masked before response.
  private toSafeTenant(tenant: TenantDocument | Record<string, unknown>) {
    const data =
      typeof (tenant as TenantDocument).toObject === 'function'
        ? (tenant as TenantDocument).toObject()
        : { ...tenant };

    let safeAadhaar = '';

    try {
      const storedAadhaar = data.aadhaarNumber;

      if (typeof storedAadhaar === 'string' && storedAadhaar) {
        const plainAadhaar = decryptText(storedAadhaar);
        safeAadhaar = maskAadhaar(plainAadhaar);
      }
    } catch {
      // Never return raw or encrypted Aadhaar if decryption fails.
      safeAadhaar = 'Unavailable';
      this.logger.warn(
        `Aadhaar could not be decrypted for tenant ${String(data._id ?? '')}`,
      );
    }

    return {
      ...data,
      aadhaarNumber: safeAadhaar,
    };
  }

  // 1. GET ALL TENANTS
  async findAll(
    ownerId?: string,
    userId?: string,
    email?: string,
  ): Promise<Tenant[]> {
    let filter: Record<string, unknown>;

    if (userId) {
      filter = {
        $or: [
          { userId },
          ...(email ? [{ email: email.toLowerCase().trim() }] : []),
        ],
      };
    } else if (ownerId) {
      filter = { ownerId };
    } else {
      // Important: controller must restrict access to this unfiltered query.
      filter = {};
    }

    const tenants = await this.tenantModel
      .find(filter)
      .sort({ createdAt: -1 })
      .exec();

    return tenants.map((tenant) => this.toSafeTenant(tenant)) as Tenant[];
  }

  // 2. GET SINGLE TENANT
  async findOne(id: string, ownerId?: string): Promise<Tenant> {
    const tenant = await this.tenantModel.findOne({ _id: id, ...(ownerId ? { ownerId } : {}) }).exec();

    if (!tenant) {
      throw new NotFoundException(`Tenant with ID ${id} not found`);
    }

    return this.toSafeTenant(tenant) as Tenant;
  }

  // 3. CREATE TENANT
  async create(createTenantDto: CreateTenantDto): Promise<Tenant> {
    // Encrypt Aadhaar before saving to MongoDB.
    const tenantData = {
      ...createTenantDto,
      aadhaarNumber: createTenantDto.aadhaarNumber
        ? encryptText(createTenantDto.aadhaarNumber)
        : '',
    };

    const createdTenant = new this.tenantModel(tenantData);
    const savedTenant = await createdTenant.save();

    // Update occupancy only when tenant is active and approved.
    if (savedTenant.propertyName && this.isOccupying(savedTenant)) {
      await this.incrementPropertyOccupied(savedTenant.propertyName, 1);
    }

    // Return masked Aadhaar, never encrypted Aadhaar.
    return this.toSafeTenant(savedTenant) as Tenant;
  }

  // 4. UPDATE TENANT
  async update(
    id: string,
    updateTenantDto: UpdateTenantDto,
    ownerId?: string,
  ): Promise<Tenant> {
    const oldTenant = await this.tenantModel.findOne({ _id: id, ...(ownerId ? { ownerId } : {}) }).exec();

    if (!oldTenant) {
      throw new NotFoundException(`Tenant with ID ${id} not found`);
    }

    // Encrypt Aadhaar if it is included in the update request.
    const updateData: Record<string, unknown> = {
      ...updateTenantDto,
    };

    if (updateTenantDto.aadhaarNumber !== undefined) {
      if (updateTenantDto.aadhaarNumber.startsWith('XXXX-')) {
        delete updateData.aadhaarNumber;
      } else {
        updateData.aadhaarNumber = updateTenantDto.aadhaarNumber
          ? encryptText(updateTenantDto.aadhaarNumber)
          : '';
      }
    }

    const updatedTenant = await this.tenantModel
      .findByIdAndUpdate(
        id,
        { $set: updateData },
        {
          returnDocument: 'after',
          runValidators: true,
        },
      )
      .exec();

    if (!updatedTenant) {
      throw new NotFoundException(`Tenant with ID ${id} not found`);
    }

    // Update tenant name in related leases.
    if (
      typeof updateTenantDto.name === 'string' &&
      oldTenant.name !== updatedTenant.name
    ) {
      await this.leaseModel
        .updateMany(
          {
            $or: [
              { tenantId: updatedTenant._id },
              { tenantName: this.exactMatch(oldTenant.name) },
            ],
          },
          { $set: { tenantName: updatedTenant.name } },
        )
        .exec();
    }

    const oldProperty = oldTenant.propertyName;
    const newProperty = updatedTenant.propertyName;

    const wasOccupying = this.isOccupying(oldTenant);
    const isOccupyingNow = this.isOccupying(updatedTenant);

    // Property changed.
    if (oldProperty !== newProperty) {
      if (wasOccupying && oldProperty) {
        await this.incrementPropertyOccupied(oldProperty, -1);
      }

      if (isOccupyingNow && newProperty) {
        await this.incrementPropertyOccupied(newProperty, 1);
      }
    } else {
      // Same property, only status changed.
      if (wasOccupying && !isOccupyingNow && oldProperty) {
        await this.incrementPropertyOccupied(oldProperty, -1);
      } else if (!wasOccupying && isOccupyingNow && newProperty) {
        await this.incrementPropertyOccupied(newProperty, 1);
      }
    }

    return this.toSafeTenant(updatedTenant) as Tenant;
  }

  // 5. DELETE TENANT
  async remove(
    id: string,
    ownerId?: string,
  ): Promise<{ success: boolean; message: string }> {
    const tenant = await this.tenantModel.findOne({ _id: id, ...(ownerId ? { ownerId } : {}) }).exec();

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

    // Delete tenant and associated tenant user account.
    await this.tenantModel.findOneAndDelete({ _id: id, ...(ownerId ? { ownerId } : {}) }).exec();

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

    // Legacy tenants without a linked unit.
    if (releasedUnits === 0 && tenant.propertyName) {
      await this.refreshPropertyOccupancyByName(tenant.propertyName);
    }

    return {
      success: true,
      message: 'Tenant deleted successfully',
    };
  }

  // Escape text for case-insensitive exact matching.
  private exactMatch(value: string) {
    const escaped = value.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    return {
      $regex: `^${escaped}$`,
      $options: 'i',
    };
  }

  // Recalculate property occupancy.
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
      const newStatus =
        vacant <= 0 ? 'Fully Leased' : `${vacant} Vacant`;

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
      const message =
        error instanceof Error ? error.message : String(error);

      this.logger.error(
        `Could not update property occupancy: ${message}`,
      );
    }
  }

  // 7. GET TENANT REQUESTS
  async findRequests(ownerId?: string) {
    const tenants = await this.tenantModel
      .find({
        ...(ownerId ? { ownerId } : {}),
        approvalStatus: {
          $in: ['pending', 'rejected'],
        },
      })
      .sort({ createdAt: -1 })
      .exec();

    return tenants.map((tenant) => this.toSafeTenant(tenant));
  }

  // 8. APPROVE TENANT
  async approve(id: string, ownerId?: string): Promise<Tenant> {
    const tenant = await this.tenantModel.findOne({ _id: id, ...(ownerId ? { ownerId } : {}) }).exec();

    if (!tenant) {
      throw new NotFoundException(`Tenant with ID ${id} not found`);
    }

    // Prevent duplicate approval.
    const wasOccupying = this.isOccupying(tenant);

    tenant.approvalStatus = 'approved';
    tenant.status = 'active';
    tenant.rejectionReason = '';

    await tenant.save();

    // Activate tenant login account.
    if (tenant.userId) {
      await this.userModel
        .findByIdAndUpdate(
          tenant.userId,
          { $set: { isActive: true } },
        )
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

    // Increase occupancy only if tenant was not already occupying.
    if (!wasOccupying && tenant.propertyName) {
      await this.incrementPropertyOccupied(tenant.propertyName, 1);
    }

    return this.toSafeTenant(tenant) as Tenant;
  }

  // 9. REJECT TENANT
  async reject(id: string, reason?: string, ownerId?: string): Promise<Tenant> {
    const tenant = await this.tenantModel.findOne({ _id: id, ...(ownerId ? { ownerId } : {}) }).exec();

    if (!tenant) {
      throw new NotFoundException(`Tenant with ID ${id} not found`);
    }

    const wasOccupying = this.isOccupying(tenant);

    tenant.approvalStatus = 'rejected';
    tenant.status = 'inactive';
    tenant.rejectionReason = reason?.trim() || 'Rejected by admin';

    await tenant.save();

    // Disable tenant login account.
    if (tenant.userId) {
      await this.userModel
        .findByIdAndUpdate(
          tenant.userId,
          { $set: { isActive: false } },
        )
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

    // Decrease occupancy if tenant was occupying.
    if (wasOccupying && tenant.propertyName) {
      await this.incrementPropertyOccupied(tenant.propertyName, -1);
    }

    return this.toSafeTenant(tenant) as Tenant;
  }
}
