// ही फाइल users.service.spec.ts साठी Unit Tests (स्वयंचलित चाचण्या) चालवते.
import { Test, TestingModule } from '@nestjs/testing';
import { UsersService } from './users.service.js';
import { getModelToken } from '@nestjs/mongoose';

const mockUserModel = {};
const mockOrganizationModel = {};

describe('UsersService', () => {
  let service: UsersService;

  beforeEach(async () => {
    const testingModule: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: getModelToken('User'), useValue: mockUserModel },
        { provide: getModelToken('Organization'), useValue: mockOrganizationModel },
      ],
    }).compile();

    service = testingModule.get<UsersService>(UsersService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
