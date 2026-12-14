// हा NestJS Controller आहे: API routes (@Get, @Post, @Patch, @Delete) हाताळतो आणि Service ला कॉल करतो.
import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Put,
  Param,
  Delete,
  HttpCode,
  HttpStatus,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { PropertiesService } from './properties.service.js';
import { CreatePropertyDto } from './dto/create-property.dto.js';
import { UpdatePropertyDto } from './dto/update-property.dto.js';

@Controller('properties')
export class PropertiesController {
  constructor(
    private readonly propertiesService: PropertiesService,
    private readonly jwtService: JwtService,
  ) {}

  // 1. सर्व Properties मिळवणे: GET /trishul/properties
  @Get()
  async findAll(@Req() req: { headers?: { authorization?: string } }) {
    let ownerId: string | undefined;
    const auth = req.headers?.authorization;
    if (auth?.startsWith('Bearer ')) {
      try {
        const payload = await this.jwtService.verifyAsync<{ sub?: string; role?: string }>(auth.slice(7));
        if (payload.role === 'admin' && payload.sub) {
          ownerId = payload.sub;
        }
      } catch {
        // ignore invalid/expired token on public read
      }
    }
    return this.propertiesService.findAll(ownerId);
  }

  // 2. Demo data database मध्ये seed करणे: POST /trishul/properties/seed
  @Post('seed')
  @HttpCode(HttpStatus.OK)
  async seed() {
    return this.propertiesService.seedDefaults();
  }

  // 3. विशिष्ट Property शोधणे: GET /trishul/properties/:id
  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.propertiesService.findOne(id);
  }

  // 4. नवीन Property तयार करणे: POST /trishul/properties
  @UseGuards(JwtAuthGuard)
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(
    @Body() createPropertyDto: CreatePropertyDto,
    @Req() req: { user?: { sub?: string } },
  ) {
    return this.propertiesService.create({
      ...createPropertyDto,
      ...(req.user?.sub ? { ownerId: req.user.sub } : {}),
    } as CreatePropertyDto);
  }

  // 5. Property अपडेट करणे: PUT किंवा PATCH /trishul/properties/:id
  @Put(':id')
  async updatePut(
    @Param('id') id: string,
    @Body() updatePropertyDto: UpdatePropertyDto,
  ) {
    return this.propertiesService.update(id, updatePropertyDto);
  }

  @Patch(':id')
  async updatePatch(
    @Param('id') id: string,
    @Body() updatePropertyDto: UpdatePropertyDto,
  ) {
    return this.propertiesService.update(id, updatePropertyDto);
  }

  // 6. Property हटवणे: DELETE /trishul/properties/:id
  @Delete(':id')
  async remove(@Param('id') id: string) {
    return this.propertiesService.remove(id);
  }
}
