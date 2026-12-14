// हा NestJS Controller आहे: API routes (@Get, @Post, @Patch, @Delete) हाताळतो आणि Service ला कॉल करतो.
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { RentPaymentsService } from './rent-payments.service.js';
import {
  CreatePaymentDto,
  createPaymentSchema,
  UpdatePaymentDto,
  updatePaymentSchema,
} from './dto/create-payment.schema.js';

// =============================================================================
// RentPaymentsController (/trishul/rent-payments)
// =============================================================================

@Controller('rent-payments')
export class RentPaymentsController {
  constructor(private readonly rentPaymentsService: RentPaymentsService) {}

  // GET /trishul/rent-payments -> सर्व पेमेंट्स
  @Get()
  async findAll() {
    return this.rentPaymentsService.findAll();
  }

  // GET /trishul/rent-payments/:id -> एक पेमेंट
  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.rentPaymentsService.findOne(id);
  }

  // POST /trishul/rent-payments -> नवीन पेमेंट नोंदवा
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() body: unknown) {
    const result = createPaymentSchema.safeParse(body);

    if (!result.success) {
      throw new BadRequestException({
        message: 'Validation failed',
        errors: result.error.issues,
      });
    }

    return this.rentPaymentsService.create(result.data as CreatePaymentDto);
  }

  // PATCH /trishul/rent-payments/:id/pay -> एका क्लिकवर "Paid" करा
  @Patch(':id/pay')
  async markAsPaid(@Param('id') id: string) {
    return this.rentPaymentsService.markAsPaid(id);
  }

  // PATCH /trishul/rent-payments/:id -> पेमेंट एडिट करा
  @Patch(':id')
  async update(@Param('id') id: string, @Body() body: unknown) {
    const result = updatePaymentSchema.safeParse(body);

    if (!result.success) {
      throw new BadRequestException({
        message: 'Validation failed',
        errors: result.error.issues,
      });
    }

    return this.rentPaymentsService.update(
      id,
      result.data as UpdatePaymentDto,
    );
  }

  // DELETE /trishul/rent-payments/:id -> पेमेंट डिलीट करा
  @Delete(':id')
  async remove(@Param('id') id: string) {
    return this.rentPaymentsService.remove(id);
  }
}
