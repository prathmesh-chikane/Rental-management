// हा NestJS Controller आहे: API routes (@Get, @Post, @Patch, @Delete) हाताळतो आणि Service ला कॉल करतो.
import { Body, Controller, Post, Patch } from '@nestjs/common';

import { AuthService } from './auth.service.js';
import { LoginDto } from './dto/login.dto.js';
// import { RegisterAdminDto } from './dto/register-admin.dto.js';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  async login(@Body() loginDto: LoginDto) {
    return this.authService.login(loginDto);
  }

  @Post('register-tenant')
  async registerTenant(
    @Body()
    body: {
      name: string;
      email: string;
      password: string;
      phone: string;
      propertyName?: string;
      propertyId?: string;
      unit?: string;
      wing?: string;
      aadhaarNumber?: string;
      emergencyContact?: string;
      notes?: string;
    },
  ) {
    return this.authService.registerTenant(body);
  }
  @Patch('profile')
  async updateProfile(
    @Body() body: { userId: string; name?: string; email?: string },
  ) {
    return this.authService.updateProfile(body);
  }

  @Post('change-password')
  async changePassword(
    @Body()
    body: {
      userId?: string;
      email?: string;
      currentPassword: string;
      newPassword: string;
    },
  ) {
    return this.authService.changePassword(body);
  }
}
