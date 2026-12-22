// हा NestJS Controller आहे: API routes (@Get, @Post, @Patch, @Delete) हाताळतो आणि Service ला कॉल करतो.
import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  HttpCode,
  HttpStatus,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { LeasesService } from './leases.service.js';
import { CreateLeaseDto } from './dto/create-lease.dto.js';
import { UpdateLeaseDto } from './dto/update-lease.dto.js';

// =============================================================================
// LeasesController (भाडे करारांच्या API एंडपॉईंट्स)
//
// Routes:
// 1. GET    /trishul/leases       -> सर्व करार मिळवणे
// 2. GET    /trishul/leases/:id   -> विशिष्ट करार पाहणे
// 3. POST   /trishul/leases       -> नवीन करार तयार करणे
// 4. PUT    /trishul/leases/:id   -> करार अपडेट करणे
// 5. DELETE /trishul/leases/:id   -> करार हटवणे
// =============================================================================

@Controller('leases')
export class LeasesController {
  constructor(private readonly leasesService: LeasesService) {}

  @UseGuards(JwtAuthGuard)
  @Get()
  async findAll(
    @Req()
    req: { user?: { sub?: string; email?: string; role?: string } },
  ) {
    return this.leasesService.findAll(
      req.user?.role === 'tenant' ? req.user.sub : undefined,
      req.user?.role === 'tenant' ? req.user.email : undefined,
      req.user?.role === 'admin' ? req.user.sub : undefined,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Get(':id')
  async findOne(@Param('id') id: string, @Req() req: { user?: { sub?: string; role?: string } }) {
    return this.leasesService.findOne(id, req.user?.role === 'admin' ? req.user.sub : undefined);
  }

  @UseGuards(JwtAuthGuard)
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() createLeaseDto: CreateLeaseDto, @Req() req: { user?: { sub?: string; role?: string } }) {
    return this.leasesService.create(createLeaseDto, req.user?.role === 'admin' ? req.user.sub : undefined);
  }

  @UseGuards(JwtAuthGuard)
  @Put(':id')
  async update(
    @Param('id') id: string,
    @Body() updateLeaseDto: UpdateLeaseDto,
    @Req() req: { user?: { sub?: string; role?: string } },
  ) {
    return this.leasesService.update(id, updateLeaseDto, req.user?.role === 'admin' ? req.user.sub : undefined);
  }

  @UseGuards(JwtAuthGuard)
  @Delete(':id')
  async remove(@Param('id') id: string, @Req() req: { user?: { sub?: string; role?: string } }) {
    return this.leasesService.remove(id, req.user?.role === 'admin' ? req.user.sub : undefined);
  }
}
