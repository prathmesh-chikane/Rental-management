// हा NestJS Module आहे: Controller, Service आणि Database Schema यांना एकत्र जोडतो.
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { PropertiesController } from './properties.controller.js';
import { PropertiesService } from './properties.service.js';
import { Property, PropertySchema } from './schemas/property.schema.js';
import { Tenant, TenantSchema } from '../tenants/schemas/tenant.schema.js';
import { Unit, UnitSchema } from '../Units/Unit.schema.js';
import { AuthModule } from '../auth/auth.module.js';

@Module({
  imports: [
    AuthModule,
    MongooseModule.forFeature([
      { name: Property.name, schema: PropertySchema },
      { name: Tenant.name, schema: TenantSchema },
      { name: Unit.name, schema: UnitSchema },
    ]),
  ],
  controllers: [PropertiesController],
  providers: [PropertiesService],
  exports: [PropertiesService],
})
export class PropertiesModule {}

