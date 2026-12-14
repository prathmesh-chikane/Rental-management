// हा NestJS Controller आहे: API routes (@Get, @Post, @Patch, @Delete) हाताळतो आणि Service ला कॉल करतो.
import { Controller, Get, Post, Patch, Delete, Body, Param } from '@nestjs/common';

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
    @Get('admins')
    async findAllAdmins() {
        return await this.usersService.findAllAdmins();
    }

    // Superadmin: Add a new admin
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