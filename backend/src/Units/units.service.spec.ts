import { Types, type Model } from 'mongoose';
import { Property, type PropertyDocument } from '../properties/schemas/property.schema.js';
import { Tenant, type TenantDocument } from '../tenants/schemas/tenant.schema.js';
import { Unit, type UnitDocument } from './Unit.schema.js';
import { UnitsService } from './units.service.js';

describe('UnitsService', () => {
    it('releases an orphaned occupied unit for the deleted tenant property and refreshes counts', async () => {
        const propertyId = new Types.ObjectId();
        const unitFindQuery = {
            select: vi.fn().mockReturnThis(),
            exec: vi.fn().mockResolvedValue([]),
        };
        const propertyFindQuery = {
            select: vi.fn().mockReturnThis(),
            exec: vi.fn().mockResolvedValue([{ _id: propertyId }]),
        };
        const unitModel = {
            find: vi.fn().mockReturnValue(unitFindQuery),
            updateOne: vi.fn().mockReturnValue({
                exec: vi.fn().mockResolvedValue({ modifiedCount: 1 }),
            }),
            countDocuments: vi.fn((filter: { status?: string }) =>
                Promise.resolve(filter.status === 'occupied' ? 0 : 1),
            ),
        };
        const propertyModel = {
            find: vi.fn().mockReturnValue(propertyFindQuery),
            updateOne: vi.fn().mockReturnValue({
                exec: vi.fn().mockResolvedValue({ modifiedCount: 1 }),
            }),
        };
        const service = new UnitsService(
            unitModel as unknown as Model<UnitDocument>,
            propertyModel as unknown as Model<PropertyDocument>,
            {} as Model<TenantDocument>,
        );

        await expect(
            service.releaseTenant(
                new Types.ObjectId().toString(),
                'Maple House',
                'a-101',
            ),
        ).resolves.toBe(1);

        expect(unitModel.updateOne).toHaveBeenCalledWith(
            {
                propertyId,
                unitNumber: 'A-101',
                isDeleted: false,
                status: 'occupied',
                $or: [
                    { tenantId: { $exists: false } },
                    { tenantId: null },
                ],
            },
            { $set: { status: 'vacant' } },
        );
        expect(propertyModel.updateOne).toHaveBeenCalledWith(
            { _id: propertyId },
            {
                $set: {
                    units: 1,
                    occupied: 0,
                    status: '1 Vacant',
                },
            },
        );
    });

    it('vacates units that still reference a tenant who no longer exists', async () => {
        const propertyId = new Types.ObjectId();
        const deletedTenantId = new Types.ObjectId();
        const unitId = new Types.ObjectId();
        const occupiedUnit = {
            _id: unitId,
            propertyId,
            unitNumber: 'A-301',
            wing: 'A',
            floor: 3,
            status: 'occupied',
            tenantId: deletedTenantId,
        };
        const unitFindQueries = [
            {
                sort: vi.fn().mockReturnThis(),
                exec: vi.fn().mockResolvedValue([occupiedUnit]),
            },
            {
                sort: vi.fn().mockReturnThis(),
                exec: vi.fn().mockResolvedValue([{ ...occupiedUnit, status: 'vacant', tenantId: undefined }]),
            },
        ];
        const unitModel = {
            find: vi.fn()
                .mockReturnValueOnce(unitFindQueries[0])
                .mockReturnValueOnce(unitFindQueries[1]),
            updateMany: vi.fn().mockReturnValue({
                exec: vi.fn().mockResolvedValue({ modifiedCount: 1 }),
            }),
            countDocuments: vi.fn((filter: { status?: string }) =>
                Promise.resolve(filter.status === 'occupied' ? 0 : 1),
            ),
        };
        const tenantFindQuery = {
            select: vi.fn().mockReturnThis(),
            lean: vi.fn().mockReturnThis(),
            exec: vi.fn().mockResolvedValue([]),
        };
        const tenantModel = {
            find: vi.fn().mockReturnValue(tenantFindQuery),
        };
        const propertyModel = {
            updateOne: vi.fn().mockReturnValue({
                exec: vi.fn().mockResolvedValue({ modifiedCount: 1 }),
            }),
        };
        const service = new UnitsService(
            unitModel as unknown as Model<UnitDocument>,
            propertyModel as unknown as Model<PropertyDocument>,
            tenantModel as unknown as Model<TenantDocument>,
        );

        const result = await service.listForProperty('', String(propertyId));

        expect(tenantModel.find).toHaveBeenCalledWith({
            _id: { $in: [deletedTenantId] },
            status: 'active',
            approvalStatus: { $nin: ['pending', 'rejected'] },
        });
        expect(unitModel.updateMany).toHaveBeenCalledWith(
            { _id: { $in: [unitId] } },
            { $set: { status: 'vacant' }, $unset: { tenantId: 1 } },
        );
        expect(result[0].status).toBe('vacant');
    });
});
