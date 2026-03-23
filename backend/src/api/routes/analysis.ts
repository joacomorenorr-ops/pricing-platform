import { Router, Request, Response, NextFunction } from 'express';
import { param, query as qv, validationResult } from 'express-validator';
import {
  getDashboardKPIs,
  getRiskSkus,
  getMarketPosition,
  getPriceTrends,
} from '../../db/queries';
import { ApiError } from '../../middleware/errorHandler';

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
 * GET /api/analysis/dashboard
 * Main dashboard KPIs
 */
router.get('/dashboard', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const kpis = await getDashboardKPIs();
    res.json({ success: true, data: kpis });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/analysis/risk-skus
 * Top 100 at-risk SKUs (undercut by competitors)
 */
router.get(
  '/risk-skus',
  [qv('limit').optional().isInt({ min: 1, max: 100 }).toInt()],
  async (req: Request, res: Response, next: NextFunction) => {
    if (!validate(req, res)) return;
    try {
      const limit = Number(req.query.limit) || 100;
      const rows = await getRiskSkus(limit);
      res.json({ success: true, data: rows });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * GET /api/analysis/market-position/:sku
 * Market position analysis for a specific SKU
 */
router.get(
  '/market-position/:sku',
  [param('sku').trim().notEmpty().isLength({ max: 50 })],
  async (req: Request, res: Response, next: NextFunction) => {
    if (!validate(req, res)) return;
    try {
      const sku = req.params.sku;
      const position = await getMarketPosition(sku);
      if (!position) throw new ApiError(404, `SKU ${sku} not found`);
      res.json({ success: true, data: position });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * GET /api/analysis/trends/:sku
 * Price trend history for a SKU (last 7 days default)
 */
router.get(
  '/trends/:sku',
  [
    param('sku').trim().notEmpty().isLength({ max: 50 }),
    qv('days').optional().isInt({ min: 1, max: 90 }).toInt(),
  ],
  async (req: Request, res: Response, next: NextFunction) => {
    if (!validate(req, res)) return;
    try {
      const sku = req.params.sku;
      const days = Number(req.query.days) || 7;
      const trends = await getPriceTrends(sku, days);
      res.json({ success: true, data: trends });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
