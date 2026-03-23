-- Enable TimescaleDB extension
CREATE EXTENSION IF NOT EXISTS timescaledb CASCADE;

-- ============================================================
-- COMPETITORS TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS competitors (
    id          SERIAL PRIMARY KEY,
    name        VARCHAR(100) NOT NULL UNIQUE,
    domain      VARCHAR(255) NOT NULL,
    priority    SMALLINT NOT NULL DEFAULT 5 CHECK (priority BETWEEN 1 AND 10),
    active      BOOLEAN NOT NULL DEFAULT true,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- OWN SKUs TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS own_skus (
    sku           VARCHAR(50) PRIMARY KEY,
    product_name  VARCHAR(255) NOT NULL,
    category      VARCHAR(100),
    cost          NUMERIC(12, 2) NOT NULL DEFAULT 0,
    our_price     NUMERIC(12, 2) NOT NULL,
    stock         INTEGER NOT NULL DEFAULT 0,
    active        BOOLEAN NOT NULL DEFAULT true,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- COMPETITOR PRICES (latest snapshot)
-- ============================================================
CREATE TABLE IF NOT EXISTS competitor_prices (
    id              SERIAL PRIMARY KEY,
    sku             VARCHAR(50) NOT NULL REFERENCES own_skus(sku) ON DELETE CASCADE,
    competitor_id   INTEGER NOT NULL REFERENCES competitors(id) ON DELETE CASCADE,
    competitor_price NUMERIC(12, 2),
    in_stock        BOOLEAN NOT NULL DEFAULT true,
    url             TEXT,
    scraped_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (sku, competitor_id)
);

-- ============================================================
-- PRICE HISTORY (TimescaleDB hypertable)
-- ============================================================
CREATE TABLE IF NOT EXISTS price_history (
    time            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    sku             VARCHAR(50) NOT NULL,
    competitor_id   INTEGER NOT NULL,
    price           NUMERIC(12, 2),
    in_stock        BOOLEAN DEFAULT true
);

-- Convert to hypertable (partitioned by time, 7-day chunks)
SELECT create_hypertable('price_history', 'time', chunk_time_interval => INTERVAL '7 days', if_not_exists => TRUE);

-- ============================================================
-- PRICE ALERTS
-- ============================================================
CREATE TABLE IF NOT EXISTS price_alerts (
    id              SERIAL PRIMARY KEY,
    sku             VARCHAR(50) NOT NULL REFERENCES own_skus(sku) ON DELETE CASCADE,
    alert_type      VARCHAR(30) NOT NULL CHECK (alert_type IN ('UNDERCUT','OUTOFSTOCK','SPIKE','TREND_DOWN','MARKET_LEADER')),
    competitor_id   INTEGER REFERENCES competitors(id) ON DELETE SET NULL,
    severity        VARCHAR(10) NOT NULL CHECK (severity IN ('HIGH','MEDIUM','LOW','POSITIVE')),
    message         TEXT,
    metadata        JSONB DEFAULT '{}',
    resolved_at     TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- PRICE ANALYTICS (materialized summary)
-- ============================================================
CREATE TABLE IF NOT EXISTS price_analytics (
    sku             VARCHAR(50) PRIMARY KEY REFERENCES own_skus(sku) ON DELETE CASCADE,
    avg_price       NUMERIC(12, 2),
    min_price       NUMERIC(12, 2),
    max_price       NUMERIC(12, 2),
    volatility      NUMERIC(8, 4),
    market_position VARCHAR(20) CHECK (market_position IN ('LOWEST','COMPETITIVE','EXPENSIVE')),
    competitor_count INTEGER DEFAULT 0,
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- SCRAPER CONFIGS (URL + selectors per competitor/SKU)
-- ============================================================
CREATE TABLE IF NOT EXISTS scraper_configs (
    id              SERIAL PRIMARY KEY,
    sku             VARCHAR(50) NOT NULL REFERENCES own_skus(sku) ON DELETE CASCADE,
    competitor_id   INTEGER NOT NULL REFERENCES competitors(id) ON DELETE CASCADE,
    url             TEXT NOT NULL,
    price_selector  VARCHAR(255) NOT NULL,
    stock_selector  VARCHAR(255),
    active          BOOLEAN NOT NULL DEFAULT true,
    last_scraped_at TIMESTAMPTZ,
    last_status     VARCHAR(200),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (sku, competitor_id)
);

-- ============================================================
-- SCRAPER RUNS (execution history)
-- ============================================================
CREATE TABLE IF NOT EXISTS scraper_runs (
    id              SERIAL PRIMARY KEY,
    started_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    total_configs   INTEGER NOT NULL DEFAULT 0,
    success_count   INTEGER NOT NULL DEFAULT 0,
    failed_count    INTEGER NOT NULL DEFAULT 0,
    results         JSONB DEFAULT '[]'
);

-- ============================================================
-- INDEXES
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_competitor_prices_sku ON competitor_prices(sku);
CREATE INDEX IF NOT EXISTS idx_competitor_prices_competitor ON competitor_prices(competitor_id);
CREATE INDEX IF NOT EXISTS idx_price_history_sku ON price_history(sku, time DESC);
CREATE INDEX IF NOT EXISTS idx_price_history_competitor ON price_history(competitor_id, time DESC);
CREATE INDEX IF NOT EXISTS idx_price_alerts_sku ON price_alerts(sku);
CREATE INDEX IF NOT EXISTS idx_price_alerts_severity ON price_alerts(severity) WHERE resolved_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_price_alerts_unresolved ON price_alerts(created_at DESC) WHERE resolved_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_own_skus_category ON own_skus(category);

-- ============================================================
-- VIEWS
-- ============================================================

-- v_sku_comparison: full comparison per SKU
CREATE OR REPLACE VIEW v_sku_comparison AS
SELECT
    s.sku,
    s.product_name,
    s.category,
    s.our_price,
    s.cost,
    s.stock,
    cp.competitor_id,
    c.name AS competitor_name,
    cp.competitor_price,
    cp.in_stock AS competitor_in_stock,
    cp.scraped_at,
    ROUND(((s.our_price - cp.competitor_price) / NULLIF(s.our_price, 0)) * 100, 2) AS price_diff_pct,
    ROUND(((s.our_price - s.cost) / NULLIF(s.our_price, 0)) * 100, 2) AS our_margin_pct
FROM own_skus s
LEFT JOIN competitor_prices cp ON s.sku = cp.sku
LEFT JOIN competitors c ON cp.competitor_id = c.id
WHERE s.active = true;

-- v_risk_skus: SKUs that are underpriced or at risk
CREATE OR REPLACE VIEW v_risk_skus AS
SELECT
    s.sku,
    s.product_name,
    s.category,
    s.our_price,
    MIN(cp.competitor_price) AS min_competitor_price,
    MAX(cp.competitor_price) AS max_competitor_price,
    AVG(cp.competitor_price) AS avg_competitor_price,
    COUNT(DISTINCT cp.competitor_id) AS competitor_count,
    COUNT(CASE WHEN cp.competitor_price < s.our_price THEN 1 END) AS undercut_count,
    ROUND(((s.our_price - MIN(cp.competitor_price)) / NULLIF(s.our_price, 0)) * 100, 2) AS max_undercut_pct,
    pa.market_position,
    pa.volatility
FROM own_skus s
JOIN competitor_prices cp ON s.sku = cp.sku
LEFT JOIN price_analytics pa ON s.sku = pa.sku
WHERE s.active = true
  AND cp.competitor_price IS NOT NULL
GROUP BY s.sku, s.product_name, s.category, s.our_price, pa.market_position, pa.volatility
HAVING COUNT(CASE WHEN cp.competitor_price < s.our_price THEN 1 END) > 0
ORDER BY max_undercut_pct DESC;

-- ============================================================
-- TRIGGERS: auto-update updated_at
-- ============================================================
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ language 'plpgsql';

CREATE TRIGGER update_own_skus_updated_at BEFORE UPDATE ON own_skus
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_competitors_updated_at BEFORE UPDATE ON competitors
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- TimescaleDB policies
DO $$
BEGIN
    PERFORM add_compression_policy('price_history', INTERVAL '30 days', if_not_exists => TRUE);
EXCEPTION
    WHEN OTHERS THEN
        RAISE NOTICE 'Skipping compression policy for price_history: %', SQLERRM;
END
$$;

DO $$
BEGIN
    PERFORM add_retention_policy('price_history', INTERVAL '2 years', if_not_exists => TRUE);
EXCEPTION
    WHEN OTHERS THEN
        RAISE NOTICE 'Skipping retention policy for price_history: %', SQLERRM;
END
$$;
