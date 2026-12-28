
// हा NestJS Service आहे: मुख्य Business Logic आणि MongoDB (Mongoose)
// सोबत डेटा व्यवहार येथे हाताळले जातात.

import {
    Injectable,
    ConflictException,
    NotFoundException,
    BadRequestException,
} from '@nestjs/common';

import { InjectModel } from '@nestjs/mongoose';
import {
    Model,
    Types,
    isValidObjectId,
} from 'mongoose';

import * as bcrypt from 'bcrypt';

import {
    User,
    UserDocument,
    USER_PERMISSIONS,
} from './schemas/user.schema.js';

import { CreateUserDto } from './dto/create-user.dto.js';

import {
    Organization,
    OrganizationDocument,
} from '../organizations/schemas/organization.schema.js';

@Injectable()
export class UsersService {
    constructor(
        // MongoDB User Model
        @InjectModel(User.name)
        private readonly userModel: Model<UserDocument>,

        // MongoDB Organization Model
        @InjectModel(Organization.name)
        private readonly organizationModel: Model<OrganizationDocument>,
    ) { }

    // ==========================================
    // HELPER: EMAIL NORMALIZATION
    // ==========================================

    private normalizeEmail(email: string): string {
        return email.trim().toLowerCase();
    }

    // ==========================================
    // HELPER: MONGODB OBJECT ID VALIDATION
    // ==========================================

    private validateId(id: string): void {
        if (!isValidObjectId(id)) {
            throw new BadRequestException('Invalid MongoDB ID');
        }
    }

    // ==========================================
    // 1. CREATE TENANT
    // POST /trishul/users
    // ==========================================

    async create(createUserDto: CreateUserDto) {
        const email = this.normalizeEmail(createUserDto.email);

        // Email आधीपासून अस्तित्वात आहे का?
        const existingUser = await this.userModel
            .findOne({ email })
            .exec();

        if (existingUser) {
            throw new ConflictException('Email already exists');
        }

        // Password Hash करणे
        const hashedPassword = await bcrypt.hash(
            createUserDto.password,
            12,
        );

        // नवीन Tenant तयार करणे
        const newUser = await this.userModel.create({
            name: createUserDto.name.trim(),
            email,
            password: hashedPassword,
            role: 'tenant',
            organizationId: null,
            isActive: true,
        });

        // Password response मधून काढणे
        const userResponse = newUser.toObject();

        Reflect.deleteProperty(userResponse, 'password');

        return {
            message: 'Tenant registered successfully',
            user: userResponse,
        };
    }

    // ==========================================
    // 2. FIND ALL ADMINS
    // GET /trishul/users/admins
    // ==========================================

    async findAllAdmins() {
        return this.userModel
            .find({ role: 'admin' })
            .select('-password')
            .sort({ createdAt: -1 })
            .lean()
            .exec();
    }

    // ==========================================
    // 3. CREATE ADMIN + ORGANIZATION
    // POST /trishul/users/admins
    // ==========================================

    async createAdmin(
        body: {
            name: string;
            email: string;
            password: string;
            permissions?: string[];
        },
    ) {
        const name = body.name.trim();
        const email = this.normalizeEmail(body.email);

        // Duplicate Email तपासणे
        const existingUser = await this.userModel
            .findOne({ email })
            .exec();

        if (existingUser) {
            throw new ConflictException('Email already exists');
        }

        // Password Hash करणे
        const hashedPassword = await bcrypt.hash(
            body.password,
            12,
        );

        // Unique Admin आणि Organization IDs
        const adminId = new Types.ObjectId();
        const organizationId = new Types.ObjectId();

        // Organization Slug तयार करणे
        const baseSlug =
            name
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, '-')
                .replace(/^-|-$/g, '')
                .slice(0, 40) || 'rental';

        let slug = baseSlug;
        let suffix = 1;

        while (
            await this.organizationModel.exists({ slug })
        ) {
            suffix++;
            slug = `${baseSlug}-${suffix}`;
        }

        // Organization तयार करणे
        await this.organizationModel.create({
            _id: organizationId,
            name: `${name} Organization`,
            slug,
            email,
            ownerId: adminId,
            isActive: true,
        });

        try {
            // Admin तयार करणे
            const newAdmin = await this.userModel.create({
                _id: adminId,
                name,
                email,
                password: hashedPassword,
                role: 'admin',
                organizationId,

                // Permissions
                permissions: Array.isArray(body.permissions)
                    ? body.permissions
                    : [...USER_PERMISSIONS],

                isActive: true,
            });

            // Password remove करणे
            const adminResponse = newAdmin.toObject();

            Reflect.deleteProperty(adminResponse, 'password');

            return {
                message: 'Admin created successfully',
                admin: adminResponse,
            };

        } catch (error) {
            // Admin creation fail झाल्यास तयार केलेली
            // Organization delete करून orphan record टाळणे.
            await this.organizationModel
                .deleteOne({ _id: organizationId })
                .exec();

            throw error;
        }
    }

    // ==========================================
    // 4. UPDATE ADMIN
    // PATCH /trishul/users/admins/:id
    // ==========================================

    async updateAdmin(
        id: string,
        body: {
            name?: string;
            email?: string;
            isActive?: boolean;
            permissions?: string[];
        },
    ) {
        // MongoDB ID तपासणे
        this.validateId(id);

        const updateData: Record<string, unknown> = {};

        // Name update
        if (body.name !== undefined) {
            const name = body.name.trim();

            if (!name) {
                throw new BadRequestException(
                    'Name cannot be empty',
                );
            }

            updateData.name = name;
        }

        // Email update
        if (body.email !== undefined) {
            const email = this.normalizeEmail(body.email);

            if (!email) {
                throw new BadRequestException(
                    'Email cannot be empty',
                );
            }

            // दुसरा User हा Email वापरत आहे का?
            const existingUser = await this.userModel
                .findOne({
                    email,
                    _id: { $ne: id },
                })
                .exec();

            if (existingUser) {
                throw new ConflictException(
                    'Email already exists',
                );
            }

            updateData.email = email;
        }

        // Active Status
        if (body.isActive !== undefined) {
            updateData.isActive = body.isActive;
        }

        // Permissions
        if (body.permissions !== undefined) {
            if (!Array.isArray(body.permissions)) {
                throw new BadRequestException(
                    'Invalid permissions',
                );
            }

            updateData.permissions = body.permissions;
        }

        // Empty update रोखणे
        if (Object.keys(updateData).length === 0) {
            throw new BadRequestException(
                'No update data provided',
            );
        }

        const updated = await this.userModel
            .findOneAndUpdate(
                {
                    _id: id,
                    role: 'admin',
                },
                {
                    $set: updateData,
                },
                {
                    returnDocument: 'after',
                    runValidators: true,
                },
            )
            .select('-password')
            .lean()
            .exec();

        if (!updated) {
            throw new NotFoundException('Admin not found');
        }

        return {
            message: 'Admin updated successfully',
            admin: updated,
        };
    }

    // ==========================================
    // 5. TOGGLE ADMIN STATUS
    // PATCH /trishul/users/admins/:id/status
    // ==========================================

    async toggleAdminStatus(
        id: string,
        isActive: boolean,
    ) {
        this.validateId(id);

        if (typeof isActive !== 'boolean') {
            throw new BadRequestException(
                'isActive must be a boolean',
            );
        }

        const updated = await this.userModel
            .findOneAndUpdate(
                {
                    _id: id,
                    role: 'admin',
                },
                {
                    $set: { isActive },
                },
                {
                    returnDocument: 'after',
                    runValidators: true,
                },
            )
            .select('-password')
            .lean()
            .exec();

        if (!updated) {
            throw new NotFoundException('Admin not found');
        }

        return {
            message: isActive
                ? 'Admin activated successfully'
                : 'Admin deactivated successfully',
            admin: updated,
        };
    }

    // ==========================================
    // 6. REMOVE ADMIN
    // DELETE /trishul/users/admins/:id
    // ==========================================

    async removeAdmin(id: string) {
        this.validateId(id);

        const deleted = await this.userModel
            .findOneAndDelete({
                _id: id,
                role: 'admin',
            })
            .exec();

        if (!deleted) {
            throw new NotFoundException('Admin not found');
        }

        // Organization लगेच delete करत नाही.
        // कारण त्याच्याशी Properties, Tenants,
        // Leases आणि इतर records जोडलेले असू शकतात.

        return {
            message: 'Admin removed successfully',
        };
    }

    // ==========================================
    // 7. UPDATE OWN PROFILE
    // PATCH /trishul/users/me
    // ==========================================

    async updateProfile(
        userId: string,
        body: {
            name?: string;
            email?: string;
        },
    ) {
        this.validateId(userId);

        const updateData: Record<string, unknown> = {};

        // Name update
        if (body.name !== undefined) {
            const name = body.name.trim();

            if (!name) {
                throw new BadRequestException(
                    'Name cannot be empty',
                );
            }

            updateData.name = name;
        }

        // Email update
        if (body.email !== undefined) {
            const email = this.normalizeEmail(body.email);

            if (!email) {
                throw new BadRequestException(
                    'Email cannot be empty',
                );
            }

            const existingUser = await this.userModel
                .findOne({
                    email,
                    _id: { $ne: userId },
                })
                .exec();

            if (existingUser) {
                throw new ConflictException(
                    'Email already exists',
                );
            }

            updateData.email = email;
        }

        if (Object.keys(updateData).length === 0) {
            throw new BadRequestException(
                'No update data provided',
            );
        }

        const updated = await this.userModel
            .findByIdAndUpdate(
                userId,
                {
                    $set: updateData,
                },
                {
                    returnDocument: 'after',
                    runValidators: true,
                },
            )
            .select('-password')
            .lean()
            .exec();

        if (!updated) {
            throw new NotFoundException('User not found');
        }

        return {
            message: 'Profile updated successfully',
            user: updated,
        };
    }
}
