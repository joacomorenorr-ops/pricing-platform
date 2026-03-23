import { Request, Response, NextFunction } from 'express';
import { logger } from '../config/logger';

export class ApiError extends Error {
  constructor(
    public statusCode: number,
    message: string,
    public details?: unknown
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export function errorHandler(
  err: Error,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof ApiError) {
    const body: Record<string, unknown> = {
      success: false,
      error: err.message,
    };
    if (err.details !== undefined) {
      body.details = err.details;
    }
    res.status(err.statusCode).json(body);
    return;
  }

  const pgErr = err as Error & { code?: string };
  if (pgErr.code === '23505') {
    res.status(409).json({ success: false, error: 'Resource already exists' });
    return;
  }
  if (pgErr.code === '23503') {
    res.status(400).json({ success: false, error: 'Referenced resource not found' });
    return;
  }

  logger.error('Unhandled error', { method: req.method, url: req.url, error: err.message });
  res.status(500).json({ success: false, error: 'Internal server error' });
}

export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({ success: false, error: `Route ${req.method} ${req.url} not found` });
}
