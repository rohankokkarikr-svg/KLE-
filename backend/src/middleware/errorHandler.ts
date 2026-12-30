import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import {
  extractGeminiErrorStatus,
  toFriendlyGeminiAppError,
} from '../services/geminiClient.js';
import { AppError, sendError } from '../utils/http.js';

export function notFoundHandler(req: Request, res: Response): void {
  sendError(res, 404, 'NOT_FOUND', `Route not found: ${req.method} ${req.originalUrl}`);
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (res.headersSent) {
    return;
  }

  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      sendError(res, 413, 'PAYLOAD_TOO_LARGE', 'Uploaded file exceeds the 20 MB size limit.');
      return;
    }
    sendError(res, 400, 'FILE_UPLOAD_ERROR', err.message);
    return;
  }

  if (err instanceof AppError) {
    sendError(res, err.statusCode, err.code, err.message, err.details);
    return;
  }

  const upstreamStatus = extractGeminiErrorStatus(err);
  if (upstreamStatus !== null) {
    const mapped = toFriendlyGeminiAppError(err);
    sendError(res, mapped.statusCode, mapped.code, mapped.message, mapped.details);
    return;
  }

  console.error('Unhandled API error:', err);
  sendError(res, 500, 'INTERNAL_SERVER_ERROR', 'An unexpected server error occurred');
}
