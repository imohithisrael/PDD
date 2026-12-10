import type { RequestHandler } from 'express';
import type { ZodTypeAny } from 'zod';
import { ApiError } from '../utils/http.js';

// Replaces req.body with the parsed value so unknown keys are dropped.
export const validateBody =
  (schema: ZodTypeAny): RequestHandler =>
  (req, _res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      return next(new ApiError(400, 'VALIDATION_ERROR', 'Some fields are not valid', result.error.flatten().fieldErrors));
    }
    req.body = result.data;
    next();
  };
