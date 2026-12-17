// ही फाइल auth.service.spec.ts साठी Unit Tests (स्वयंचलित चाचण्या) चालवते.
import { Test, TestingModule } from '@nestjs/testing';
import { vi } from 'vitest';
import { ForbiddenException } from '@nestjs/common';
import type { RegisterAdminDto } from './dto/register-admin.dto.js';
import { AuthService } from './auth.service.js';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { getModelToken } from '@nestjs/mongoose';
import { User } from '../users/schemas/user.schema.js';
import { Organization } from '../organizations/schemas/organization.schema.js';
import { Tenant } from '../tenants/schemas/tenant.schema.js';
import { Property } from '../properties/schemas/property.schema.js';

const mockUserModel = { findOne: vi.fn(), create: vi.fn() };
const mockOrganizationModel = {
  findOne: vi.fn(),
  create: vi.fn(),
  deleteOne: vi.fn(),
};
const mockJwtService = { sign: vi.fn(), verify: vi.fn() };
const mockTenantModel = {};
const mockPropertyModel = {};
const mockConfigService = {
  get: vi.fn().mockReturnValue('test-admin-registration-code'),
};
const registerAdminDto: RegisterAdminDto = {
  name: 'Rental Admin',
  email: 'admin@example.com',
  password: 'a-secure-password',
  organizationName: 'Rental Company',
  organizationSlug: 'rental-company',
  organizationEmail: 'contact@example.com',
};

describe('AuthService', () => {
  let service: AuthService;

  beforeEach(async () => {
    vi.clearAllMocks();
    mockUserModel.findOne.mockReturnValue({
      exec: vi.fn().mockResolvedValue(null),
    });
    mockOrganizationModel.findOne.mockReturnValue({
      exec: vi.fn().mockResolvedValue(null),
    });

    const testingModule: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: getModelToken(User.name), useValue: mockUserModel },
        { provide: getModelToken(Organization.name), useValue: mockOrganizationModel },
        { provide: getModelToken(Tenant.name), useValue: mockTenantModel },
        { provide: getModelToken(Property.name), useValue: mockPropertyModel },
        { provide: JwtService, useValue: mockJwtService },
        { provide: ConfigService, useValue: mockConfigService },
      ],
    }).compile();

    service = testingModule.get<AuthService>(AuthService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('rejects admin registration when the registration code is invalid', async () => {
    await expect(
      service.registerAdmin(registerAdminDto, 'wrong-code'),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('creates an admin and organization without returning the password', async () => {
    mockOrganizationModel.create.mockImplementation(async (organization) => ({
      ...organization,
    }));
    mockUserModel.create.mockImplementation(async (admin) => ({ ...admin }));

    const result = await service.registerAdmin(
      registerAdminDto,
      'test-admin-registration-code',
    );
    const organizationInput = mockOrganizationModel.create.mock.calls[0][0];
    const adminInput = mockUserModel.create.mock.calls[0][0];

    expect(adminInput.role).toBe('admin');
    expect(adminInput.password).toEqual(expect.any(String));
    expect(adminInput.organizationId).toBe(organizationInput._id);
    expect(result.admin).not.toHaveProperty('password');
    expect(result.organization.id).toBe(organizationInput._id);
  });
});
