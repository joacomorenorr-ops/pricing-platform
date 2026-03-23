import { query } from '../db/pool';
import { logger } from '../config/logger';
import { PriceUpdatePayload } from './priceService';

const UNDERCUT_THRESHOLD_PCT = 15; // Alert if competitor is >15% cheaper

/** Alert severity levels */
type Severity = 'HIGH' | 'MEDIUM' | 'LOW' | 'POSITIVE';

/** Alert types */
type AlertType = 'UNDERCUT' | 'OUTOFSTOCK' | 'SPIKE' | 'TREND_DOWN' | 'MARKET_LEADER';

interface AlertCandidate {
  type: AlertType;
  severity: Severity;
  message: string;
  metadata?: Record<string, unknown>;
}

class AlertService {
  /**
   * Check all alert conditions for a SKU after a price update
   * @returns Number of new alerts created
   */
  async checkAlerts(sku: string, update: PriceUpdatePayload): Promise<number> {
    const candidates: AlertCandidate[] = [];

    try {
      // Get our price
      const [skuData] = await query<{ our_price: number; product_name: string }>(
        'SELECT our_price, product_name FROM own_skus WHERE sku = $1', [sku]
      );
      if (!skuData) return 0;

      const { our_price: ourPrice } = skuData;

      // UNDERCUT check
      if (update.price !== null && update.price < ourPrice) {
        const undercutPct = ((ourPrice - update.price) / ourPrice) * 100;
        if (undercutPct >= UNDERCUT_THRESHOLD_PCT) {
          candidates.push({
            type: 'UNDERCUT',
            severity: undercutPct >= 25 ? 'HIGH' : undercutPct >= 15 ? 'MEDIUM' : 'LOW',
            message: `Competitor is ${undercutPct.toFixed(1)}% cheaper (${update.price.toLocaleString('es-CL')} vs ${ourPrice.toLocaleString('es-CL')})`,
            metadata: { undercutPct, competitorPrice: update.price, ourPrice },
          });
        }
      }

      // OUTOFSTOCK check
      if (!update.inStock && update.price !== null) {
        candidates.push({
          type: 'OUTOFSTOCK',
          severity: 'POSITIVE',
          message: `Competitor ${update.competitorId} is out of stock for ${sku}`,
          metadata: { competitorId: update.competitorId },
        });
      }

      // Create alerts (avoid duplicates within 24h)
      let created = 0;
      for (const candidate of candidates) {
        const existing = await query(
          `SELECT id FROM price_alerts
           WHERE sku = $1 AND alert_type = $2 AND competitor_id = $3
           AND resolved_at IS NULL AND created_at > NOW() - INTERVAL '24 hours'`,
          [sku, candidate.type, update.competitorId]
        );

        if (existing.length === 0) {
          await query(
            `INSERT INTO price_alerts (sku, alert_type, competitor_id, severity, message, metadata)
             VALUES ($1, $2, $3, $4, $5, $6)`,
            [sku, candidate.type, update.competitorId, candidate.severity, candidate.message,
             JSON.stringify(candidate.metadata || {})]
          );
          created++;
          logger.info('Alert created', { sku, type: candidate.type, severity: candidate.severity });
        }
      }

      return created;
    } catch (error) {
      logger.error('Error checking alerts', { sku, error });
      return 0;
    }
  }

  /**
   * Run market leader check for all SKUs
   * Marks SKUs where we have the lowest price
   */
  async runMarketLeaderCheck(): Promise<void> {
    try {
      const leaders = await query<{ sku: string }>(
        `SELECT s.sku FROM own_skus s
         JOIN competitor_prices cp ON s.sku = cp.sku
         WHERE s.active = true
         GROUP BY s.sku, s.our_price
         HAVING s.our_price = MIN(cp.competitor_price)`
      );

      for (const { sku } of leaders) {
        const existing = await query(
          `SELECT id FROM price_alerts WHERE sku = $1 AND alert_type = 'MARKET_LEADER'
           AND resolved_at IS NULL AND created_at > NOW() - INTERVAL '24 hours'`, [sku]
        );
        if (existing.length === 0) {
          await query(
            `INSERT INTO price_alerts (sku, alert_type, severity, message)
             VALUES ($1, 'MARKET_LEADER', 'POSITIVE', 'We have the lowest price in the market')`, [sku]
          );
        }
      }
    } catch (error) {
      logger.error('Error running market leader check', { error });
    }
  }
}

export const alertService = new AlertService();
