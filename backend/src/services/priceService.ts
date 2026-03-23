import { upsertCompetitorPrice, refreshAnalytics } from '../db/queries';
import { alertService } from './alertService';
import { logger } from '../config/logger';

/** Single price update payload from n8n */
export interface PriceUpdatePayload {
  sku: string;
  competitorId: number;
  price: number | null;
  inStock: boolean;
  url?: string;
}

/**
 * Process a batch of price updates from n8n scraper
 * Updates competitor_prices, price_history, refreshes analytics and checks alerts
 */
export async function processPriceBatch(updates: PriceUpdatePayload[]): Promise<{
  processed: number;
  errors: number;
  alerts: number;
}> {
  let processed = 0;
  let errors = 0;
  let totalAlerts = 0;

  for (const update of updates) {
    try {
      // Validate
      if (!update.sku || !update.competitorId) {
        logger.warn('Invalid price update payload', { update });
        errors++;
        continue;
      }

      // Upsert current price
      await upsertCompetitorPrice(
        update.sku,
        update.competitorId,
        update.price,
        update.inStock,
        update.url
      );

      // Refresh analytics after update
      await refreshAnalytics(update.sku);

      // Check and generate alerts
      const newAlerts = await alertService.checkAlerts(update.sku, update);
      totalAlerts += newAlerts;

      processed++;
    } catch (error) {
      logger.error('Error processing price update', { update, error });
      errors++;
    }
  }

  logger.info('Batch price update completed', { processed, errors, alerts: totalAlerts });
  return { processed, errors, alerts: totalAlerts };
}

/**
 * Calculate market position for a SKU
 */
export function calculateMarketPosition(
  ourPrice: number,
  avgCompetitorPrice: number,
  minCompetitorPrice: number
): 'LOWEST' | 'COMPETITIVE' | 'EXPENSIVE' {
  if (ourPrice <= minCompetitorPrice) return 'LOWEST';
  if (ourPrice <= avgCompetitorPrice * 1.05) return 'COMPETITIVE';
  return 'EXPENSIVE';
}

/**
 * Calculate undercut percentage
 */
export function calculateUndercutPct(ourPrice: number, competitorPrice: number): number {
  return parseFloat((((ourPrice - competitorPrice) / ourPrice) * 100).toFixed(2));
}
