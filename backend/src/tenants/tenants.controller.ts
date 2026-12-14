// हा NestJS Controller आहे: API routes (@Get, @Post, @Patch, @Delete) हाताळतो आणि Service ला कॉल करतो.
import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Body,
  Param,
  HttpCode,
  HttpStatus,
  Req,
  UseGuards,
  ForbiddenException,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { TenantsService } from './tenants.service.js';
import { CreateTenantDto } from './dto/create-tenant.dto.js';
import { UpdateTenantDto } from './dto/update-tenant.dto.js';

@Controller('tenants')
export class TenantsController {
  constructor(private readonly tenantsService: TenantsService) {}

  // 1. GET ALL TENANTS: GET /trishul/tenants
  @UseGuards(JwtAuthGuard)
  @Get()
  async findAll(@Req() req: { user?: { sub?: string; role?: string } }) {
    const ownerId = req.user?.role === 'admin' ? req.user.sub : undefined;
    return this.tenantsService.findAll(ownerId);
  }

  // 2b. GET PENDING/REJECTED TENANT REQUESTS: GET /trishul/tenants/requests
  @Get('requests')
  async findRequests() {
    return this.tenantsService.findRequests();
  }

  // 2c. APPROVE TENANT REQUEST: PATCH /trishul/tenants/:id/approve
  @Patch(':id/approve')
  async approve(@Param('id') id: string) {
    return this.tenantsService.approve(id);
  }

  // 2d. REJECT TENANT REQUEST: PATCH /trishul/tenants/:id/reject
  @Patch(':id/reject')
  async reject(@Param('id') id: string, @Body() body: { reason?: string }) {
    return this.tenantsService.reject(id, body?.reason);
  }

  // 3. GET ONE TENANT: GET /trishul/tenants/:id
  @UseGuards(JwtAuthGuard)
  @Get(':id')
  async findOne(
    @Param('id') id: string,
    @Req() req: { user?: { sub?: string; role?: string } },
  ) {
    const tenant = await this.tenantsService.findOne(id);
    if (
      req.user?.role === 'tenant' &&
      tenant.userId &&
      tenant.userId !== req.user.sub
    ) {
      throw new ForbiddenException('तुम्ही फक्त स्वतःचीच माहिती पाहू शकता');
    }
    return tenant;
  }

  // 4. CREATE NEW TENANT: POST /trishul/tenants
  @UseGuards(JwtAuthGuard)
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(
    @Body() createTenantDto: CreateTenantDto,
    @Req() req: { user?: { sub?: string } },
  ) {
    return this.tenantsService.create({
      ...createTenantDto,
      ...(req.user?.sub ? { ownerId: req.user.sub } : {}),
    } as CreateTenantDto);
  }

  // 5. UPDATE TENANT: PUT /trishul/tenants/:id
  @UseGuards(JwtAuthGuard)
  @Put(':id')
  async update(
    @Param('id') id: string,
    @Body() updateTenantDto: UpdateTenantDto,
    @Req() req: { user?: { sub?: string; role?: string } },
  ) {
    if (req.user?.role === 'tenant') {
      const existing = await this.tenantsService.findOne(id);
      if (existing.userId && existing.userId !== req.user.sub) {
        throw new ForbiddenException('तुम्ही फक्त स्वतःचीच माहिती बदलू शकता');
      }
    }
    return this.tenantsService.update(id, updateTenantDto);
  }

  // 6. DELETE TENANT: DELETE /trishul/tenants/:id
  @Delete(':id')
  async remove(@Param('id') id: string) {
    return this.tenantsService.remove(id);
  }
}
