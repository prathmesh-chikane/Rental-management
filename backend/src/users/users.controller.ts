// हा NestJS Controller आहे: API routes (@Get, @Post, @Patch, @Delete) हाताळतो आणि Service ला कॉल करतो.
import { Controller, Get, Post, Patch, Delete, Body, Param, Req, ForbiddenException, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';

import { UsersService } from './users.service.js';
import { CreateUserDto } from './dto/create-user.dto.js';

@Controller('users')
export class UsersController {
    constructor(
        private readonly usersService: UsersService,
    ) { }

    // POST API - नवीन Tenant Registration
    @Post()
    async create(@Body() createUserDto: CreateUserDto) {
        return await this.usersService.create(createUserDto);
    }

    // Superadmin: List all admins
    @UseGuards(JwtAuthGuard)
    @Get('admins')
    async findAllAdmins(@Req() req?: { user?: { role?: string } }) {
        if (req?.user?.role !== 'superadmin') {
            throw new ForbiddenException('access only superadmin to add admin');
        }
        return await this.usersService.findAllAdmins();
    }

    // Superadmin: Add a new admin
    @UseGuards(JwtAuthGuard)
    @Post('admins')
    async createAdmin(@Body() body: { name: string; email: string; password: string }) {
        return await this.usersService.createAdmin(body);
    }

    // Superadmin: Toggle admin active status
    @Patch('admins/:id/status')
    async toggleAdminStatus(
        @Param('id') id: string,
        @Body() body: { isActive: boolean },
    ) {
        return await this.usersService.toggleAdminStatus(id, body.isActive);
    }

    // Superadmin: Delete an admin
    @Delete('admins/:id')
    async removeAdmin(@Param('id') id: string) {
        return await this.usersService.removeAdmin(id);
    }
}