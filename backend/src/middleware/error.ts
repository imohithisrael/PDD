import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import { ApiError } from '../utils/http.js';
import { isProd } from '../config/env.js';

export const notFound: RequestHandler = (_req, _res, next) => {
  next(new ApiError(404, 'NOT_FOUND', 'Route not found'));
};

// Never leaks stack traces or database details to the client.
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof ApiError) {
    return res.status(err.status).json({
      success: false,
      message: err.message,
      error: { code: err.code, ...(err.details ? { details: err.details } : {}) },
    });
  }
  if (err instanceof ZodError) {
    return res.status(400).json({
      success: false,
      message: 'Some fields are not valid',
      error: { code: 'VALIDATION_ERROR', details: err.flatten().fieldErrors },
    });
  }
  if (err?.name === 'ValidationError' || err?.name === 'CastError') {
    return res.status(400).json({ success: false, message: 'Some fields are not valid', error: { code: 'VALIDATION_ERROR' } });
  }
  if (err?.code === 11000) {
    return res.status(409).json({ success: false, message: 'That record already exists', error: { code: 'DUPLICATE' } });
  }
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ success: false, message: 'Request body is too large', error: { code: 'PAYLOAD_TOO_LARGE' } });
  }
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ success: false, message: 'Request body is not valid JSON', error: { code: 'BAD_JSON' } });
  }
  if (!isProd) console.error(err);
  else console.error('Unhandled error:', err?.message);
  res.status(500).json({ success: false, message: 'Something went wrong on our side', error: { code: 'INTERNAL_ERROR' } });
};
