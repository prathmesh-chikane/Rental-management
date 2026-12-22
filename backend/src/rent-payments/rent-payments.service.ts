// ही NestJS Service फाइल आहे: मुख्य Business Logic आणि MongoDB (Mongoose) सोबत डेटा व्यवहार येथे होतात.
import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  RentPayment,
  RentPaymentDocument,
} from './schemas/rent-payment.schema.js';
import {
  CreatePaymentDto,
  UpdatePaymentDto,
} from './dto/create-payment.schema.js';
import { Tenant, TenantDocument } from '../tenants/schemas/tenant.schema.js';

// =============================================================================
// RentPaymentsService (भाडे वसुली व पेमेंट्स लॉजिक)
// =============================================================================

@Injectable()
export class RentPaymentsService {
  constructor(
    @InjectModel(RentPayment.name)
    private readonly paymentModel: Model<RentPaymentDocument>,
    @InjectModel(Tenant.name)
    private readonly tenantModel: Model<TenantDocument>,
  ) {}

  // स्थानिक तारीख "YYYY-MM-DD" स्वरूपात
  private getTodayString(): string {
    const d = new Date();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${d.getFullYear()}-${m}-${day}`;
  }

  // पुढील युनिक पावती क्रमांक तयार करणे (उदा. REC-2026-001)
  private async generateReceiptNo(): Promise<string> {
    const year = new Date().getFullYear();
    const prefix = `REC-${year}-`;

    const latest = await this.paymentModel
      .findOne({ receiptNo: { $regex: `^${prefix}` } })
      .sort({ receiptNo: -1 })
      .exec();

    const lastNum = latest
      ? Number(latest.receiptNo.split('-').pop()) || 0
      : 0;

    return `${prefix}${String(lastNum + 1).padStart(3, '0')}`;
  }

  // १. सर्व पेमेंट्स आणणे (नवीन सर्वात आधी)
  async findAll(
    userId?: string,
    email?: string,
    ownerId?: string,
  ): Promise<RentPaymentDocument[]> {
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

    return this.paymentModel.find(filter).sort({ createdAt: -1 }).exec();
  }

  // २. एका पेमेंटची माहिती ID किंवा Receipt Number वरून शोधणे
  private async scopedFilter(id: string, ownerId?: string) {
    const idFilter = Types.ObjectId.isValid(id) ? { _id: id } : { receiptNo: id };
    if (!ownerId) return idFilter;
    const tenants = await this.tenantModel.find({ ownerId }).select('_id name propertyName unit').lean().exec();
    const ownerFilter = { $or: [
      { tenantId: { $in: tenants.map((t) => t._id) } },
      ...tenants.map((t) => ({ tenantName: t.name, propertyName: t.propertyName, unit: t.unit })),
    ] };
    return { $and: [idFilter, ownerFilter] };
  }

  async findOne(id: string, ownerId?: string): Promise<RentPaymentDocument> {
    const filter = await this.scopedFilter(id, ownerId);

    const payment = await this.paymentModel.findOne(filter).exec();
    if (!payment) {
      throw new NotFoundException(`Rent payment with ID ${id} not found`);
    }
    return payment;
  }

  // ३. नवीन पेमेंट सेव्ह करणे
  async create(dto: CreatePaymentDto, ownerId?: string): Promise<RentPaymentDocument> {
    if (ownerId) {
      const tenant = dto.tenantId
        ? await this.tenantModel.findOne({ _id: dto.tenantId, ownerId }).exec()
        : await this.tenantModel.findOne({ ownerId, name: dto.tenantName, propertyName: dto.propertyName, unit: dto.unit }).exec();
      if (!tenant) throw new NotFoundException('Tenant not found');
      dto = { ...dto, tenantId: String(tenant._id), tenantName: tenant.name, propertyName: tenant.propertyName, unit: tenant.unit };
    }
    const receiptNo = await this.generateReceiptNo();

    const created = new this.paymentModel({
      ...dto,
      reference: dto.reference ?? '',
      receiptNo,
    });

    return created.save();
  }

  // ४. पेमेंटची माहिती अपडेट करणे (Edit)
  async update(
    id: string,
    dto: UpdatePaymentDto,
    ownerId?: string,
  ): Promise<RentPaymentDocument> {
    const filter = await this.scopedFilter(id, ownerId);

    const updateData = {
      ...dto,
      ...(dto.receiptImage || dto.paymentMethod || dto.reference
        ? { submittedByTenant: true, status: 'Pending' as const }
        : {}),
    };

    const updated = await this.paymentModel
      .findOneAndUpdate(filter, updateData, {
        returnDocument: 'after',
        runValidators: true,
      })
      .exec();

    if (!updated) {
      throw new NotFoundException(`Rent payment with ID ${id} not found`);
    }
    return updated;
  }

  // ५. Tenant कडून पेमेंट माहिती अपडेट करणे
  async submitByTenant(
    id: string,
    dto: UpdatePaymentDto,
    userId?: string,
    email?: string,
  ): Promise<RentPaymentDocument> {
    const filter: Record<string, unknown> = Types.ObjectId.isValid(id) ? { _id: id } : { receiptNo: id };
    if (userId || email) {
      const tenant = await this.tenantModel.findOne({ $or: [...(userId ? [{ userId }] : []), ...(email ? [{ email: email.toLowerCase().trim() }] : [])] }).exec();
      if (!tenant) throw new NotFoundException('Payment not found');
      filter.$or = [{ tenantId: tenant._id }, { tenantName: tenant.name, propertyName: tenant.propertyName, unit: tenant.unit }];
    }

    const updated = await this.paymentModel
      .findOneAndUpdate(
        filter,
        {
          ...dto,
          submittedByTenant: true,
          status: 'Pending',
        },
        {
          returnDocument: 'after',
          runValidators: true,
        },
      )
      .exec();

    if (!updated) {
      throw new NotFoundException(`Rent payment with ID ${id} not found`);
    }
    return updated;
  }

  // ५. Pending / Overdue पेमेंट एका क्लिकवर "Paid" करणे
  async markAsPaid(id: string, ownerId?: string): Promise<RentPaymentDocument> {
    const filter = await this.scopedFilter(id, ownerId);

    const updated = await this.paymentModel
      .findOneAndUpdate(
        filter,
        {
          status: 'Paid',
          date: this.getTodayString(),
        },
        {
          returnDocument: 'after',
          runValidators: true,
        },
      )
      .exec();

    if (!updated) {
      throw new NotFoundException(`Rent payment with ID ${id} not found`);
    }
    return updated;
  }

  // ६. पेमेंट डिलीट करणे
  async remove(id: string, ownerId?: string): Promise<{ success: boolean; message: string; id: string }> {
    const filter = await this.scopedFilter(id, ownerId);

    const deleted = await this.paymentModel.findOneAndDelete(filter).exec();
    if (!deleted) {
      throw new NotFoundException(`Rent payment with ID ${id} not found`);
    }

    return {
      success: true,
      message: 'Rent payment deleted successfully',
      id,
    };
  }
}
