// ही NestJS Service फाइल आहे: मुख्य Business Logic आणि MongoDB (Mongoose) सोबत डेटा व्यवहार येथे होतात.
import {
  BadRequestException,
  Injectable,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';

import { InjectModel } from '@nestjs/mongoose';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Model, Types } from 'mongoose';
import * as bcrypt from 'bcrypt';

import { User, UserDocument } from '../users/schemas/user.schema.js';
import {
  Organization,
  OrganizationDocument,
} from '../organizations/schemas/organization.schema.js';
import { Tenant, TenantDocument } from '../tenants/schemas/tenant.schema.js';
import { Property, PropertyDocument } from '../properties/schemas/property.schema.js';

import { LoginDto } from './dto/login.dto.js';
import { RegisterAdminDto } from './dto/register-admin.dto.js';
import { timingSafeEqual } from 'node:crypto';

@Injectable()
export class AuthService {
  constructor(
    @InjectModel(User.name)
    private readonly userModel: Model<UserDocument>,

    @InjectModel(Organization.name)
    private readonly organizationModel: Model<OrganizationDocument>,

    @InjectModel(Tenant.name)
    private readonly tenantModel: Model<TenantDocument>,
    @InjectModel(Property.name)
    private readonly propertyModel: Model<PropertyDocument>,

    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) { }

  async registerAdmin(
    registerAdminDto: RegisterAdminDto,
    registrationCode?: string,
  ) {
    const configuredCode = this.configService.get<string>(
      'ADMIN_REGISTRATION_CODE',
    );
    if (!configuredCode) {
      throw new ServiceUnavailableException(
        'Admin registration is not configured',
      );
    }

    if (
      !registrationCode ||
      !this.matchesRegistrationCode(registrationCode, configuredCode)
    ) {
      throw new ForbiddenException('Invalid admin registration code');
    }

    const email = registerAdminDto.email.toLowerCase().trim();
    const organizationEmail = registerAdminDto.organizationEmail
      .toLowerCase()
      .trim();
    const organizationSlug = registerAdminDto.organizationSlug
      .toLowerCase()
      .trim();

    const [existingUser, existingOrganization] = await Promise.all([
      this.userModel.findOne({ email }).exec(),
      this.organizationModel.findOne({ slug: organizationSlug }).exec(),
    ]);

    if (existingUser) {
      throw new ConflictException('Email already exists');
    }
    if (existingOrganization) {
      throw new ConflictException('Organization slug already exists');
    }

    const adminId = new Types.ObjectId();
    const organizationId = new Types.ObjectId();
    const hashedPassword = await bcrypt.hash(registerAdminDto.password, 12);

    let organization: OrganizationDocument;
    try {
      organization = await this.organizationModel.create({
        _id: organizationId,
        name: registerAdminDto.organizationName,
        slug: organizationSlug,
        email: organizationEmail,
        phone: registerAdminDto.organizationPhone?.trim() || null,
        address: registerAdminDto.organizationAddress?.trim() || null,
        ownerId: adminId,
        isActive: true,
      });
    } catch (error) {
      if (this.isDuplicateKeyError(error)) {
        throw new ConflictException('Organization slug already exists');
      }
      throw error;
    }

    let admin: UserDocument;
    try {
      admin = await this.userModel.create({
        _id: adminId,
        name: registerAdminDto.name,
        email,
        password: hashedPassword,
        role: 'admin',
        organizationId,
        isActive: true,
      });
    } catch (error) {
      await this.organizationModel.deleteOne({ _id: organization._id }).exec();
      if (this.isDuplicateKeyError(error)) {
        throw new ConflictException(
          'Email or organization slug already exists',
        );
      }
      throw error;
    }

    return {
      success: true,
      message: 'Admin registered successfully',
      admin: {
        id: admin._id,
        name: admin.name,
        email: admin.email,
        role: admin.role,
        organizationId: admin.organizationId,
      },
      organization: {
        id: organization._id,
        name: organization.name,
        slug: organization.slug,
        email: organization.email,
      },
    };
  }

  private matchesRegistrationCode(
    providedCode: string,
    configuredCode: string,
  ) {
    const provided = Buffer.from(providedCode);
    const configured = Buffer.from(configuredCode);
    return (
      provided.length === configured.length &&
      timingSafeEqual(provided, configured)
    );
  }

  private isDuplicateKeyError(error: unknown): boolean {
    return (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 11000
    );
  }

  async login(loginDto: LoginDto) {
    // 1. Email वरून User शोधणे
    const user = await this.userModel
      .findOne({
        email: loginDto.email.toLowerCase().trim(),
      })
      .select('+password')
      .exec();

    // 2. User अस्तित्वात आहे का?
    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }

    // 3. Account Active आहे का?
    if (!user.isActive) {
      throw new UnauthorizedException('Your account is inactive');
    }

    // 4. Password verify करणे
    const isPasswordValid = await bcrypt.compare(
      loginDto.password,
      user.password,
    );

    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    if (
      (user.role === 'admin' || user.role === 'staff') &&
      !user.organizationId
    ) {
      let organization = await this.organizationModel
        .findOne({ ownerId: user._id })
        .exec();

      if (!organization) {
        const property = await this.propertyModel
          .findOne({ ownerId: user._id.toString() })
          .exec();

        const baseSlug = (
          property?.name ||
          user.name ||
          'rental'
        )
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '')
          .slice(0, 40) || 'rental';
        let slug = baseSlug;
        let suffix = 1;

        while (await this.organizationModel.exists({ slug })) {
          suffix += 1;
          slug = `${baseSlug}-${suffix}`;
        }

        organization = await this.organizationModel.create({
          name: property?.name
            ? `${property.name} Organization`
            : `${user.name}'s Organization`,
          slug,
          email: user.email,
          ownerId: user._id,
          isActive: true,
        });
      }

      user.organizationId = organization._id;
      await user.save();
    }

    // 5. JWT Payload तयार करणे
    const payload = {
      sub: user._id.toString(),
      email: user.email,
      role: user.role,
      organizationId: user.organizationId?.toString() ?? null,
    };

    // 6. JWT Token तयार करणे
    const accessToken = await this.jwtService.signAsync(payload);

    // 7. Safe response
    return {
      success: true,
      message: 'Login successful',
      accessToken,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        organizationId: user.organizationId,
        permissions: user.permissions,
      },
    };
  }

  async updateProfile(body: { userId: string; name?: string; email?: string }) {
    if (!body.userId || !Types.ObjectId.isValid(body.userId)) {
      throw new BadRequestException('Valid userId is required');
    }

    const updateData: Record<string, string> = {};
    if (body.name?.trim()) updateData.name = body.name.trim();
    if (body.email?.trim()) updateData.email = body.email.trim().toLowerCase();

    const updated = await this.userModel
      .findByIdAndUpdate(body.userId, updateData, { returnDocument: 'after' })
      .exec();

    if (!updated) {
      throw new NotFoundException('User not found');
    }

    return {
      success: true,
      user: {
        id: updated._id,
        name: updated.name,
        email: updated.email,
        role: updated.role,
        organizationId: updated.organizationId,
      },
    };
  }

  async changePassword(body: {
    userId?: string;
    email?: string;
    currentPassword: string;
    newPassword: string;
  }) {
    const query =
      body.userId && Types.ObjectId.isValid(body.userId)
        ? { _id: body.userId }
        : body.email
          ? { email: body.email.trim().toLowerCase() }
          : null;

    if (!query) {
      throw new BadRequestException('userId or email is required');
    }

    const user = await this.userModel.findOne(query).select('+password').exec();
    if (!user) {
      throw new NotFoundException('User not found');
    }

    const matches = await bcrypt.compare(body.currentPassword, user.password);
    if (!matches) {
      throw new BadRequestException('Current password is incorrect');
    }

    user.password = await bcrypt.hash(body.newPassword, 10);
    await user.save();

    return { success: true, message: 'Password updated successfully' };
  }

  async registerTenant(body: {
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
  }) {
    const email = body.email.toLowerCase().trim();
    const existingUser = await this.userModel.findOne({ email }).exec();
    if (existingUser) {
      throw new ConflictException('Email already exists');
    }

    const hashedPassword = await bcrypt.hash(body.password, 12);
    const user = await this.userModel.create({
      name: body.name.trim(),
      email,
      password: hashedPassword,
      role: 'tenant',
      organizationId: null,
      isActive: false, // Pending admin approval
    });

    const propName = body.propertyName?.trim() || '';
    const matches = body.propertyId
      ? [await this.propertyModel.findById(body.propertyId).exec()].filter(Boolean)
      : await this.propertyModel.find({ name: propName }).limit(2).exec();
    if (matches.length !== 1 || !matches[0]?.ownerId) {
      throw new BadRequestException(
        matches.length > 1
          ? 'This property name is shared by multiple admins. Select the exact property and try again.'
          : 'Select a valid property to send your request to its admin.',
      );
    }
    const matchedProp = matches[0];
    const ownerId = matchedProp.ownerId;

    const tenant = await this.tenantModel.create({
      name: body.name.trim(),
      email,
      phone: body.phone.trim(),
      emergencyContact: body.emergencyContact?.trim() || '',
      propertyName: matchedProp.name,
      unit: body.unit?.trim() || 'Flat 101',
      wing: body.wing?.trim() || '',
      aadhaarNumber: body.aadhaarNumber?.trim() || '',
      notes: body.notes?.trim() || '',
      status: 'inactive',
      approvalStatus: 'pending',
      userId: String(user._id),
      ownerId,
    });

    return {
      message: 'Registration submitted. Waiting for admin approval.',
      status: 'pending',
      tenantId: String(tenant._id),
    };
  }
}
