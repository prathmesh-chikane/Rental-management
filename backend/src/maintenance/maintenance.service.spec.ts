// ही फाइल maintenance.service.spec.ts साठी Unit Tests (स्वयंचलित चाचण्या) चालवते.
import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import { vi } from 'vitest';
import { Maintenance } from './schemas/maintenance.schema.js';
import { MaintenanceService } from './maintenance.service.js';

const mockMaintenanceModel = {
  findOneAndUpdate: vi.fn(),
};

describe('MaintenanceService', () => {
  let service: MaintenanceService;

  beforeEach(async () => {
    vi.clearAllMocks();
    const testingModule: TestingModule = await Test.createTestingModule({
      providers: [
        MaintenanceService,
        {
          provide: getModelToken(Maintenance.name),
          useValue: mockMaintenanceModel,
        },
      ],
    }).compile();

    service = testingModule.get<MaintenanceService>(MaintenanceService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('stores the assigned staff name and phone', async () => {
    const ticket = { ticketNo: 'TKT-0001' };
    const exec = vi.fn().mockResolvedValue(ticket);
    mockMaintenanceModel.findOneAndUpdate.mockReturnValue({ exec });

    await service.assignStaff('TKT-0001', 'Asha Patil', '9876543210');

    expect(mockMaintenanceModel.findOneAndUpdate).toHaveBeenCalledWith(
      { ticketNo: 'TKT-0001' },
      {
        assignedTo: 'Asha Patil',
        assignedPhone: '9876543210',
        status: 'In Progress',
      },
      {
        returnDocument: 'after',
        runValidators: true,
      },
    );
  });
});
