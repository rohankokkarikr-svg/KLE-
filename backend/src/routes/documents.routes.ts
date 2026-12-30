import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import {
  deleteDocument,
  getDocumentDetails,
  getRagConfiguration,
  listDocuments,
  reindexDocument,
  updateDocument,
  updateRagConfiguration,
  uploadDocument,
} from '../controllers/documents.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';
import { ALLOWED_MIME_TYPES } from '../rag/extractor.js';
import { AppError } from '../utils/http.js';

export const documentsRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 20 * 1024 * 1024, // 20 MB limit
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const ext = file.originalname.split('.').pop()?.toLowerCase() ?? '';
    if (ALLOWED_MIME_TYPES.has(file.mimetype) || ['pdf', 'docx', 'txt'].includes(ext)) {
      cb(null, true);
    } else {
      cb(
        new AppError(
          400,
          'UNSUPPORTED_FILE_TYPE',
          'Only PDF, DOCX, and TXT files are permitted.'
        )
      );
    }
  },
});

const uuidParams = z.object({ id: z.string().uuid() });

const categoryEnum = z.enum([
  'syllabus',
  'code_of_conduct',
  'dress_code',
  'attendance',
  'academic_calendar',
  'exam_timetable',
  'announcement',
  'hostel',
  'transport',
  'department',
  'library',
  'other',
]);

const verificationEnum = z.enum([
  'VERIFIED_OFFICIAL',
  'USER_REPORTED',
  'PENDING_VERIFICATION',
  'CONFLICTING',
  'OUTDATED',
  'ARCHIVED',
]);

const sourceTypeEnum = z.enum([
  'OFFICIAL_DOCUMENT',
  'OFFICIAL_WEBSITE',
  'UNIVERSITY_SYLLABUS',
  'ADMIN_ENTRY',
  'USER_REPORTED',
  'EXTERNAL_REFERENCE',
]);

const uploadBodySchema = z.object({
  title: z.string().trim().min(3).max(200),
  category: categoryEnum,
  source_type: sourceTypeEnum.default('OFFICIAL_DOCUMENT'),
  source_reference: z.string().trim().min(2).max(400),
  verification_status: verificationEnum.default('VERIFIED_OFFICIAL'),
  effective_date: z.string().trim().optional().nullable(),
  expiry_date: z.string().trim().optional().nullable(),
  academic_year_id: z.string().uuid().optional().nullable(),
  chunk_size: z.coerce.number().int().min(200).max(4000).optional(),
  chunk_overlap: z.coerce.number().int().min(0).max(1000).optional(),
});

const patchDocSchema = z
  .object({
    title: z.string().trim().min(3).max(200).optional(),
    category: categoryEnum.optional(),
    verification_status: verificationEnum.optional(),
    effective_date: z.string().trim().nullable().optional(),
    expiry_date: z.string().trim().nullable().optional(),
    is_active: z.boolean().optional(),
    source_reference: z.string().trim().min(2).max(400).optional(),
  })
  .strict();

const reindexSchema = z
  .object({
    chunk_size: z.coerce.number().int().min(200).max(4000).optional(),
    chunk_overlap: z.coerce.number().int().min(0).max(1000).optional(),
  })
  .strict();

const ragSettingsSchema = z
  .object({
    chunkSize: z.coerce.number().int().min(200).max(4000).optional(),
    chunkOverlap: z.coerce.number().int().min(0).max(1000).optional(),
    topK: z.coerce.number().int().min(1).max(20).optional(),
    minSimilarity: z.coerce.number().min(0).max(0.95).optional(),
  })
  .strict();

documentsRouter.use(requireAuth);

documentsRouter.get('/settings/rag', requireRole('admin'), getRagConfiguration);
documentsRouter.put(
  '/settings/rag',
  requireRole('admin'),
  validateRequest({ body: ragSettingsSchema }),
  updateRagConfiguration
);

documentsRouter.post(
  '/upload',
  requireRole('admin'),
  upload.single('file'),
  validateRequest({ body: uploadBodySchema }),
  uploadDocument
);

documentsRouter.get('/', listDocuments);
documentsRouter.get('/:id', validateRequest({ params: uuidParams }), getDocumentDetails);

documentsRouter.patch(
  '/:id',
  requireRole('admin'),
  validateRequest({ params: uuidParams, body: patchDocSchema }),
  updateDocument
);

documentsRouter.post(
  '/:id/reindex',
  requireRole('admin'),
  validateRequest({ params: uuidParams, body: reindexSchema }),
  reindexDocument
);

documentsRouter.delete(
  '/:id',
  requireRole('admin'),
  validateRequest({ params: uuidParams }),
  deleteDocument
);
