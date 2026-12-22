// हा NestJS Module आहे: Controller, Service आणि Database Schema यांना एकत्र जोडतो.
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { LeasesController } from './leases.controller.js';
import { LeasesService } from './leases.service.js';
import { Lease, LeaseSchema } from './schemas/lease.schema.js';
import { Tenant, TenantSchema } from '../tenants/schemas/tenant.schema.js';
import { AuthModule } from '../auth/auth.module.js';
import { Unit, UnitSchema } from '../Units/Unit.schema.js';
import { Property, PropertySchema } from '../properties/schemas/property.schema.js';

@Module({
  imports: [
    AuthModule,
    MongooseModule.forFeature([
      { name: Lease.name, schema: LeaseSchema },
      { name: Tenant.name, schema: TenantSchema },
      { name: Unit.name, schema: UnitSchema },
      { name: Property.name, schema: PropertySchema },
    ]),
  ],
  controllers: [LeasesController],
  providers: [LeasesService],
  exports: [LeasesService],
})
export class LeasesModule {}
