// ही फाइल rent-payments.service.spec.ts साठी Unit Tests (स्वयंचलित चाचण्या) चालवते.
import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import { RentPayment } from './schemas/rent-payment.schema.js';
import { Tenant } from '../tenants/schemas/tenant.schema.js';
import { RentPaymentsService } from './rent-payments.service.js';

describe('RentPaymentsService', () => {
  let service: RentPaymentsService;

  beforeEach(async () => {
    const testingModule: TestingModule = await Test.createTestingModule({
      providers: [
        RentPaymentsService,
        { provide: getModelToken(RentPayment.name), useValue: {} },
        { provide: getModelToken(Tenant.name), useValue: {} },
      ],
    }).compile();

    service = testingModule.get<RentPaymentsService>(RentPaymentsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
