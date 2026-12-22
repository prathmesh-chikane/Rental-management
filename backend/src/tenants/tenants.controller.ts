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
  async findAll(
    @Req()
    req: { user?: { sub?: string; email?: string; role?: string } },
  ) {
    const ownerId = req.user?.role === 'admin' ? req.user.sub : undefined;
    const userId = req.user?.role === 'tenant' ? req.user.sub : undefined;
    const email = req.user?.role === 'tenant' ? req.user.email : undefined;
    return this.tenantsService.findAll(ownerId, userId, email);
  }

  // 2b. GET PENDING/REJECTED TENANT REQUESTS: GET /trishul/tenants/requests
  @UseGuards(JwtAuthGuard)
  @Get('requests')
  async findRequests(@Req() req: { user?: { sub?: string; role?: string } }) {
    if (req.user?.role !== 'admin' || !req.user.sub) throw new ForbiddenException('Admin access required');
    return this.tenantsService.findRequests(req.user.sub);
  }

  // 2c. APPROVE TENANT REQUEST: PATCH /trishul/tenants/:id/approve
  @UseGuards(JwtAuthGuard)
  @Patch(':id/approve')
  async approve(@Param('id') id: string, @Req() req: { user?: { sub?: string; role?: string } }) {
    if (req.user?.role !== 'admin' || !req.user.sub) throw new ForbiddenException('Admin access required');
    return this.tenantsService.approve(id, req.user.sub);
  }

  // 2d. REJECT TENANT REQUEST: PATCH /trishul/tenants/:id/reject
  @UseGuards(JwtAuthGuard)
  @Patch(':id/reject')
  async reject(@Param('id') id: string, @Body() body: { reason?: string }, @Req() req: { user?: { sub?: string; role?: string } }) {
    if (req.user?.role !== 'admin' || !req.user.sub) throw new ForbiddenException('Admin access required');
    return this.tenantsService.reject(id, body?.reason, req.user.sub);
  }

  // 3. GET ONE TENANT: GET /trishul/tenants/:id
  @UseGuards(JwtAuthGuard)
  @Get(':id')
  async findOne(
    @Param('id') id: string,
    @Req() req: { user?: { sub?: string; role?: string } },
  ) {
    const tenant = await this.tenantsService.findOne(id, req.user?.role === 'admin' ? req.user.sub : undefined);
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
    @Req() req: { user?: { sub?: string; role?: string } },
  ) {
    if (req.user?.role !== 'admin' || !req.user.sub) throw new ForbiddenException('Admin access required');
    return this.tenantsService.create({
      ...createTenantDto,
      ownerId: req.user.sub,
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
    return this.tenantsService.update(id, updateTenantDto, req.user?.role === 'admin' ? req.user.sub : undefined);
  }

  // 6. DELETE TENANT: DELETE /trishul/tenants/:id
  @UseGuards(JwtAuthGuard)
  @Delete(':id')
  async remove(@Param('id') id: string, @Req() req: { user?: { sub?: string; role?: string } }) {
    return this.tenantsService.remove(id, req.user?.role === 'admin' ? req.user.sub : undefined);
  }
}
