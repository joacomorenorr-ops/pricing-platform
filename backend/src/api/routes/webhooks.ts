import { Router, Request, Response, NextFunction } from 'express';
import { body, validationResult } from 'express-validator';
import { processPriceBatch } from '../../services/priceService';
import { alertService } from '../../services/alertService';
import { refreshAnalytics } from '../../db/queries';
import { ENV } from '../../config/env';
import { logger } from '../../config/logger';

const router = Router();

function validate(req: Request, res: Response): boolean {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400).json({ success: false, errors: errors.array() });
    return false;
  }
  return true;
}

/** Verify n8n webhook secret */
function verifyWebhookSecret(req: Request, res: Response): boolean {
  const secret = req.headers['x-n8n-secret'] || req.query.secret;
  if (secret !== ENV.N8N_WEBHOOK_SECRET) {
    logger.warn('Invalid webhook secret', { ip: req.ip });
    res.status(401).json({ success: false, error: 'Unauthorized' });
    return false;
  }
  return true;
}

/**
 * POST /api/webhook/n8n-scrape
 * Receive scraped price data from n8n workflow
 * Payload: { updates: [{ sku, competitorId, price, inStock, url }] }
 */
router.post(
  '/n8n-scrape',
  [
    body('updates').isArray({ min: 1, max: 500 }),
    body('updates.*.sku').trim().notEmpty().isLength({ max: 50 }),
    body('updates.*.competitorId').isInt({ min: 1 }),
    body('updates.*.price').optional({ nullable: true }).isFloat({ min: 0 }),
    body('updates.*.inStock').isBoolean(),
  ],
  async (req: Request, res: Response, next: NextFunction) => {
    if (!verifyWebhookSecret(req, res)) return;
    if (!validate(req, res)) return;
    try {
      const { updates } = req.body;
      logger.info('n8n scrape webhook received', { count: updates.length });
      const result = await processPriceBatch(updates);
      res.json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * POST /api/webhook/n8n-analysis
 * Trigger analytics refresh from n8n
 * Payload: { skus?: string[], refreshAll?: boolean }
 */
router.post(
  '/n8n-analysis',
  [
    body('skus').optional().isArray(),
    body('skus.*').optional().trim().notEmpty().isLength({ max: 50 }),
    body('refreshAll').optional().isBoolean(),
  ],
  async (req: Request, res: Response, next: NextFunction) => {
    if (!verifyWebhookSecret(req, res)) return;
    if (!validate(req, res)) return;
    try {
      const { skus, refreshAll } = req.body;
      let processed = 0;

      if (refreshAll) {
        // Refresh all active SKUs
        const allSkus = await import('../../db/queries').then((m) => m.getSkus(1, 10000));
        for (const sku of allSkus.rows as { sku: string }[]) {
          await refreshAnalytics(sku.sku);
          processed++;
        }
      } else if (Array.isArray(skus)) {
        for (const sku of skus) {
          await refreshAnalytics(sku);
          processed++;
        }
      }

      // Run market leader check
      await alertService.runMarketLeaderCheck();

      logger.info('n8n analysis webhook processed', { processed });
      res.json({ success: true, data: { processed } });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
