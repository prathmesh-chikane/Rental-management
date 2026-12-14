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
import { DocumentsService } from './documents.service.js';
import {
  CreateDocumentDto,
  createDocumentSchema,
  UpdateDocumentDto,
  updateDocumentSchema,
} from './dto/create-document.dto.js';

@Controller('documents')
export class DocumentsController {
  constructor(private readonly documentsService: DocumentsService) {}

  @Get()
  async findAll() {
    return this.documentsService.findAll();
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.documentsService.findOne(id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() body: unknown) {
    const result = createDocumentSchema.safeParse(body);
    if (!result.success) {
      throw new BadRequestException({
        message: 'Validation failed',
        errors: result.error.issues,
      });
    }
    return this.documentsService.create(result.data as CreateDocumentDto);
  }

  @Patch(':id')
  async update(@Param('id') id: string, @Body() body: unknown) {
    const result = updateDocumentSchema.safeParse(body);
    if (!result.success) {
      throw new BadRequestException({
        message: 'Validation failed',
        errors: result.error.issues,
      });
    }
    return this.documentsService.update(id, result.data as UpdateDocumentDto);
  }

  @Delete(':id')
  async remove(@Param('id') id: string) {
    return this.documentsService.remove(id);
  }
}
