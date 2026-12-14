// ही NestJS Service फाइल आहे: मुख्य Business Logic आणि MongoDB (Mongoose) सोबत डेटा व्यवहार येथे होतात.
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Settings, SettingsDocument } from './schemas/settings.schema.js';

@Injectable()
export class SettingsService {
  constructor(
    @InjectModel(Settings.name)
    private readonly settingsModel: Model<SettingsDocument>,
  ) { }

  async getSettings() {
    let doc = await this.settingsModel.findOne().exec();
    if (!doc) {
      doc = await this.settingsModel.create({});
    }
    return doc;
  }

  async findSettings() {
    return this.getSettings();
  }

  async updateSettings(body: Record<string, unknown>) {
    return this.updateSection(body);
  }

  async createOrReplace(body: Record<string, unknown>) {
    const existing = await this.settingsModel.findOne().exec();
    if (!existing) {
      return this.settingsModel.create(body);
    }
    return this.settingsModel
      .findByIdAndUpdate(existing._id, body, { returnDocument: 'after' })
      .exec();
  }

  async updateSection(body: Record<string, unknown>) {
    const existing = await this.getSettings();
    return this.settingsModel
      .findByIdAndUpdate(existing._id, { $set: body }, { returnDocument: 'after' })
      .exec();
  }
}