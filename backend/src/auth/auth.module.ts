// हा NestJS Module आहे: Controller, Service आणि Database Schema यांना एकत्र जोडतो.

import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';

import { User, UserSchema } from '../users/schemas/user.schema.js';
import {
  Organization,
  OrganizationSchema,
} from '../organizations/schemas/organization.schema.js';
import { Tenant, TenantSchema } from '../tenants/schemas/tenant.schema.js';
import { Property, PropertySchema } from '../properties/schemas/property.schema.js';
import { AuthService } from './auth.service.js';
import { AuthController } from './auth.controller.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      {
        name: User.name,
        schema: UserSchema,
      },
      {
        name: Organization.name,
        schema: OrganizationSchema,
      },
      {
        name: Tenant.name,
        schema: TenantSchema,
      },
      {
        name: Property.name,
        schema: PropertySchema,
      },
    ]),

    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        secret: configService.get<string>('JWT_SECRET'),
        signOptions: {
          expiresIn: '1d',
        },
      }),
    }),
  ],

  controllers: [AuthController],
  providers: [AuthService, JwtAuthGuard],
  exports: [AuthService, JwtModule, JwtAuthGuard],
})
export class AuthModule { }
