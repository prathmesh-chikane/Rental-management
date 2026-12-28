
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

// User document type
export type UserDocument = HydratedDocument<User>;

// Allowed user roles
export type UserRole = 'superadmin' | 'admin' | 'staff' | 'tenant';

// User permissions
export const USER_PERMISSIONS = [
    'dashboard',
    'properties',
    'tenants',
    'tenant-requests',
    'leases',
    'maintenance',
    'documents',
    'rent-payments',
    'expenses',
    'billing&Invoice',
    'reports',
    'communication',
    'staff-vendors',
    'settings',
] as const;

@Schema({
    timestamps: true,
    versionKey: false,
})
export class User {

    // Full name
    @Prop({
        required: true,
        trim: true,
    })
    name: string;

    // Email
    @Prop({
        required: true,
        unique: true,
        lowercase: true,
        trim: true,
    })
    email: string;

    // Hashed password
    @Prop({
        required: true,
        select: false,
    })
    password: string;

    // User role
    @Prop({
        type: String,
        required: true,
        enum: ['superadmin', 'admin', 'staff', 'tenant'],
        default: 'tenant',
    })
    role: UserRole;

    // User permissions
    @Prop({
        type: [String],
        default: [...USER_PERMISSIONS],
    })
    permissions: string[];

    // Organization reference
    @Prop({
        type: Types.ObjectId,
        ref: 'Organization',
        default: null,
    })
    organizationId: Types.ObjectId | null;

    // Account status
    @Prop({
        type: Boolean,
        default: true,
    })
    isActive: boolean;
}

// Create MongoDB schema
export const UserSchema = SchemaFactory.createForClass(User);
