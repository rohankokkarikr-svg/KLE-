import type { NextFunction, Request, Response } from 'express';
import type { ZodTypeAny } from 'zod';
import { AppError } from '../utils/http.js';

interface ValidationSchemas {
  body?: ZodTypeAny;
  query?: ZodTypeAny;
  params?: ZodTypeAny;
}

export function validateRequest(schemas: ValidationSchemas) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      if (schemas.params) {
        const result = schemas.params.safeParse(req.params);
        if (!result.success) {
          throw new AppError(400, 'VALIDATION_ERROR', 'Invalid URL parameters', result.error.flatten());
        }
        req.params = result.data;
      }

      if (schemas.query) {
        const result = schemas.query.safeParse(req.query);
        if (!result.success) {
          throw new AppError(400, 'VALIDATION_ERROR', 'Invalid query parameters', result.error.flatten());
        }
        req.query = result.data;
      }

      if (schemas.body) {
        const result = schemas.body.safeParse(req.body);
        if (!result.success) {
          throw new AppError(400, 'VALIDATION_ERROR', 'Invalid request payload', result.error.flatten());
        }
        req.body = result.data;
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}
