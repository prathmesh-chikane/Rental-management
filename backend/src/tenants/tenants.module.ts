// हा NestJS Module आहे: Controller, Service आणि Database Schema यांना एकत्र जोडतो.
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { TenantsController } from './tenants.controller.js';
import { TenantsService } from './tenants.service.js';
import { Tenant, TenantSchema } from './schemas/tenant.schema.js';
import { Property, PropertySchema } from '../properties/schemas/property.schema.js';
import { User, UserSchema } from '../users/schemas/user.schema.js';
import { AuthModule } from '../auth/auth.module.js';
import { UnitsModule } from '../Units/units.module.js';
import { Lease, LeaseSchema } from '../leases/schemas/lease.schema.js';
import { Invoice, InvoiceSchema } from '../invoices/schemas/invoice.schema.js';
import {
  RentPayment,
  RentPaymentSchema,
} from '../rent-payments/schemas/rent-payment.schema.js';
import {
  DocumentRecord,
  DocumentRecordSchema,
} from '../documents/schemas/document.schema.js';

@Module({
  imports: [
    AuthModule,
    UnitsModule,
    MongooseModule.forFeature([
      { name: Tenant.name, schema: TenantSchema },
      { name: Property.name, schema: PropertySchema },
      { name: User.name, schema: UserSchema },
      { name: Lease.name, schema: LeaseSchema },
      { name: Invoice.name, schema: InvoiceSchema },
      { name: RentPayment.name, schema: RentPaymentSchema },
      { name: DocumentRecord.name, schema: DocumentRecordSchema },
    ]),
  ],
  controllers: [TenantsController],
  providers: [TenantsService],
  exports: [TenantsService],
})
export class TenantsModule {}
