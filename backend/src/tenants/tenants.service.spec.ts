import { Types, type Model } from 'mongoose';
import { Tenant, type TenantDocument } from './schemas/tenant.schema.js';
import { Property, type PropertyDocument } from '../properties/schemas/property.schema.js';
import { User, type UserDocument } from '../users/schemas/user.schema.js';
import { Lease, type LeaseDocument } from '../leases/schemas/lease.schema.js';
import { Invoice, type InvoiceDocument } from '../invoices/schemas/invoice.schema.js';

import {
  RentPayment,
  type RentPaymentDocument,
} from '../rent-payments/schemas/rent-payment.schema.js';
import {
  DocumentRecord,
  type DocumentRecordDocument,
} from '../documents/schemas/document.schema.js';
import { UnitsService } from '../Units/units.service.js';
import { TenantsService } from './tenants.service.js';

describe('TenantsService', () => {
  it('deletes tenant-linked records and releases the tenant unit', async () => {
    const tenantId = new Types.ObjectId();
    const leaseId = new Types.ObjectId();
    const tenant = {
      _id: tenantId,
      name: 'Taylor Tenant',
      email: 'taylor@example.com',
      propertyName: 'Maple House',
      unit: 'A-101',
      status: 'active',
      approvalStatus: 'approved',
      userId: 'tenant-user-id',
    };
    const leaseQuery = {
      select: vi.fn().mockReturnThis(),
      exec: vi.fn().mockResolvedValue([{ _id: leaseId }]),
    };
    const tenantModel = {
      findById: vi.fn().mockReturnValue({ exec: vi.fn().mockResolvedValue(tenant) }),
      findByIdAndDelete: vi.fn().mockReturnValue({ exec: vi.fn().mockResolvedValue(tenant) }),
    };
    const userModel = {
      findByIdAndDelete: vi.fn().mockReturnValue({ exec: vi.fn().mockResolvedValue({}) }),
    };
    const leaseModel = {
      find: vi.fn().mockReturnValue(leaseQuery),
      deleteMany: vi.fn().mockReturnValue({ exec: vi.fn().mockResolvedValue({}) }),
    };
    const invoiceModel = {
      deleteMany: vi.fn().mockReturnValue({ exec: vi.fn().mockResolvedValue({}) }),
    };
    const rentPaymentModel = {
      deleteMany: vi.fn().mockReturnValue({ exec: vi.fn().mockResolvedValue({}) }),
    };
    const documentModel = {
      deleteMany: vi.fn().mockReturnValue({ exec: vi.fn().mockResolvedValue({}) }),
    };
    const unitsService = { releaseTenant: vi.fn().mockResolvedValue(1) };
    const service = new TenantsService(
      tenantModel as unknown as Model<TenantDocument>,
      {} as Model<PropertyDocument>,
      userModel as unknown as Model<UserDocument>,
      leaseModel as unknown as Model<LeaseDocument>,
      invoiceModel as unknown as Model<InvoiceDocument>,
      rentPaymentModel as unknown as Model<RentPaymentDocument>,
      documentModel as unknown as Model<DocumentRecordDocument>,
      unitsService as unknown as UnitsService,
    );

    await expect(service.remove(String(tenantId))).resolves.toEqual({
      success: true,
      message: 'Tenant deleted successfully',
    });

    expect(leaseModel.deleteMany).toHaveBeenCalledWith({
      $or: [
        { tenantId },
        {
          tenantName: { $regex: '^Taylor Tenant$', $options: 'i' },
          propertyName: { $regex: '^Maple House$', $options: 'i' },
          unit: { $regex: '^A-101$', $options: 'i' },
        },
      ],
    });
    expect(invoiceModel.deleteMany).toHaveBeenCalledWith({
      $or: [
        { leaseId: { $in: [leaseId] } },
        {
          tenantName: { $regex: '^Taylor Tenant$', $options: 'i' },
          propertyName: { $regex: '^Maple House$', $options: 'i' },
          unit: { $regex: '^A-101$', $options: 'i' },
        },
        { tenantEmail: { $regex: '^taylor@example\\.com$', $options: 'i' } },
      ],
    });
    expect(documentModel.deleteMany).toHaveBeenCalledWith({
      tenantName: { $regex: '^Taylor Tenant$', $options: 'i' },
      propertyName: { $regex: '^Maple House$', $options: 'i' },
    });
    expect(rentPaymentModel.deleteMany).toHaveBeenCalledWith({
      tenantName: { $regex: '^Taylor Tenant$', $options: 'i' },
      propertyName: { $regex: '^Maple House$', $options: 'i' },
      unit: { $regex: '^A-101$', $options: 'i' },
    });
    expect(unitsService.releaseTenant).toHaveBeenCalledWith(
      String(tenantId),
      'Maple House',
      'A-101',
    );
    expect(tenantModel.findByIdAndDelete).toHaveBeenCalledWith(String(tenantId));
    expect(userModel.findByIdAndDelete).toHaveBeenCalledWith('tenant-user-id');
  });
});
