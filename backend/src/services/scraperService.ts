import axios from 'axios';
import * as cheerio from 'cheerio';
import { upsertCompetitorPrice, refreshAnalytics } from '../db/queries';
import { alertService } from './alertService';
import { query } from '../db/pool';
import { logger } from '../config/logger';

export interface ScraperConfig {
  id: number;
  sku: string;
  competitor_id: number;
  url: string;
  price_selector: string;
  stock_selector: string | null;
  active: boolean;
  last_scraped_at: string | null;
  last_status: string | null;
}

export interface ScrapeResult {
  configId: number;
  sku: string;
  competitorId: number;
  price: number | null;
  inStock: boolean;
  success: boolean;
  error?: string;
}

/** Scrape a single URL and extract price using CSS selector */
async function scrapeUrl(url: string, priceSelector: string, stockSelector: string | null): Promise<{
  price: number | null;
  inStock: boolean;
}> {
  const response = await axios.get(url, {
    timeout: 15000,
    headers: {
      'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'es-CL,es;q=0.9,en;q=0.8',
    },
  });

  const $ = cheerio.load(response.data);

  // Extract price
  let price: number | null = null;
  const priceText = $(priceSelector).first().text().trim();
  if (priceText) {
    // Remove currency symbols, dots (thousands), and convert comma to dot
    const cleaned = priceText
      .replace(/[^0-9.,]/g, '')
      .replace(/\./g, '')     // Remove thousand separators (CLP uses dots)
      .replace(',', '.');     // Convert decimal comma to dot
    price = parseFloat(cleaned);
    if (isNaN(price)) price = null;
  }

  // Extract stock status
  let inStock = true;
  if (stockSelector) {
    const stockEl = $(stockSelector).first();
    if (stockEl.length === 0) {
      inStock = false;
    } else {
      const stockText = stockEl.text().toLowerCase();
      inStock = !stockText.includes('agotado') &&
                !stockText.includes('sin stock') &&
                !stockText.includes('out of stock') &&
                !stockText.includes('no disponible');
    }
  }

  return { price, inStock };
}

/** Run scraping for a batch of configs */
export async function runScrapeJob(configIds?: number[]): Promise<{
  total: number;
  success: number;
  failed: number;
  results: ScrapeResult[];
}> {
  // Get configs to scrape
  let configs: ScraperConfig[];
  if (configIds && configIds.length > 0) {
    configs = await query<ScraperConfig>(
      `SELECT * FROM scraper_configs WHERE id = ANY($1) AND active = true`,
      [configIds]
    );
  } else {
    configs = await query<ScraperConfig>(
      `SELECT * FROM scraper_configs WHERE active = true ORDER BY id`
    );
  }

  const results: ScrapeResult[] = [];
  let success = 0;
  let failed = 0;

  for (const config of configs) {
    try {
      logger.info('Scraping URL', { id: config.id, url: config.url, sku: config.sku });

      const { price, inStock } = await scrapeUrl(config.url, config.price_selector, config.stock_selector);

      // Save to competitor_prices
      await upsertCompetitorPrice(config.sku, config.competitor_id, price, inStock, config.url);

      // Refresh analytics
      await refreshAnalytics(config.sku);

      // Check alerts
      if (price !== null) {
        await alertService.checkAlerts(config.sku, {
          sku: config.sku,
          competitorId: config.competitor_id,
          price,
          inStock,
          url: config.url,
        });
      }

      // Update config status
      await query(
        `UPDATE scraper_configs SET last_scraped_at = NOW(), last_status = 'SUCCESS' WHERE id = $1`,
        [config.id]
      );

      results.push({
        configId: config.id,
        sku: config.sku,
        competitorId: config.competitor_id,
        price,
        inStock,
        success: true,
      });
      success++;

      // Rate limiting: wait 1-2 seconds between requests
      await new Promise((resolve) => setTimeout(resolve, 1000 + Math.random() * 1000));
    } catch (error) {
      const errMsg = (error as Error).message;
      logger.error('Scrape failed', { id: config.id, url: config.url, error: errMsg });

      await query(
        `UPDATE scraper_configs SET last_scraped_at = NOW(), last_status = $2 WHERE id = $1`,
        [config.id, `FAILED: ${errMsg.substring(0, 100)}`]
      );

      results.push({
        configId: config.id,
        sku: config.sku,
        competitorId: config.competitor_id,
        price: null,
        inStock: false,
        success: false,
        error: errMsg,
      });
      failed++;
    }
  }

  // Log to scraper_runs
  await query(
    `INSERT INTO scraper_runs (total_configs, success_count, failed_count, results)
     VALUES ($1, $2, $3, $4)`,
    [configs.length, success, failed, JSON.stringify(results)]
  );

  logger.info('Scrape job completed', { total: configs.length, success, failed });
  return { total: configs.length, success, failed, results };
}

/** Get all scraper configs */
export async function getScraperConfigs() {
  return query<ScraperConfig>(
    `SELECT sc.*, c.name AS competitor_name, s.product_name
     FROM scraper_configs sc
     JOIN competitors c ON sc.competitor_id = c.id
     JOIN own_skus s ON sc.sku = s.sku
     ORDER BY sc.sku, c.priority`
  );
}

/** Create a scraper config */
export async function createScraperConfig(
  sku: string, competitorId: number, url: string, priceSelector: string, stockSelector?: string
) {
  const [row] = await query(
    `INSERT INTO scraper_configs (sku, competitor_id, url, price_selector, stock_selector)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [sku, competitorId, url, priceSelector, stockSelector || null]
  );
  return row;
}

/** Update a scraper config */
export async function updateScraperConfig(
  id: number, data: { url?: string; priceSelector?: string; stockSelector?: string; active?: boolean }
) {
  const fields: string[] = [];
  const values: unknown[] = [];
  let idx = 1;

  if (data.url !== undefined) { fields.push(`url = $${idx++}`); values.push(data.url); }
  if (data.priceSelector !== undefined) { fields.push(`price_selector = $${idx++}`); values.push(data.priceSelector); }
  if (data.stockSelector !== undefined) { fields.push(`stock_selector = $${idx++}`); values.push(data.stockSelector); }
  if (data.active !== undefined) { fields.push(`active = $${idx++}`); values.push(data.active); }

  if (fields.length === 0) return null;

  values.push(id);
  const [row] = await query(
    `UPDATE scraper_configs SET ${fields.join(', ')} WHERE id = $${idx} RETURNING *`,
    values
  );
  return row;
}

/** Delete a scraper config */
export async function deleteScraperConfig(id: number) {
  const [row] = await query(`DELETE FROM scraper_configs WHERE id = $1 RETURNING id`, [id]);
  return row;
}

/** Get scraper run history */
export async function getScraperHistory(limit = 20) {
  return query(
    `SELECT * FROM scraper_runs ORDER BY started_at DESC LIMIT $1`,
    [limit]
  );
}
