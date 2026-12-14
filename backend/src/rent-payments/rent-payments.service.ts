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

// =============================================================================
// RentPaymentsService (भाडे वसुली व पेमेंट्स लॉजिक)
// =============================================================================

@Injectable()
export class RentPaymentsService {
  constructor(
    @InjectModel(RentPayment.name)
    private readonly paymentModel: Model<RentPaymentDocument>,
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
  async findAll(): Promise<RentPaymentDocument[]> {
    return this.paymentModel.find().sort({ createdAt: -1 }).exec();
  }

  // २. एका पेमेंटची माहिती ID किंवा Receipt Number वरून शोधणे
  async findOne(id: string): Promise<RentPaymentDocument> {
    const filter = Types.ObjectId.isValid(id)
      ? { _id: id }
      : { receiptNo: id };

    const payment = await this.paymentModel.findOne(filter).exec();
    if (!payment) {
      throw new NotFoundException(`Rent payment with ID ${id} not found`);
    }
    return payment;
  }

  // ३. नवीन पेमेंट सेव्ह करणे
  async create(dto: CreatePaymentDto): Promise<RentPaymentDocument> {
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
  ): Promise<RentPaymentDocument> {
    const filter = Types.ObjectId.isValid(id)
      ? { _id: id }
      : { receiptNo: id };

    const updated = await this.paymentModel
      .findOneAndUpdate(filter, dto, {
        returnDocument: 'after',
        runValidators: true,
      })
      .exec();

    if (!updated) {
      throw new NotFoundException(`Rent payment with ID ${id} not found`);
    }
    return updated;
  }

  // ५. Pending / Overdue पेमेंट एका क्लिकवर "Paid" करणे
  async markAsPaid(id: string): Promise<RentPaymentDocument> {
    const filter = Types.ObjectId.isValid(id)
      ? { _id: id }
      : { receiptNo: id };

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
  async remove(id: string): Promise<{ success: boolean; message: string; id: string }> {
    const filter = Types.ObjectId.isValid(id)
      ? { _id: id }
      : { receiptNo: id };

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
