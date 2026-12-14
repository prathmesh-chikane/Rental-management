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
      lean: () => ({ exec: async () => null }),
    });

    const result = await service.findSettings();

    expect(settingsModel.findOne).toHaveBeenCalledWith({ key: 'global' });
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

    const result = await service.updateSettings({ banking });

    expect(settingsModel.findOneAndUpdate).toHaveBeenCalledWith(
      { key: 'global' },
      { $set: { banking } },
      expect.objectContaining({ upsert: true, new: true }),
    );
    expect(result?.banking).toEqual(banking);
    expect((result as { company?: { companyName?: string } })?.company?.companyName).toBe('');
  });
});
