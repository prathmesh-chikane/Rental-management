// ही MongoDB (Mongoose) Schema फाइल आहे: Database मधील Collection ची रचना ठरवते.
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type DocumentRecordDocument = HydratedDocument<DocumentRecord>;

export const DOCUMENT_CATEGORIES = [
  'Lease Agreement',
  'ID Proof',
  'Police Verification',
  'Property Deed',
  'Tax Receipt',
  'Insurance',
  'Other',
] as const;

export const DOCUMENT_STATUSES = [
  'Active',
  'Expiring Soon',
  'Expired',
] as const;

@Schema({ timestamps: true })
export class DocumentRecord {
  @Prop({ required: true, trim: true })
  title: string;

  @Prop({
    type: String,
    required: true,
    enum: DOCUMENT_CATEGORIES,
    default: 'Other',
  })
  category: (typeof DOCUMENT_CATEGORIES)[number];

  @Prop({ default: 'General', trim: true })
  propertyName: string;

  @Prop({ default: '', trim: true })
  tenantName: string;

  @Prop({ default: '', trim: true })
  fileName: string;

  @Prop({ default: 'PDF', trim: true })
  fileType: string;

  @Prop({ required: true })
  fileUrl: string;

  @Prop({ default: '' })
  expiryDate: string;

  @Prop({
    type: String,
    required: true,
    enum: DOCUMENT_STATUSES,
    default: 'Active',
  })
  status: (typeof DOCUMENT_STATUSES)[number];

  @Prop({ default: '', trim: true })
  notes: string;
}

export const DocumentRecordSchema =
  SchemaFactory.createForClass(DocumentRecord);
