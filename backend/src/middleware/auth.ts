import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { ENV } from '../config/env';
import { logger } from '../config/logger';

/** JWT payload interface */
export interface JwtPayload {
  userId: number;
  role: string;
  iat?: number;
  exp?: number;
}

declare global {
  namespace Express {
    interface Request {
      user?: JwtPayload;
    }
  }
}

/**
 * JWT authentication middleware
 * Reads token from httpOnly cookie or Authorization header
 */
export function authMiddleware(req: Request, res: Response, next: NextFunction): void {
  try {
    const token =
      req.cookies?.token ||
      (req.headers.authorization?.startsWith('Bearer ')
        ? req.headers.authorization.slice(7)
        : null);

    if (!token) {
      res.status(401).json({ success: false, error: 'Authentication required' });
      return;
    }

    const payload = jwt.verify(token, ENV.JWT_SECRET) as JwtPayload;
    req.user = payload;
    next();
  } catch (error) {
    logger.warn('Invalid JWT token', { error });
    res.status(401).json({ success: false, error: 'Invalid or expired token' });
  }
}

/**
 * Optional auth middleware - attaches user if token present, but doesn't block
 */
export function optionalAuth(req: Request, _res: Response, next: NextFunction): void {
  try {
    const token = req.cookies?.token;
    if (token) {
      req.user = jwt.verify(token, ENV.JWT_SECRET) as JwtPayload;
    }
  } catch (_) {
    // Ignore invalid token in optional auth
  }
  next();
}
