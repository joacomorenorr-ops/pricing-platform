import { query } from './pool';

// ============================================================
// SKU QUERIES
// ============================================================

/** Get paginated SKUs with analytics */
export async function getSkus(page: number, limit: number, search?: string, category?: string) {
  const offset = (page - 1) * limit;
  const params: unknown[] = [limit, offset];
  let whereClause = 'WHERE s.active = true';

  if (search) {
    params.push(`%${search}%`);
    whereClause += ` AND (s.sku ILIKE $${params.length} OR s.product_name ILIKE $${params.length})`;
  }
  if (category) {
    params.push(category);
    whereClause += ` AND s.category = $${params.length}`;
  }

  const [countResult] = await query<{ total: string }>(
    `SELECT COUNT(*) AS total FROM own_skus s ${whereClause}`,
    params.slice(2)
  );

  const rows = await query(
    `SELECT s.sku, s.product_name, s.category, s.our_price, s.cost, s.stock,
            pa.avg_price, pa.min_price, pa.max_price, pa.market_position, pa.competitor_count,
            ROUND(((s.our_price - s.cost) / NULLIF(s.our_price, 0)) * 100, 2) AS margin_pct
     FROM own_skus s
     LEFT JOIN price_analytics pa ON s.sku = pa.sku
     ${whereClause}
     ORDER BY s.sku
     LIMIT $1 OFFSET $2`,
    params
  );

  return { rows, total: parseInt(countResult?.total || '0', 10) };
}

/** Get single SKU by ID */
export async function getSkuById(sku: string) {
  const [row] = await query(`
    SELECT s.*, pa.avg_price, pa.min_price, pa.max_price, pa.volatility,
           pa.market_position, pa.competitor_count,
           ROUND(((s.our_price - s.cost) / NULLIF(s.our_price, 0)) * 100, 2) AS margin_pct
    FROM own_skus s
    LEFT JOIN price_analytics pa ON s.sku = pa.sku
    WHERE s.sku = $1 AND s.active = true`, [sku]);
  return row;
}

/** Get full comparison for a SKU */
export async function getSkuComparison(sku: string) {
  return query(`
    SELECT c.id AS competitor_id, c.name AS competitor_name, c.domain,
           cp.competitor_price, cp.in_stock, cp.url, cp.scraped_at,
           s.our_price,
           ROUND(((s.our_price - cp.competitor_price) / NULLIF(s.our_price, 0)) * 100, 2) AS diff_pct
    FROM competitors c
    LEFT JOIN competitor_prices cp ON c.id = cp.competitor_id AND cp.sku = $1
    CROSS JOIN (SELECT our_price FROM own_skus WHERE sku = $1) s
    WHERE c.active = true
    ORDER BY c.priority, cp.competitor_price ASC NULLS LAST`, [sku]);
}

/** Upsert competitor price */
export async function upsertCompetitorPrice(
  sku: string, competitorId: number, price: number | null, inStock: boolean, url?: string
) {
  return query(`
    INSERT INTO competitor_prices (sku, competitor_id, competitor_price, in_stock, url, scraped_at)
    VALUES ($1, $2, $3, $4, $5, NOW())
    ON CONFLICT (sku, competitor_id)
    DO UPDATE SET
      competitor_price = EXCLUDED.competitor_price,
      in_stock = EXCLUDED.in_stock,
      url = COALESCE(EXCLUDED.url, competitor_prices.url),
      scraped_at = NOW()`,
    [sku, competitorId, price, inStock, url || null]
  );
}

// ============================================================
// COMPETITOR QUERIES
// ============================================================

/** Get all active competitors */
export async function getCompetitors(activeOnly = true) {
  const where = activeOnly ? 'WHERE active = true' : '';
  return query(`SELECT * FROM competitors ${where} ORDER BY priority, name`);
}

/** Insert a new competitor */
export async function createCompetitor(name: string, domain: string, priority: number) {
  const [row] = await query(`
    INSERT INTO competitors (name, domain, priority)
    VALUES ($1, $2, $3)
    RETURNING *`, [name, domain, priority]);
  return row;
}

// ============================================================
// ANALYTICS QUERIES
// ============================================================

/** Get dashboard KPIs */
export async function getDashboardKPIs() {
  const [kpis] = await query(`
    SELECT
      (SELECT COUNT(*) FROM own_skus WHERE active = true) AS total_skus,
      (SELECT COUNT(*) FROM competitors WHERE active = true) AS total_competitors,
      (SELECT COUNT(*) FROM price_alerts WHERE resolved_at IS NULL) AS open_alerts,
      (SELECT COUNT(*) FROM price_alerts WHERE resolved_at IS NULL AND severity = 'HIGH') AS high_alerts,
      (SELECT COUNT(*) FROM own_skus s
       JOIN price_analytics pa ON s.sku = pa.sku
       WHERE pa.market_position = 'LOWEST') AS market_leader_skus,
      (SELECT COUNT(*) FROM own_skus s
       JOIN price_analytics pa ON s.sku = pa.sku
       WHERE pa.market_position = 'EXPENSIVE') AS expensive_skus,
      (SELECT ROUND(AVG(((our_price - cost) / NULLIF(our_price, 0)) * 100), 2)
       FROM own_skus WHERE active = true) AS avg_margin_pct`);
  return kpis;
}

/** Get top 100 risk SKUs */
export async function getRiskSkus(limit = 100) {
  return query(`SELECT * FROM v_risk_skus LIMIT $1`, [limit]);
}

/** Get market position for a SKU */
export async function getMarketPosition(sku: string) {
  const [row] = await query(`
    SELECT s.sku, s.product_name, s.our_price,
           pa.avg_price, pa.min_price, pa.max_price, pa.market_position,
           pa.volatility, pa.competitor_count,
           ROUND(((s.our_price - pa.min_price) / NULLIF(pa.min_price, 0)) * 100, 2) AS vs_cheapest_pct,
           ROUND(((s.our_price - pa.avg_price) / NULLIF(pa.avg_price, 0)) * 100, 2) AS vs_avg_pct
    FROM own_skus s
    LEFT JOIN price_analytics pa ON s.sku = pa.sku
    WHERE s.sku = $1`, [sku]);
  return row;
}

/** Get price trends for last N days */
export async function getPriceTrends(sku: string, days = 7) {
  return query(`
    SELECT
      time_bucket('1 day', time) AS day,
      competitor_id,
      AVG(price) AS avg_price,
      MIN(price) AS min_price,
      MAX(price) AS max_price
    FROM price_history
    WHERE sku = $1 AND time >= NOW() - ($2 || ' days')::INTERVAL
    GROUP BY day, competitor_id
    ORDER BY day ASC, competitor_id`, [sku, days]);
}

// ============================================================
// ALERT QUERIES
// ============================================================

/** Get alerts with optional filters */
export async function getAlerts(page: number, limit: number, severity?: string, resolved?: boolean) {
  const offset = (page - 1) * limit;
  const params: unknown[] = [limit, offset];
  let where = 'WHERE 1=1';

  if (severity) { params.push(severity); where += ` AND pa.severity = $${params.length}`; }
  if (resolved !== undefined) {
    where += resolved ? ' AND pa.resolved_at IS NOT NULL' : ' AND pa.resolved_at IS NULL';
  }

  return query(`
    SELECT pa.*, s.product_name, c.name AS competitor_name
    FROM price_alerts pa
    JOIN own_skus s ON pa.sku = s.sku
    LEFT JOIN competitors c ON pa.competitor_id = c.id
    ${where}
    ORDER BY pa.created_at DESC
    LIMIT $1 OFFSET $2`, params);
}

/** Resolve an alert */
export async function resolveAlert(id: number) {
  const [row] = await query(`
    UPDATE price_alerts SET resolved_at = NOW()
    WHERE id = $1 AND resolved_at IS NULL
    RETURNING *`, [id]);
  return row;
}

/** Delete an alert */
export async function deleteAlert(id: number) {
  const [row] = await query(`DELETE FROM price_alerts WHERE id = $1 RETURNING id`, [id]);
  return row;
}

/** Refresh price analytics for a SKU */
export async function refreshAnalytics(sku: string) {
  return query(`
    INSERT INTO price_analytics (sku, avg_price, min_price, max_price, volatility, market_position, competitor_count, updated_at)
    SELECT
      s.sku,
      AVG(cp.competitor_price),
      MIN(cp.competitor_price),
      MAX(cp.competitor_price),
      STDDEV(cp.competitor_price),
      CASE
        WHEN s.our_price <= MIN(cp.competitor_price) THEN 'LOWEST'
        WHEN s.our_price <= AVG(cp.competitor_price) * 1.05 THEN 'COMPETITIVE'
        ELSE 'EXPENSIVE'
      END,
      COUNT(DISTINCT cp.competitor_id),
      NOW()
    FROM own_skus s
    JOIN competitor_prices cp ON s.sku = cp.sku
    WHERE s.sku = $1 AND cp.competitor_price IS NOT NULL
    GROUP BY s.sku, s.our_price
    ON CONFLICT (sku) DO UPDATE SET
      avg_price = EXCLUDED.avg_price,
      min_price = EXCLUDED.min_price,
      max_price = EXCLUDED.max_price,
      volatility = EXCLUDED.volatility,
      market_position = EXCLUDED.market_position,
      competitor_count = EXCLUDED.competitor_count,
      updated_at = NOW()`, [sku]);
}
