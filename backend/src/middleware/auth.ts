import type { RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { assertSessionValid } from '../services/sessionGuard.js';
import { ApiError } from '../utils/http.js';

declare global {
  namespace Express {
    interface Request {
      userId?: string;
    }
  }
}

export interface AccessPayload {
  sub: string;
}

export function signAccessToken(userId: string) {
  return jwt.sign({ sub: userId } satisfies AccessPayload, env.JWT_ACCESS_SECRET, {
    algorithm: 'HS256',
    expiresIn: env.ACCESS_TOKEN_TTL as jwt.SignOptions['expiresIn'],
  });
}

// Access tokens travel in the Authorization header. Refresh tokens live in an HttpOnly cookie.
// After the signature check, the account itself is checked (see services/sessionGuard.ts), so a token
// stops working as soon as its account is deleted or signed out everywhere.
export const requireAuth: RequestHandler = (req, _res, next) => {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    return next(new ApiError(401, 'UNAUTHENTICATED', 'Sign in to continue'));
  }
  let payload: AccessPayload & { iat?: number };
  try {
    // Pinning the algorithm stops a token signed with "none" or another algorithm from being accepted.
    payload = jwt.verify(header.slice(7), env.JWT_ACCESS_SECRET, { algorithms: ['HS256'] }) as AccessPayload & { iat?: number };
    if (typeof payload.sub !== 'string' || !/^[a-f0-9]{24}$/.test(payload.sub)) throw new Error('bad subject');
  } catch (err: any) {
    const expired = err?.name === 'TokenExpiredError';
    return next(new ApiError(401, expired ? 'TOKEN_EXPIRED' : 'UNAUTHENTICATED', expired ? 'Your session expired' : 'Invalid session'));
  }
  assertSessionValid(payload.sub, payload.iat)
    .then(() => {
      req.userId = payload.sub;
      next();
    })
    .catch(next);
};
