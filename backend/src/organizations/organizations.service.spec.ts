import { Test, TestingModule } from '@nestjs/testing';
import { OrganizationsService } from './organizations.service.js';
import { getModelToken } from '@nestjs/mongoose';

const mockOrganizationModel = {};

describe('OrganizationsService', () => {
  let service: OrganizationsService;

  beforeEach(async () => {
    const testingModule: TestingModule = await Test.createTestingModule({
      providers: [
        OrganizationsService,
        { provide: getModelToken('Organization'), useValue: mockOrganizationModel },
      ],
    }).compile();

    service = testingModule.get<OrganizationsService>(OrganizationsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
