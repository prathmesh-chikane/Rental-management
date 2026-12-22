// हा NestJS Module आहे: Controller, Service आणि Database Schema यांना एकत्र जोडतो.
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { RentPaymentsService } from './rent-payments.service.js';
import { RentPaymentsController } from './rent-payments.controller.js';
import {
  RentPayment,
  RentPaymentSchema,
} from './schemas/rent-payment.schema.js';
import { Tenant, TenantSchema } from '../tenants/schemas/tenant.schema.js';
import { AuthModule } from '../auth/auth.module.js';

@Module({
  imports: [
    AuthModule,
    MongooseModule.forFeature([
      { name: RentPayment.name, schema: RentPaymentSchema },
      { name: Tenant.name, schema: TenantSchema },
    ]),
  ],
  providers: [RentPaymentsService],
  controllers: [RentPaymentsController],
  exports: [RentPaymentsService],
})
export class RentPaymentsModule {}
