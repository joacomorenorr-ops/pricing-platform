import { Router, Request, Response, NextFunction } from 'express';
import { processPriceBatch, PriceUpdatePayload } from '../../services/priceService';
import { alertService } from '../../services/alertService';
import { refreshAnalytics } from '../../db/queries';
import { query } from '../../db/pool';
import { ENV } from '../../config/env';
import { logger } from '../../config/logger';

const router = Router();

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
 * Try to resolve a competitor by name, creating if needed
 */
async function resolveCompetitorByName(name: string): Promise<number> {
  const normalized = name.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  const existing = await query<{ id: number }>(
    `SELECT id FROM competitors WHERE LOWER(REPLACE(name, ' ', '')) = LOWER(REPLACE($1, ' ', ''))
     OR LOWER(REPLACE(name, ' ', '_')) = LOWER($2)
     LIMIT 1`,
    [normalized, name.toLowerCase()]
  );
  if (existing.length > 0) return existing[0].id;

  const [newComp] = await query<{ id: number }>(
    `INSERT INTO competitors (name, domain, priority) VALUES ($1, $2, 50) RETURNING id`,
    [normalized, name.toLowerCase().replace(/[^a-z0-9]/g, '') + '.cl']
  );
  logger.info('Auto-created competitor', { name: normalized, id: newComp.id });
  return newComp.id;
}

/**
 * Auto-create SKU if it doesn't exist
 */
async function ensureSkuExists(sku: string, productName?: string, price?: number): Promise<void> {
  const existing = await query<{ sku: string }>(`SELECT sku FROM own_skus WHERE sku = $1`, [sku]);
  if (existing.length === 0) {
    await query(
      `INSERT INTO own_skus (sku, product_name, our_price, cost, stock)
       VALUES ($1, $2, $3, 0, 0) ON CONFLICT (sku) DO NOTHING`,
      [sku, productName || sku, price || 0]
    );
  }
}

/**
 * Extract price from a value (supports CLP format: 67.990 or 67990)
 */
function parsePrice(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const str = String(val).replace(/[^0-9.,]/g, '');
  // Handle Chilean format: 67.990 (dots as thousands separator)
  const cleaned = str.replace(/\./g, '').replace(',', '.');
  const num = parseFloat(cleaned);
  return isNaN(num) || num <= 0 ? null : Math.round(num);
}

/**
 * POST /api/webhook/n8n-scrape
 * Receive scraped price data from n8n workflow
 *
 * Accepts MULTIPLE formats:
 *
 * Format A (structured): { updates: [{ sku, competitorId, price, inStock }] }
 * Format B (flat array): [{ sku, competitorId, price, inStock }]
 * Format C (n8n Excel): [{ SKU, MARCA, MODELO, PRECIO, competitor_name, ... }]
 * Format D (binary/single item sent by n8n): { SKU, PRECIO, ... }
 */
router.post(
  '/n8n-scrape',
  async (req: Request, res: Response, next: NextFunction) => {
    if (!verifyWebhookSecret(req, res)) return;

    try {
      let rawItems: Record<string, unknown>[] = [];

      // Detect format
      if (req.body.updates && Array.isArray(req.body.updates)) {
        // Format A: { updates: [...] }
        rawItems = req.body.updates;
      } else if (Array.isArray(req.body)) {
        // Format B or C: [...]
        rawItems = req.body;
      } else if (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) {
        // Format D: single item { SKU, PRECIO, ... }
        rawItems = [req.body];
      }

      if (rawItems.length === 0) {
        res.status(400).json({ success: false, error: 'No data received. Expected updates array or flat items.' });
        return;
      }

      logger.info('n8n webhook received', { itemCount: rawItems.length, sampleKeys: Object.keys(rawItems[0]).slice(0, 10) });

      const updates: PriceUpdatePayload[] = [];
      const errors: string[] = [];

      for (const item of rawItems) {
        // Extract SKU (flexible column name detection)
        const sku = String(
          item.sku || item.SKU || item.Sku || item.codigo || item.CODIGO || item.Código || item.code || ''
        ).trim();

        if (!sku) {
          errors.push('Item sin SKU: ' + JSON.stringify(item).substring(0, 100));
          continue;
        }

        // Extract price
        const price = parsePrice(
          item.price || item.Price || item.precio || item.Precio || item.PRECIO ||
          item['PRECIO LISTA'] || item['PRECIO_LISTA'] || item['PRECIO OFE'] ||
          item.competitor_price || item.competitorPrice
        );

        // Extract competitor
        let competitorId: number | null = null;
        if (item.competitorId || item.competitor_id || item.CompetitorId) {
          competitorId = parseInt(String(item.competitorId || item.competitor_id || item.CompetitorId), 10);
          if (isNaN(competitorId)) competitorId = null;
        }

        // If no competitorId, try to resolve by name
        if (!competitorId) {
          const competitorName = String(
            item.competitor_name || item.competitorName || item.competitor || item.Competitor ||
            item.COMPETIDOR || item.source || item.Source || ''
          ).trim();

          if (competitorName) {
            try {
              competitorId = await resolveCompetitorByName(competitorName);
            } catch {
              errors.push(`Cannot resolve competitor: ${competitorName}`);
              continue;
            }
          }
        }

        if (!competitorId) {
          errors.push(`No competitor for SKU ${sku}`);
          continue;
        }

        // Extract product name for auto-creating SKUs
        const productName = String(
          item.product_name || item.productName || item.nombre || item.Nombre ||
          item.MODELO || item.modelo || ''
        ).trim();

        // Build product name from parts if available
        const fullName = productName || [
          item.MARCA || item.marca || '',
          item.MODELO || item.modelo || '',
          item['MEDIDAS TEXTO'] || item.medidas || ''
        ].filter(Boolean).map(String).join(' ').trim() || sku;

        // Ensure SKU exists in our database
        await ensureSkuExists(sku, fullName, price ?? undefined);

        // Determine stock status
        const inStockRaw = item.inStock ?? item.in_stock ?? item.stock ?? item.Stock ?? true;
        const inStock = price !== null && price > 0 && String(inStockRaw).toLowerCase() !== 'false' && String(inStockRaw) !== '0';

        const url = String(item.url || item.URL || item.Url || item.link || '').trim() || undefined;

        updates.push({ sku, competitorId, price, inStock, url });
      }

      logger.info('n8n webhook parsed', { totalItems: rawItems.length, validUpdates: updates.length, parseErrors: errors.length });

      let result = { processed: 0, errors: errors.length, alerts: 0 };

      if (updates.length > 0) {
        result = await processPriceBatch(updates);
        result.errors += errors.length;
      }

      res.json({
        success: true,
        data: {
          ...result,
          parseErrors: errors.slice(0, 20),
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * POST /api/webhook/n8n-analysis
 * Trigger analytics refresh from n8n
 */
router.post(
  '/n8n-analysis',
  async (req: Request, res: Response, next: NextFunction) => {
    if (!verifyWebhookSecret(req, res)) return;
    try {
      const { skus, refreshAll } = req.body;
      let processed = 0;

      if (refreshAll) {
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

      await alertService.runMarketLeaderCheck();
      logger.info('n8n analysis webhook processed', { processed });
      res.json({ success: true, data: { processed } });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
