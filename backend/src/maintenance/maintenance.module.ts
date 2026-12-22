// हा NestJS Module आहे: Controller, Service आणि Database Schema यांना एकत्र जोडतो.
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthModule } from '../auth/auth.module.js';
import { Tenant, TenantSchema } from '../tenants/schemas/tenant.schema.js';

import { MaintenanceController } from './maintenance.controller.js';
import { MaintenanceService } from './maintenance.service.js';

import {
  Maintenance,
  MaintenanceSchema,
} from './schemas/maintenance.schema.js';

@Module({
  imports: [
    AuthModule,
    MongooseModule.forFeature([
      {
        name: Maintenance.name,
        schema: MaintenanceSchema,
      },
      {
        name: Tenant.name,
        schema: TenantSchema,
      },
    ]),
  ],
  controllers: [MaintenanceController],
  providers: [MaintenanceService],
})
export class MaintenanceModule {}
