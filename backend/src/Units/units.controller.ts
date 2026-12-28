
// हा NestJS Controller आहे:
// API routes हाताळतो आणि UnitsService ला call करतो.

import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Patch,
  Delete,
} from '@nestjs/common';

import { CurrentOrganizationId } from '../tenants/current-organization-id.decorator.js';

import { AssignUnitDto } from './dto/assign-unit.dto.js';
import { SyncUnitsDto, UnitItemDto } from './dto/sync-units.dto.js';

import { UnitsService } from './units.service.js';

@Controller('properties/:propertyId/units')
export class UnitsController {
  constructor(
    private readonly unitsService: UnitsService,
  ) {}

  // GET /trishul/properties/:propertyId/units
  @Get()
  list(
    @CurrentOrganizationId() organizationId: string,
    @Param('propertyId') propertyId: string,
  ) {
    return this.unitsService.listForProperty(
      organizationId,
      propertyId,
    );
  }

  // PUT /trishul/properties/:propertyId/units
  @Put()
  sync(
    @CurrentOrganizationId() organizationId: string,
    @Param('propertyId') propertyId: string,
    @Body() dto: SyncUnitsDto,
  ) {
    return this.unitsService.syncForProperty(
      organizationId,
      propertyId,
      dto.units,
    );
  }

  // POST /trishul/properties/:propertyId/units/A-101/assign
  @Post(':unitNumber/assign')
  @HttpCode(200)
  assign(
    @CurrentOrganizationId() organizationId: string,
    @Param('propertyId') propertyId: string,
    @Param('unitNumber') unitNumber: string,
    @Body() dto: AssignUnitDto,
  ) {
    return this.unitsService.assign(
      organizationId,
      propertyId,
      unitNumber,
      dto.tenantId,
    );
  }

  // POST /trishul/properties/:propertyId/units/A-101/release
  @Post(':unitNumber/release')
  @HttpCode(200)
  release(
    @CurrentOrganizationId() organizationId: string,
    @Param('propertyId') propertyId: string,
    @Param('unitNumber') unitNumber: string,
    @Body() dto: AssignUnitDto,
  ) {
    return this.unitsService.release(
      organizationId,
      propertyId,
      unitNumber,
      dto.tenantId,
    );
  }

  // GET /trishul/properties/:propertyId/units/:unitNumber
  @Get(':unitNumber')
  findOne(
    @CurrentOrganizationId() organizationId: string,
    @Param('propertyId') propertyId: string,
    @Param('unitNumber') unitNumber: string,
  ) {
    return this.unitsService.findOne(
      organizationId,
      propertyId,
      unitNumber,
    );
  }

  // POST /trishul/properties/:propertyId/units
  @Post()
  createOne(
    @CurrentOrganizationId() organizationId: string,
    @Param('propertyId') propertyId: string,
    @Body() dto: UnitItemDto,
  ) {
    return this.unitsService.createOne(
      organizationId,
      propertyId,
      dto,
    );
  }

  // PATCH /trishul/properties/:propertyId/units/:unitNumber
  @Patch(':unitNumber')
  updateOne(
    @CurrentOrganizationId() organizationId: string,
    @Param('propertyId') propertyId: string,
    @Param('unitNumber') unitNumber: string,
    @Body() dto: Partial<UnitItemDto>,
  ) {
    return this.unitsService.updateOne(
      organizationId,
      propertyId,
      unitNumber,
      dto,
    );
  }

  // DELETE /trishul/properties/:propertyId/units/:unitNumber
  // Soft Delete
  @Delete(':unitNumber')
  removeOne(
    @CurrentOrganizationId() organizationId: string,
    @Param('propertyId') propertyId: string,
    @Param('unitNumber') unitNumber: string,
  ) {
    return this.unitsService.removeOne(
      organizationId,
      propertyId,
      unitNumber,
    );
  }
}
