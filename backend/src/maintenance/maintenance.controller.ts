// NestJS Controller: Maintenance API routes हाताळतो.

import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';

import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { MaintenanceService } from './maintenance.service.js';

import {
  createMaintenanceSchema,
  type CreateMaintenanceDto,
} from './dto/create-maintenance.dto.js';

import { updateStatusSchema } from './dto/update-status.dto.js';

type AuthenticatedRequest = {
  user?: {
    sub?: string;
    role?: string;
  };
};

@Controller('maintenance')
export class MaintenanceController {
  constructor(private readonly maintenanceService: MaintenanceService) {}

  // Tenant चे स्वतःचे maintenance tickets
  @UseGuards(JwtAuthGuard)
  @Get('mine')
  async getMine(@Req() req: AuthenticatedRequest) {
    if (req.user?.role !== 'tenant' || !req.user.sub) {
      throw new ForbiddenException('Tenant access required');
    }

    return this.maintenanceService.findMine(req.user.sub);
  }

  // Tenant कडून maintenance request तयार करणे
  @UseGuards(JwtAuthGuard)
  @Post('mine')
  async createMine(@Body() body: unknown, @Req() req: AuthenticatedRequest) {
    if (req.user?.role !== 'tenant' || !req.user.sub) {
      throw new ForbiddenException('Tenant access required');
    }

    const result = createMaintenanceSchema.safeParse(body);

    if (!result.success) {
      throw new BadRequestException({
        message: 'Validation failed',
        errors: result.error.issues,
      });
    }

    return this.maintenanceService.createMine(
      req.user.sub,
      result.data as CreateMaintenanceDto,
    );
  }

  // सर्व maintenance tickets
  @Get()
  async getAll() {
    return this.maintenanceService.findAll();
  }

  // ID किंवा ticket number ने एक ticket
  @Get(':id')
  async getOne(@Param('id') id: string) {
    return this.maintenanceService.findOne(id);
  }

  // Admin/staff कडून maintenance ticket तयार करणे
  @Post()
  async create(@Body() body: unknown) {
    const result = createMaintenanceSchema.safeParse(body);

    if (!result.success) {
      throw new BadRequestException({
        message: 'Validation failed',
        errors: result.error.issues,
      });
    }

    return this.maintenanceService.create(result.data as CreateMaintenanceDto);
  }

  // Ticket status बदलणे
  @Patch(':id/status')
  async updateStatus(@Param('id') id: string, @Body() body: unknown) {
    const result = updateStatusSchema.safeParse(body);

    if (!result.success) {
      throw new BadRequestException({
        message: 'Validation failed',
        errors: result.error.issues,
      });
    }

    return this.maintenanceService.updateStatus(id, result.data.status);
  }

  // Staff assign करणे
  @Patch(':id/assign')
  async assignStaff(
    @Param('id') id: string,
    @Body('staffName') staffName: string,
    @Body('staffPhone') staffPhone?: string,
  ) {
    return this.maintenanceService.assignStaff(id, staffName, staffPhone);
  }

  // Ticket delete करणे
  @Delete(':id')
  async remove(@Param('id') id: string) {
    return this.maintenanceService.remove(id);
  }
}
