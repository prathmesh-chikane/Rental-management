
import { vi } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { ForbiddenException } from '@nestjs/common';

import { UsersController } from './users.controller.js';
import { UsersService } from './users.service.js';

describe('UsersController', () => {
  let controller: UsersController;

  const mockUsersService = {
    findAllAdmins: vi.fn(),
  };

  beforeEach(async () => {
    vi.clearAllMocks();

    const testingModule: TestingModule =
      await Test.createTestingModule({
        controllers: [UsersController],
        providers: [
          {
            provide: UsersService,
            useValue: mockUsersService,
          },
          {
            provide: JwtService,
            useValue: { verifyAsync: vi.fn() },
          },
        ],
      }).compile();

    controller =
      testingModule.get<UsersController>(UsersController);
  });

  // Controller तयार झाला आहे का?
  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  // Find All Admins Tests
  describe('findAllAdmins', () => {

    // Super Admin ला access मिळाला पाहिजे
    it('should allow superadmin to access admins', async () => {
      mockUsersService.findAllAdmins.mockResolvedValue([]);

      const result = await controller.findAllAdmins({
        user: { role: 'superadmin' },
      });

      expect(result).toEqual([]);
      expect(
        mockUsersService.findAllAdmins,
      ).toHaveBeenCalledTimes(1);
    });

    // Normal Admin ला access मिळता कामा नये
    it('should reject normal admin', async () => {
      await expect(
        controller.findAllAdmins({
          user: { role: 'admin' },
        }),
      ).rejects.toThrow(ForbiddenException);

      expect(
        mockUsersService.findAllAdmins,
      ).not.toHaveBeenCalled();
    });

    // Tenant ला access मिळता कामा नये
    it('should reject tenant', async () => {
      await expect(
        controller.findAllAdmins({
          user: { role: 'tenant' },
        }),
      ).rejects.toThrow(ForbiddenException);

      expect(
        mockUsersService.findAllAdmins,
      ).not.toHaveBeenCalled();
    });

    // Role नसल्यास access मिळता कामा नये
    it('should reject user without role', async () => {
      await expect(
        controller.findAllAdmins({
          user: {},
        }),
      ).rejects.toThrow(ForbiddenException);

      expect(
        mockUsersService.findAllAdmins,
      ).not.toHaveBeenCalled();
    });

    // User नसल्यास access मिळता कामा नये
    it('should reject request without user', async () => {
      await expect(
        controller.findAllAdmins({}),
      ).rejects.toThrow(ForbiddenException);

      expect(
        mockUsersService.findAllAdmins,
      ).not.toHaveBeenCalled();
    });
  });
});
