import type { NextFunction, Request, RequestHandler, Response } from 'express';

// One error type so the error middleware can build the standard response shape.
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

export const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler =>
  (req, res, next) => {
    fn(req, res, next).catch(next);
  };

export function ok(res: Response, message: string, data: unknown = {}, status = 200, meta?: unknown) {
  return res.status(status).json({ success: true, message, data, ...(meta ? { meta } : {}) });
}
