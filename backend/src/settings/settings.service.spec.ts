// ही फाइल settings.service.spec.ts साठी Unit Tests (स्वयंचलित चाचण्या) चालवते.
import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import { Settings } from './schemas/settings.schema.js';
import { SettingsService } from './settings.service.js';

describe('SettingsService', () => {
  let service: SettingsService;
  const settingsModel = {
    findOne: vi.fn(),
    findOneAndUpdate: vi.fn(),
    findByIdAndUpdate: vi.fn(),
    create: vi.fn(),
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    const testingModule: TestingModule = await Test.createTestingModule({
      providers: [
        SettingsService,
        { provide: getModelToken(Settings.name), useValue: settingsModel },
      ],
    }).compile();

    service = testingModule.get<SettingsService>(SettingsService);
  });

  it('returns defaults when global settings are not stored', async () => {
    settingsModel.findOne.mockReturnValue({
      exec: async () => null,
      lean: () => ({ exec: async () => null }),
    });
    settingsModel.create.mockResolvedValue({
      rent: { dueDay: 5, graceDays: 0, lateFeePercent: 0 },
      company: { companyName: '' },
    });

    const result = await service.findSettings();

    expect(settingsModel.findOne).toHaveBeenCalled();
    expect(result.rent).toEqual({
      dueDay: 5,
      graceDays: 0,
      lateFeePercent: 0,
    });
    expect(result.company.companyName).toBe('');
  });

  it('updates only the supplied global settings sections', async () => {
    const banking = {
      bankName: 'HDFC Bank',
      accountHolder: 'Rental Co',
      accountNumber: '123456789',
      ifscCode: 'HDFC0000240',
      upiId: 'rent@bank',
    };
    settingsModel.findOneAndUpdate.mockReturnValue({
      lean: () => ({
        exec: async () => ({
          company: {},
          banking,
          rent: {},
          notifications: {},
        }),
      }),
    });

    settingsModel.findOne.mockReturnValue({
      exec: async () => ({ _id: 'settings-1' }),
    });
    settingsModel.findByIdAndUpdate.mockReturnValue({
      exec: async () => ({
        banking,
        company: { companyName: '' },
      }),
    });

    const result = await service.updateSettings({ banking });

    expect(settingsModel.findByIdAndUpdate).toHaveBeenCalledWith(
      'settings-1',
      { $set: { banking } },
      expect.objectContaining({ returnDocument: 'after' }),
    );
    expect(result?.banking).toEqual(banking);
    expect((result as { company?: { companyName?: string } })?.company?.companyName).toBe('');
  });
});
