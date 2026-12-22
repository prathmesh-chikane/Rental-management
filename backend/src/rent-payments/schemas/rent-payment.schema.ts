// ही MongoDB (Mongoose) Schema फाइल आहे: Database मधील Collection ची रचना ठरवते.
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import {
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
} from '../dto/create-payment.schema.js';
import { Types } from 'mongoose';

export type RentPaymentDocument = HydratedDocument<RentPayment>;

@Schema({ timestamps: true })
export class RentPayment {
  @Prop({ type: Types.ObjectId, ref: 'Tenant', index: true })
  tenantId?: Types.ObjectId;
  // १. पावती क्रमांक (उदा. REC-2026-001) - Backend आपोआप तयार करेल
  @Prop({ required: true, unique: true, trim: true })
  receiptNo: string;

  // २. भाडेकरूचे नाव
  @Prop({ required: true, trim: true })
  tenantName: string;

  // ३. प्रॉपर्टी आणि फ्लॅट/युनिट
  @Prop({ required: true, trim: true })
  propertyName: string;

  @Prop({ required: true, trim: true })
  unit: string;

  // ४. रक्कम (रुपयांमध्ये)
  @Prop({ required: true, min: 1 })
  amount: number;

  // ५. पेमेंट पद्धत (UPI, Bank Transfer, Cheque, Cash)
  @Prop({ type: String, required: true, enum: PAYMENT_METHODS, default: 'UPI' })
  paymentMethod: (typeof PAYMENT_METHODS)[number];

  // ६. संदर्भ क्रमांक / UTR / Cheque No (ऐच्छिक)
  @Prop({ default: '', trim: true })
  reference?: string;

  // ७. पेमेंटची तारीख ("YYYY-MM-DD" स्वरूपात)
  @Prop({ required: true })
  date: string;

  // ८. स्थिती (Paid, Pending, Overdue)
  @Prop({ type: String, required: true, enum: PAYMENT_STATUSES, default: 'Paid' })
  status: (typeof PAYMENT_STATUSES)[number];

  // ९. ऑनलाइन पेमेंट स्क्रीनशॉट (ऐच्छिक)
  @Prop({ default: '' })
  receiptImage?: string;

  @Prop({ default: false })
  submittedByTenant?: boolean;
}

export const RentPaymentSchema = SchemaFactory.createForClass(RentPayment);
