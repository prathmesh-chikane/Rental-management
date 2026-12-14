// ही MongoDB (Mongoose) Schema फाइल आहे: Database मधील Collection ची रचना ठरवते.
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type SettingsDocument = HydratedDocument<Settings>;

@Schema({ timestamps: true })
export class Settings {
  @Prop({ type: Object, default: {} })
  company: Record<string, unknown>;

  @Prop({ type: Object, default: {} })
  banking: Record<string, unknown>;

  @Prop({ type: Object, default: {} })
  rent: Record<string, unknown>;

  @Prop({ type: Object, default: {} })
  notifications: Record<string, unknown>;
}

export const SettingsSchema = SchemaFactory.createForClass(Settings);