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
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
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
  @UseGuards(JwtAuthGuard)
  @Get()
  async findAll(
    @Req()
    req: { user?: { sub?: string; email?: string; role?: string } },
  ) {
    return this.rentPaymentsService.findAll(
      req.user?.role === 'tenant' ? req.user.sub : undefined,
      req.user?.role === 'tenant' ? req.user.email : undefined,
      req.user?.role === 'admin' ? req.user.sub : undefined,
    );
  }

  // GET /trishul/rent-payments/:id -> एक पेमेंट
  @UseGuards(JwtAuthGuard)
  @Get(':id')
  async findOne(@Param('id') id: string, @Req() req: { user?: { sub?: string; role?: string } }) {
    return this.rentPaymentsService.findOne(id, req.user?.role === 'admin' ? req.user.sub : undefined);
  }

  // POST /trishul/rent-payments -> नवीन पेमेंट नोंदवा
  @UseGuards(JwtAuthGuard)
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() body: unknown, @Req() req: { user?: { sub?: string; role?: string } }) {
    const result = createPaymentSchema.safeParse(body);

    if (!result.success) {
      throw new BadRequestException({
        message: 'Validation failed',
        errors: result.error.issues,
      });
    }

    return this.rentPaymentsService.create(result.data as CreatePaymentDto, req.user?.role === 'admin' ? req.user.sub : undefined);
  }

  // PATCH /trishul/rent-payments/:id/pay -> एका क्लिकवर "Paid" करा
  @UseGuards(JwtAuthGuard)
  @Patch(':id/pay')
  async markAsPaid(@Param('id') id: string, @Req() req: { user?: { sub?: string; role?: string } }) {
    return this.rentPaymentsService.markAsPaid(id, req.user?.role === 'admin' ? req.user.sub : undefined);
  }

  // PATCH /trishul/rent-payments/:id/submit -> Tenant कडून पेमेंट सबमिट करा
  @UseGuards(JwtAuthGuard)
  @Patch(':id/submit')
  async submitByTenant(@Param('id') id: string, @Body() body: unknown, @Req() req: { user?: { sub?: string; email?: string; role?: string } }) {
    const result = updatePaymentSchema.safeParse(body);

    if (!result.success) {
      throw new BadRequestException({
        message: 'Validation failed',
        errors: result.error.issues,
      });
    }

    return this.rentPaymentsService.submitByTenant(
      id,
      result.data as UpdatePaymentDto,
      req.user?.role === 'tenant' ? req.user.sub : undefined,
      req.user?.role === 'tenant' ? req.user.email : undefined,
    );
  }

  // PATCH /trishul/rent-payments/:id -> पेमेंट एडिट करा
  @UseGuards(JwtAuthGuard)
  @Patch(':id')
  async update(@Param('id') id: string, @Body() body: unknown, @Req() req: { user?: { sub?: string; role?: string } }) {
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
      req.user?.role === 'admin' ? req.user.sub : undefined,
    );
  }

  // DELETE /trishul/rent-payments/:id -> पेमेंट डिलीट करा
  @UseGuards(JwtAuthGuard)
  @Delete(':id')
  async remove(@Param('id') id: string, @Req() req: { user?: { sub?: string; role?: string } }) {
    return this.rentPaymentsService.remove(id, req.user?.role === 'admin' ? req.user.sub : undefined);
  }
}
