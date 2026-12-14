// ही NestJS Service फाइल आहे: मुख्य Business Logic आणि MongoDB (Mongoose) सोबत डेटा व्यवहार येथे होतात.
import { Injectable, NotFoundException, OnModuleInit, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Property, PropertyDocument } from './schemas/property.schema.js';
import { Tenant, TenantDocument } from '../tenants/schemas/tenant.schema.js';
import { CreatePropertyDto } from './dto/create-property.dto.js';
import { UpdatePropertyDto } from './dto/update-property.dto.js';

@Injectable()
export class PropertiesService implements OnModuleInit {
  private readonly logger = new Logger(PropertiesService.name);

  constructor(
    @InjectModel(Property.name)
    private readonly propertyModel: Model<PropertyDocument>,
    @InjectModel(Tenant.name)
    private readonly tenantModel: Model<TenantDocument>,
  ) { }

  // Backend start झाल्यावर आपोआप mock/demo properties seed करणे बंद केले आहे
  async onModuleInit() {
    // No auto-seeding of mock data
  }

  // Demo data seeding बंद केले आहे
  async seedDefaults() {
    return [];
  }

  // 1. सर्व Properties MongoDB मधून आणा (Admin साठी फक्त स्वतःच्या)
  async findAll(ownerId?: string): Promise<PropertyDocument[]> {
    try {
      const filter = ownerId ? { ownerId } : {};
      const list = await this.propertyModel
        .find(filter)
        .sort({ createdAt: -1 })
        .exec();

      // खऱ्या active tenants वरून प्रत्येक property चा occupied count मोजा
      const activeCounts = await this.tenantModel.aggregate<{ _id: string; count: number }>([
        { $match: { status: 'active' } },
        { $group: { _id: '$propertyName', count: { $sum: 1 } } },
      ]);
      const countMap = new Map(activeCounts.map((c) => [c._id, c.count]));
      for (const prop of list) {
        const realOccupied = countMap.get(prop.name) ?? 0;
        prop.occupied = Math.min(prop.units || 0, realOccupied);
      }

      this.logger.log(`🔍 Fetched ${list.length} properties from MongoDB.`);
      return list;
    } catch (error) {
      this.logger.error(
        '❌ Failed to fetch properties.',
        error instanceof Error ? error.stack : String(error),
      );
      throw error;
    }
  }

  // 2. एका विशिष्ट Property चा Data ID वरून शोधणे
  async findOne(id: string): Promise<PropertyDocument> {
    const property = await this.propertyModel.findById(id).exec();
    if (!property) {
      throw new NotFoundException(`Property with ID ${id} not found`);
    }
    return property;
  }

  // 3. नवीन Property तयार करून Database मध्ये साठवणे
  async create(createPropertyDto: CreatePropertyDto): Promise<PropertyDocument> {
    const property = new this.propertyModel(createPropertyDto);
    const saved = await property.save();
    return saved;
  }

  // 4. Property अपडेट करणे
  async update(id: string, updatePropertyDto: UpdatePropertyDto): Promise<PropertyDocument> {
    const property = await this.propertyModel
      .findByIdAndUpdate(id, updatePropertyDto, {
        returnDocument: 'after',
        runValidators: true,
      })
      .exec();

    if (!property) {
      throw new NotFoundException(`Property with ID ${id} not found`);
    }

    return property;
  }

  // 5. Property हटवणे
  async remove(id: string): Promise<{ message: string; id: string }> {
    const property = await this.propertyModel.findByIdAndDelete(id).exec();
    if (!property) {
      throw new NotFoundException(`Property with ID ${id} not found`);
    }

    return {
      message: 'Property deleted successfully from database',
      id,
    };
  }
}
