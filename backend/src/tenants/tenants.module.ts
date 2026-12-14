// हा NestJS Module आहे: Controller, Service आणि Database Schema यांना एकत्र जोडतो.
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { TenantsController } from './tenants.controller.js';
import { TenantsService } from './tenants.service.js';
import { Tenant, TenantSchema } from './schemas/tenant.schema.js';
import { Property, PropertySchema } from '../properties/schemas/property.schema.js';
import { User, UserSchema } from '../users/schemas/user.schema.js';
import { AuthModule } from '../auth/auth.module.js';

@Module({
  imports: [
    AuthModule,
    MongooseModule.forFeature([
      { name: Tenant.name, schema: TenantSchema },
      { name: Property.name, schema: PropertySchema },
      { name: User.name, schema: UserSchema },
    ]),
  ],
  controllers: [TenantsController],
  providers: [TenantsService],
  exports: [TenantsService],
})
export class TenantsModule {}
