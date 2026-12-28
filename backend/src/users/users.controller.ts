// हा NestJS Controller आहे: API routes (@Get, @Post, @Patch, @Delete) हाताळतो आणि Service ला कॉल करतो.
import {
    Controller,
    Get,
    Post,
    Patch,
    Delete,
    Body,
    Param,
    Req,
    ForbiddenException,
    UnauthorizedException,
    UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';

import { UsersService } from './users.service.js';
import { CreateUserDto } from './dto/create-user.dto.js';

type AuthRequest = {
    user?: {
        sub?: string;
        role?: string;
    };
};

@Controller('users')
export class UsersController {
    constructor(
        private readonly usersService: UsersService,
    ) { }

    private ensureSuperAdmin(req?: AuthRequest) {
        if (req?.user?.role !== 'superadmin') {
            throw new ForbiddenException('Only Super Admin has access to manage admins');
        }
    }

    // POST API - नवीन Tenant Registration
    @Post()
    async create(@Body() createUserDto: CreateUserDto) {
        return await this.usersService.create(createUserDto);
    }

    // PATCH /trishul/users/me - Admin / User स्वतःची माहिती बदलू शकतो (फक्त name आणि email)
    @UseGuards(JwtAuthGuard)
    @Patch('me')
    async updateMe(
        @Req() req: AuthRequest,
        @Body() body: { name?: string; email?: string },
    ) {
        const userId = req?.user?.sub;
        if (!userId) {
            throw new UnauthorizedException('User not authenticated');
        }
        return await this.usersService.updateProfile(userId, {
            name: body.name,
            email: body.email,
        });
    }

    // Superadmin: List all admins
    @UseGuards(JwtAuthGuard)
    @Get('admins')
    async findAllAdmins(@Req() req?: AuthRequest) {
        this.ensureSuperAdmin(req);
        return await this.usersService.findAllAdmins();
    }

    // Superadmin: Add a new admin
    @UseGuards(JwtAuthGuard)
    @Post('admins')
    async createAdmin(
        @Req() req: AuthRequest,
        @Body()
        body: {
            name: string;
            email: string;
            password: string;
            permissions?: string[];
        },
    ) {
        this.ensureSuperAdmin(req);
        return await this.usersService.createAdmin(body);
    }

    // Superadmin: Edit admin info & permissions
    @UseGuards(JwtAuthGuard)
    @Patch('admins/:id')
    async updateAdmin(
        @Req() req: AuthRequest,
        @Param('id') id: string,
        @Body()
        body: {
            name?: string;
            email?: string;
            isActive?: boolean;
            permissions?: string[];
        },
    ) {
        this.ensureSuperAdmin(req);
        return await this.usersService.updateAdmin(id, body);
    }

    // Superadmin: Toggle admin active status
    @UseGuards(JwtAuthGuard)
    @Patch('admins/:id/status')
    async toggleAdminStatus(
        @Req() req: AuthRequest,
        @Param('id') id: string,
        @Body() body: { isActive: boolean },
    ) {
        this.ensureSuperAdmin(req);
        return await this.usersService.toggleAdminStatus(id, body.isActive);
    }

    // Superadmin: Delete an admin
    @UseGuards(JwtAuthGuard)
    @Delete('admins/:id')
    async removeAdmin(@Req() req: AuthRequest, @Param('id') id: string) {
        this.ensureSuperAdmin(req);
        return await this.usersService.removeAdmin(id);
    }
}
