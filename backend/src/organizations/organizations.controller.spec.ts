
import { Test, TestingModule } from '@nestjs/testing';
import { OrganizationsController } from './organizations.controller.js';
import { OrganizationsService } from './organizations.service.js';

describe('OrganizationsController', () => {
  let controller: OrganizationsController;

  beforeEach(async () => {
    const testingModule: TestingModule = await Test.createTestingModule({
      controllers: [OrganizationsController],
      providers: [
        {
          provide: OrganizationsService,
          useValue: {},
        },
      ],
    }).compile();

    controller = testingModule.get<OrganizationsController>(
      OrganizationsController,
    );
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
