// ही NestJS Service फाइल आहे: मुख्य Business Logic आणि MongoDB (Mongoose) सोबत डेटा व्यवहार येथे होतात.
import {
    Injectable,
    ConflictException,
    NotFoundException,
} from '@nestjs/common';

import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import * as bcrypt from 'bcrypt';

import {
    User,
    UserDocument,
} from './schemas/user.schema.js';

import { CreateUserDto } from './dto/create-user.dto.js';

@Injectable()
export class UsersService {
    constructor(
        // MongoDB मधील User Model inject करणे
        @InjectModel(User.name)
        private readonly userModel: Model<UserDocument>,
    ) { }

    // नवीन Tenant तयार करणे
    async create(createUserDto: CreateUserDto) {
        // 1. Email आधीपासून आहे का तपासणे
        const existingUser = await this.userModel
            .findOne({ email: createUserDto.email })
            .exec();

        if (existingUser) {
            throw new ConflictException('Email already exists');
        }

        // 2. Password Hash करणे
        const hashedPassword = await bcrypt.hash(
            createUserDto.password,
            12,
        );

        // 3. नवीन User तयार करणे
        const newUser = new this.userModel({
            name: createUserDto.name,
            email: createUserDto.email,
            password: hashedPassword,

            // Public registration मधून फक्त Tenant तयार होईल
            role: 'tenant',

            // Tenant ला Organization पुढील invitation/assignment मधून जोडू
            organizationId: null,

            isActive: true,
        });

        // 4. MongoDB मध्ये Save करणे
        const savedUser = await newUser.save();

        // MongoDB मधून आलेला User object
        const userResponse = savedUser.toObject();

        // Password response मधून exclude करणे
        Reflect.deleteProperty(userResponse, 'password');

        return {
            message: 'Tenant registered successfully',
            user: userResponse,
        };
    }

    async findAllAdmins() {
        return this.userModel
            .find({ role: 'admin' })
            .sort({ createdAt: -1 })
            .lean()
            .exec();
    }

    async createAdmin(body: { name: string; email: string; password: string }) {
        const email = body.email.toLowerCase().trim();
        const existingUser = await this.userModel.findOne({ email }).exec();
        if (existingUser) {
            throw new ConflictException('Email already exists');
        }

        const hashedPassword = await bcrypt.hash(body.password, 12);
        const newAdmin = await this.userModel.create({
            name: body.name.trim(),
            email,
            password: hashedPassword,
            role: 'admin',
            organizationId: null,
            isActive: true,
        });

        const adminResponse = newAdmin.toObject();
        Reflect.deleteProperty(adminResponse, 'password');
        return {
            message: 'Admin created successfully',
            admin: adminResponse,
        };
    }

    async toggleAdminStatus(id: string, isActive: boolean) {
        const updated = await this.userModel
            .findOneAndUpdate(
                { _id: id, role: 'admin' },
                { $set: { isActive } },
                { new: true },
            )
            .lean()
            .exec();

        if (!updated) {
            throw new NotFoundException('Admin not found');
        }
        return updated;
    }

    async removeAdmin(id: string) {
        const deleted = await this.userModel
            .findOneAndDelete({ _id: id, role: 'admin' })
            .exec();
        if (!deleted) {
            throw new NotFoundException('Admin not found');
        }
        return { message: 'Admin removed successfully' };
    }
}