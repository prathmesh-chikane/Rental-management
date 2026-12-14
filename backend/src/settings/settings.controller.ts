// हा NestJS Controller आहे: API routes (@Get, @Post, @Patch, @Delete) हाताळतो आणि Service ला कॉल करतो.
import { Body, Controller, Get, Patch, Post } from '@nestjs/common';
import { SettingsService } from './settings.service.js';

@Controller('settings')
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) { }

  @Get()
  getSettings() {
    return this.settingsService.getSettings();
  }

  @Post()
  createSettings(@Body() body: Record<string, unknown>) {
    return this.settingsService.createOrReplace(body);
  }

  @Patch()
  updateSettings(@Body() body: Record<string, unknown>) {
    return this.settingsService.updateSection(body);
  }
}