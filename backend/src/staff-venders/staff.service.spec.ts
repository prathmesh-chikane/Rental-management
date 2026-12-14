// ही फाइल staff.service.spec.ts साठी Unit Tests (स्वयंचलित चाचण्या) चालवते.
import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import { Staff } from './schemas/staff.schema.js';
import { StaffService } from './staff.service.js';

describe('StaffService', () => {
  let service: StaffService;

  beforeEach(async () => {
    const testingModule: TestingModule = await Test.createTestingModule({
      providers: [
        StaffService,
        { provide: getModelToken(Staff.name), useValue: {} },
      ],
    }).compile();

    service = testingModule.get<StaffService>(StaffService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});