import { Types, type Model } from 'mongoose';
import { Property, type PropertyDocument } from './schemas/property.schema.js';
import { Tenant, type TenantDocument } from '../tenants/schemas/tenant.schema.js';
import { Unit, type UnitDocument } from '../Units/Unit.schema.js';
import { PropertiesService } from './properties.service.js';

describe('PropertiesService', () => {
  it('uses each property linked unit occupancy instead of grouping only by name', async () => {
    const firstId = new Types.ObjectId();
    const secondId = new Types.ObjectId();
    const properties = [
      { _id: firstId, name: 'Maple House', units: 2, occupied: 1 },
      { _id: secondId, name: 'Maple House', units: 3, occupied: 1 },
    ];
    const propertyModel = {
      find: vi.fn().mockReturnValue({
        sort: vi.fn().mockReturnValue({ exec: vi.fn().mockResolvedValue(properties) }),
      }),
    };
    const unitModel = {
      aggregate: vi.fn().mockResolvedValue([
        { _id: firstId, units: 2, occupied: 0 },
        { _id: secondId, units: 3, occupied: 1 },
      ]),
    };
    const tenantModel = {
      collection: { name: 'tenants' },
      aggregate: vi.fn().mockResolvedValue([{ _id: 'Maple House', count: 1 }]),
    };
    const service = new PropertiesService(
      propertyModel as unknown as Model<PropertyDocument>,
      tenantModel as unknown as Model<TenantDocument>,
      unitModel as unknown as Model<UnitDocument>,
    );

    const result = await service.findAll();

    expect(result.map((property) => property.occupied)).toEqual([0, 1]);
    expect(result.map((property) => property.units)).toEqual([2, 3]);
  });
});
