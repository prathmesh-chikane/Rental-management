// ही फाइल rent-payments.controller.spec.ts साठी Unit Tests (स्वयंचलित चाचण्या) चालवते.
import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { vi } from 'vitest';
import { RentPaymentsController } from './rent-payments.controller.js';
import { RentPaymentsService } from './rent-payments.service.js';

describe('RentPaymentsController', () => {
  let controller: RentPaymentsController;

  beforeEach(async () => {
    const testingModule: TestingModule = await Test.createTestingModule({
      controllers: [RentPaymentsController],
      providers: [
        { provide: RentPaymentsService, useValue: {} },
        { provide: JwtService, useValue: { verifyAsync: vi.fn() } },
      ],
    }).compile();

    controller = testingModule.get<RentPaymentsController>(RentPaymentsController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
