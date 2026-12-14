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
} from '@nestjs/common';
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

  @Get()
  async findAll() {
    return this.leasesService.findAll();
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.leasesService.findOne(id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() createLeaseDto: CreateLeaseDto) {
    return this.leasesService.create(createLeaseDto);
  }

  @Put(':id')
  async update(
    @Param('id') id: string,
    @Body() updateLeaseDto: UpdateLeaseDto,
  ) {
    return this.leasesService.update(id, updateLeaseDto);
  }

  @Delete(':id')
  async remove(@Param('id') id: string) {
    return this.leasesService.remove(id);
  }
}
