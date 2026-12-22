// हा NestJS Module आहे: Controller, Service आणि Database Schema यांना एकत्र जोडतो.
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { User, UserSchema } from './schemas/user.schema.js';
import { UsersController } from './users.controller.js';
import { UsersService } from './users.service.js';
import {
  Organization,
  OrganizationSchema,
} from '../organizations/schemas/organization.schema.js';
import { AuthModule } from '../auth/auth.module.js';

@Module({
  imports: [
    AuthModule,
    // MongoDB मध्ये User Schema register करणे
    MongooseModule.forFeature([
      {
        name: User.name,
        schema: UserSchema,
      },
      {
        name: Organization.name,
        schema: OrganizationSchema,
      },
    ]),
  ],

  // REST API Controller register करणे
  controllers: [UsersController],

  // Business Logic Service register करणे
  providers: [UsersService],

  // दुसऱ्या Modules मध्ये User Model आणि Service वापरण्यासाठी
  exports: [MongooseModule, UsersService],
})
export class UsersModule { }