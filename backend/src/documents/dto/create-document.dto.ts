// ही DTO / Validation फाइल आहे: Frontend कडून येणारा डेटा बरोबर आहे का ते तपासते.
import { z } from 'zod';
import {
  DOCUMENT_CATEGORIES,
  DOCUMENT_STATUSES,
} from '../schemas/document.schema.js';

export const createDocumentSchema = z.object({
  title: z.string().trim().min(2, 'Document title is required'),
  category: z.enum(DOCUMENT_CATEGORIES).default('Other'),
  propertyName: z.string().trim().optional().default('General'),
  tenantName: z.string().trim().optional().default(''),
  fileName: z.string().trim().optional().default(''),
  fileType: z.string().trim().optional().default('PDF'),
  fileUrl: z.string().trim().min(1, 'Document file or URL is required'),
  expiryDate: z.string().trim().optional().default(''),
  status: z.enum(DOCUMENT_STATUSES).optional().default('Active'),
  notes: z.string().trim().optional().default(''),
});

export const updateDocumentSchema = createDocumentSchema.partial();

export type CreateDocumentDto = z.infer<typeof createDocumentSchema>;
export type UpdateDocumentDto = z.infer<typeof updateDocumentSchema>;
