// ही NestJS Service फाइल आहे: Maintenance tickets साठी मुख्य logic इथे आहे.

import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';

import type { CreateMaintenanceDto } from './dto/create-maintenance.dto.js';
import { Tenant, TenantDocument } from '../tenants/schemas/tenant.schema.js';
import {
  Maintenance,
  MaintenanceDocument,
} from './schemas/maintenance.schema.js';

@Injectable()
export class MaintenanceService {
  constructor(
    @InjectModel(Maintenance.name)
    private readonly maintenanceModel: Model<MaintenanceDocument>,

    @InjectModel(Tenant.name)
    private readonly tenantModel: Model<TenantDocument>,
  ) {}

  async findAll() {
    return this.maintenanceModel.find().sort({ createdAt: -1 }).exec();
  }

  // Login केलेल्या tenant चे tickets आणतो
  async findMine(userId: string) {
    const tenant = await this.tenantModel.findOne({ userId }).exec();

    if (!tenant) {
      return [];
    }

    return this.maintenanceModel
      .find({ tenantId: tenant._id })
      .sort({ createdAt: -1 })
      .exec();
  }

  // Tenant च्या account शी नवीन ticket जोडतो
  async createMine(userId: string, data: CreateMaintenanceDto) {
    const tenant = await this.tenantModel.findOne({ userId }).exec();

    if (!tenant) {
      throw new NotFoundException('Tenant profile not found');
    }

    const count = await this.maintenanceModel.countDocuments();
    const ticketNo = `TKT-${String(count + 1).padStart(4, '0')}`;

    return this.maintenanceModel.create({
      ...data,
      ticketNo,
      tenantId: tenant._id,
      propertyName: tenant.propertyName,
      unit: tenant.unit,
      reportedBy: tenant.name,
      status: 'Open',
    });
  }

  async findOne(id: string) {
    const filter = Types.ObjectId.isValid(id) ? { _id: id } : { ticketNo: id };

    const ticket = await this.maintenanceModel.findOne(filter).exec();

    if (!ticket) {
      throw new NotFoundException('Ticket not found');
    }

    return ticket;
  }

  async create(data: CreateMaintenanceDto) {
    const count = await this.maintenanceModel.countDocuments();
    const ticketNo = `TKT-${String(count + 1).padStart(4, '0')}`;

    return this.maintenanceModel.create({
      ...data,
      ticketNo,
      status: 'Open',
    });
  }

  async updateStatus(id: string, status: string) {
    const filter = Types.ObjectId.isValid(id) ? { _id: id } : { ticketNo: id };

    const ticket = await this.maintenanceModel
      .findOneAndUpdate(
        filter,
        { status },
        {
          returnDocument: 'after',
          runValidators: true,
        },
      )
      .exec();

    if (!ticket) {
      throw new NotFoundException('Ticket not found');
    }

    return ticket;
  }

  async remove(id: string) {
    const filter = Types.ObjectId.isValid(id) ? { _id: id } : { ticketNo: id };

    const ticket = await this.maintenanceModel.findOneAndDelete(filter).exec();

    if (!ticket) {
      throw new NotFoundException('Ticket not found');
    }

    return ticket;
  }

  async assignStaff(id: string, staffName: string, staffPhone: string = '') {
    const filter = Types.ObjectId.isValid(id) ? { _id: id } : { ticketNo: id };

    const ticket = await this.maintenanceModel
      .findOneAndUpdate(
        filter,
        {
          assignedTo: staffName,
          assignedPhone: staffPhone,
          status: 'In Progress',
        },
        {
          returnDocument: 'after',
          runValidators: true,
        },
      )
      .exec();

    if (!ticket) {
      throw new NotFoundException('Ticket not found');
    }

    return ticket;
  }
}
