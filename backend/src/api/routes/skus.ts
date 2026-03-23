import { Router, Request, Response, NextFunction } from 'express';
import { body, param, query as qv, validationResult } from 'express-validator';
import { getSkus, getSkuById, getSkuComparison } from '../../db/queries';
import { processPriceBatch } from '../../services/priceService';
import { ApiError } from '../../middleware/errorHandler';
import { ENV } from '../../config/env';

const router = Router();

/** Validation result helper */
function validate(req: Request, res: Response): boolean {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400).json({ success: false, errors: errors.array() });
    return false;
  }
  return true;
}

/**
 * GET /api/skus
 * Paginated list of SKUs with analytics
 */
router.get(
  '/',
  [
    qv('page').optional().isInt({ min: 1 }).toInt(),
    qv('limit').optional().isInt({ min: 1, max: ENV.MAX_PAGE_SIZE }).toInt(),
    qv('search').optional().trim().escape(),
    qv('category').optional().trim().escape(),
  ],
  async (req: Request, res: Response, next: NextFunction) => {
    if (!validate(req, res)) return;
    try {
      const page = Number(req.query.page) || 1;
      const limit = Number(req.query.limit) || ENV.PAGE_SIZE;
      const search = req.query.search as string | undefined;
      const category = req.query.category as string | undefined;

      const { rows, total } = await getSkus(page, limit, search, category);
      res.json({
        success: true,
        data: rows,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit),
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * GET /api/skus/:sku
 * Single SKU detail
 */
router.get(
  '/:sku',
  [param('sku').trim().notEmpty().isLength({ max: 50 })],
  async (req: Request, res: Response, next: NextFunction) => {
    if (!validate(req, res)) return;
    try {
      const sku = req.params.sku;
      const row = await getSkuById(sku);
      if (!row) throw new ApiError(404, `SKU ${sku} not found`);
      res.json({ success: true, data: row });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * GET /api/skus/:sku/comparison
 * Full competitor price comparison for a SKU
 */
router.get(
  '/:sku/comparison',
  [param('sku').trim().notEmpty().isLength({ max: 50 })],
  async (req: Request, res: Response, next: NextFunction) => {
    if (!validate(req, res)) return;
    try {
      const sku = req.params.sku;
      const skuData = await getSkuById(sku);
      if (!skuData) throw new ApiError(404, `SKU ${sku} not found`);
      const comparison = await getSkuComparison(sku);
      res.json({ success: true, data: { sku: skuData, comparison } });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * POST /api/skus/batch-update
 * Batch update competitor prices (used by n8n)
 */
router.post(
  '/batch-update',
  [
    body('updates').isArray({ min: 1, max: 500 }),
    body('updates.*.sku').trim().notEmpty().isLength({ max: 50 }),
    body('updates.*.competitorId').isInt({ min: 1 }),
    body('updates.*.price').optional().isFloat({ min: 0 }),
    body('updates.*.inStock').isBoolean(),
  ],
  async (req: Request, res: Response, next: NextFunction) => {
    if (!validate(req, res)) return;
    try {
      const { updates } = req.body;
      const result = await processPriceBatch(updates);
      res.json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
