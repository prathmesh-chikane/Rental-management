// ही MongoDB (Mongoose) Schema फाइल आहे: Database मधील Collection ची रचना ठरवते.
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type PropertyDocument = HydratedDocument<Property>;

@Schema({ timestamps: true })
export class Property {
  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ required: true, trim: true })
  location: string;

  @Prop({ default: 'Luxury Residential' })
  type: string;

  @Prop({ default: 1, min: 0 })
  units: number;

  @Prop({ default: 0, min: 0 })
  occupied: number;

  @Prop({ default: 0, min: 0 })
  rent: number;

  @Prop({ default: 0, min: 0 })
  monthlyRevenue: number;

  @Prop({ default: 'Available' })
  status: string;

  // @Prop({ default: 4.5, min: 0, max: 5 })
  // rating: number;

  @Prop({ default: '' })
  image: string;

  @Prop({ default: '' })
  floorPlanImage?: string;

  @Prop({
    type: {
      living: { type: String, default: '' },
      kitchen: { type: String, default: '' },
      bath: { type: String, default: '' },
      bedroom: { type: String, default: '' },
      balcony: { type: String, default: '' },
    },
    default: {},
  })
  roomImages?: {
    living?: string;
    kitchen?: string;
    bath?: string;
    bedroom?: string;
    balcony?: string;
  };

  @Prop({ type: [String], default: [] })
  tags: string[];

  @Prop({ min: 1900, max: 2200 })
  constructionYear?: number;

  @Prop({ min: 0, max: 200 })
  yearOfAge?: number;

  @Prop({ trim: true })
  landmark?: string;

  @Prop({ trim: true })
  mapEmbedUrl?: string;

  @Prop({ trim: true })
  mapDirectionUrl?: string;

  @Prop({ min: 1 })
  carpetArea?: number;

  @Prop({ min: 1, max: 150 })
  totalFloors?: number;

  @Prop({ default: '', index: true })
  ownerId?: string;

  @Prop({ trim: true })
  managerName?: string;

  @Prop({ trim: true, match: /^[6-9][0-9]{9}$/ })
  managerPhone?: string;

  @Prop({ trim: true, maxlength: 500 })
  description?: string;
}

export const PropertySchema = SchemaFactory.createForClass(Property);

PropertySchema.pre('save', function () {
  if (this.rent && !this.monthlyRevenue) {
    this.monthlyRevenue = this.rent;
  } else if (this.monthlyRevenue && !this.rent) {
    this.rent = this.monthlyRevenue;
  }
});
