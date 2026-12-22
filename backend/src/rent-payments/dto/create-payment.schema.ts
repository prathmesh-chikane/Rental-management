// ही DTO / Validation फाइल आहे: Frontend कडून येणारा डेटा बरोबर आहे का ते तपासते.

import { z } from "zod";

export const PAYMENT_STATUSES = [
    "Paid",
    "Pending",
    "Overdue",
] as const;

export const PAYMENT_METHODS = [
    "UPI",
    "Bank Transfer",
    "Cheque",
    "Cash",
] as const;

export const createPaymentSchema = z.object({
    tenantId: z.string().trim().optional(),
    tenantName: z
        .string()
        .trim()
        .min(2, "Tenant name is required"),

    propertyName: z
        .string()
        .trim()
        .min(1, "Property name is required"),

    unit: z
        .string()
        .trim()
        .min(1, "Unit is required"),

    amount: z
        .number()
        .positive("Amount must be greater than zero"),

    paymentMethod: z.enum(PAYMENT_METHODS),

    reference: z
        .string()
        .trim()
        .optional(),

    date: z.iso.date({
        error: "Valid payment date is required",
    }),

    status: z.enum(PAYMENT_STATUSES),

    receiptImage: z
        .string()
        .optional(),
    submittedByTenant: z.boolean().optional(),
});

export const updatePaymentSchema = createPaymentSchema.partial();

export type CreatePaymentDto = z.infer<
    typeof createPaymentSchema
>;

export type UpdatePaymentDto = z.infer<
    typeof updatePaymentSchema
>;
