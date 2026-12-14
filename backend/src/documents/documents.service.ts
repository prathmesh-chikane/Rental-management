// ही NestJS Service फाइल आहे: मुख्य Business Logic आणि MongoDB (Mongoose) सोबत डेटा व्यवहार येथे होतात.
import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  DocumentRecord,
  DocumentRecordDocument,
  DOCUMENT_STATUSES,
} from './schemas/document.schema.js';
import {
  CreateDocumentDto,
  UpdateDocumentDto,
} from './dto/create-document.dto.js';

@Injectable()
export class DocumentsService {
  constructor(
    @InjectModel(DocumentRecord.name)
    private readonly documentModel: Model<DocumentRecordDocument>,
  ) {}

  private computeStatus(
    expiryDate?: string,
  ): (typeof DOCUMENT_STATUSES)[number] {
    if (!expiryDate) return 'Active';
    const end = new Date(expiryDate);
    if (isNaN(end.getTime())) return 'Active';

    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const thirtyDaysLater = new Date(today);
    thirtyDaysLater.setDate(today.getDate() + 30);

    if (end < today) return 'Expired';
    if (end <= thirtyDaysLater) return 'Expiring Soon';
    return 'Active';
  }

  async findAll() {
    const docs = await this.documentModel.find().sort({ createdAt: -1 }).exec();

    return docs.map((doc) => {
      const obj = doc.toObject();
      obj.status = this.computeStatus(obj.expiryDate);
      return obj;
    });
  }

  async findOne(id: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new NotFoundException(`Document with ID ${id} not found`);
    }
    const doc = await this.documentModel.findById(id).exec();
    if (!doc) {
      throw new NotFoundException(`Document with ID ${id} not found`);
    }
    const obj = doc.toObject();
    obj.status = this.computeStatus(obj.expiryDate);
    return obj;
  }

  async create(dto: CreateDocumentDto) {
    const status = this.computeStatus(dto.expiryDate);
    const created = new this.documentModel({
      ...dto,
      status,
    });
    return created.save();
  }

  async update(id: string, dto: UpdateDocumentDto) {
    if (!Types.ObjectId.isValid(id)) {
      throw new NotFoundException(`Document with ID ${id} not found`);
    }
    const nextStatus =
      dto.expiryDate !== undefined
        ? this.computeStatus(dto.expiryDate)
        : dto.status;

    const updated = await this.documentModel
      .findByIdAndUpdate(
        id,
        {
          ...dto,
          ...(nextStatus ? { status: nextStatus } : {}),
        },
        { returnDocument: 'after', runValidators: true },
      )
      .exec();

    if (!updated) {
      throw new NotFoundException(`Document with ID ${id} not found`);
    }
    return updated;
  }

  async remove(id: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new NotFoundException(`Document with ID ${id} not found`);
    }
    const deleted = await this.documentModel.findByIdAndDelete(id).exec();
    if (!deleted) {
      throw new NotFoundException(`Document with ID ${id} not found`);
    }
    return { success: true, message: 'Document deleted successfully', id };
  }
}
