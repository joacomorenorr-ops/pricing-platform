import { Router, Request, Response, NextFunction } from 'express';
import { param, query as qv, validationResult } from 'express-validator';
import { getAlerts, resolveAlert, deleteAlert } from '../../db/queries';
import { ApiError } from '../../middleware/errorHandler';
import { ENV } from '../../config/env';

const router = Router();

function validate(req: Request, res: Response): boolean {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400).json({ success: false, errors: errors.array() });
    return false;
  }
  return true;
}

/**
 * GET /api/alerts
 * Paginated list of alerts
 */
router.get(
  '/',
  [
    qv('page').optional().isInt({ min: 1 }).toInt(),
    qv('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
    qv('severity').optional().isIn(['HIGH', 'MEDIUM', 'LOW', 'POSITIVE']),
    qv('resolved').optional().isBoolean().toBoolean(),
  ],
  async (req: Request, res: Response, next: NextFunction) => {
    if (!validate(req, res)) return;
    try {
      const page = Number(req.query.page) || 1;
      const limit = Number(req.query.limit) || ENV.PAGE_SIZE;
      const severity = req.query.severity as string | undefined;
      const resolved = req.query.resolved as boolean | undefined;

      const rows = await getAlerts(page, limit, severity, resolved);
      res.json({ success: true, data: rows });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * PUT /api/alerts/:id/resolve
 * Mark alert as resolved
 */
router.put(
  '/:id/resolve',
  [param('id').isInt({ min: 1 }).toInt()],
  async (req: Request, res: Response, next: NextFunction) => {
    if (!validate(req, res)) return;
    try {
      const id = Number(req.params.id);
      const alert = await resolveAlert(id);
      if (!alert) throw new ApiError(404, `Alert ${id} not found or already resolved`);
      res.json({ success: true, data: alert });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * DELETE /api/alerts/:id
 * Delete an alert
 */
router.delete(
  '/:id',
  [param('id').isInt({ min: 1 }).toInt()],
  async (req: Request, res: Response, next: NextFunction) => {
    if (!validate(req, res)) return;
    try {
      const id = Number(req.params.id);
      const deleted = await deleteAlert(id);
      if (!deleted) throw new ApiError(404, `Alert ${id} not found`);
      res.json({ success: true, message: 'Alert deleted' });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
