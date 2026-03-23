-- ============================================================
-- SEED DATA: 7 competitors + 10 SKUs
-- ============================================================

-- Competitors
INSERT INTO competitors (name, domain, priority, active) VALUES
    ('CompetidorA', 'www.competidora.cl', 1, true),
    ('CompetidorB', 'www.competidorb.cl', 2, true),
    ('CompetidorC', 'www.competidorc.cl', 2, true),
    ('CompetidorD', 'www.competidord.cl', 3, true),
    ('CompetidorE', 'www.competidore.cl', 3, true),
    ('CompetidorF', 'www.competidorf.cl', 4, true),
    ('CompetidorG', 'www.competidorg.cl', 5, true)
ON CONFLICT (name) DO NOTHING;

-- Own SKUs (10 example SKUs)
INSERT INTO own_skus (sku, product_name, category, cost, our_price, stock) VALUES
    ('SKU-001', 'Neumático 205/55 R16 91V', 'Neumáticos', 45000, 69990, 150),
    ('SKU-002', 'Neumático 195/65 R15 91H', 'Neumáticos', 38000, 59990, 200),
    ('SKU-003', 'Neumático 225/45 R17 91W', 'Neumáticos', 62000, 89990, 80),
    ('SKU-004', 'Llanta Aluminio 16x7 5x114.3', 'Llantas', 35000, 54990, 60),
    ('SKU-005', 'Llanta Aluminio 17x7.5 5x120', 'Llantas', 48000, 74990, 45),
    ('SKU-006', 'Kit Suspensión Delantera Toyota', 'Suspensión', 28000, 44990, 30),
    ('SKU-007', 'Amortiguador Trasero Nissan', 'Suspensión', 22000, 34990, 55),
    ('SKU-008', 'Pastillas Freno Delantero Honda', 'Frenos', 15000, 24990, 120),
    ('SKU-009', 'Aceite Motor 5W-30 4L Sintético', 'Lubricantes', 18000, 28990, 300),
    ('SKU-010', 'Filtro Aire Volkswagen Golf', 'Filtros', 8000, 14990, 90)
ON CONFLICT (sku) DO NOTHING;

-- Competitor prices for each SKU
INSERT INTO competitor_prices (sku, competitor_id, competitor_price, in_stock, url) VALUES
    -- SKU-001
    ('SKU-001', 1, 67990, true, 'https://www.competidora.cl/neumatico-205-55-r16'),
    ('SKU-001', 2, 71990, true, 'https://www.competidorb.cl/p/sku001'),
    ('SKU-001', 3, 65990, true, 'https://www.competidorc.cl/neumaticos/sku001'),
    ('SKU-001', 4, 72990, false, 'https://www.competidord.cl/sku001'),
    ('SKU-001', 5, 68990, true, 'https://www.competidore.cl/sku001'),
    ('SKU-001', 6, 66990, true, NULL),
    ('SKU-001', 7, 70990, true, NULL),
    -- SKU-002
    ('SKU-002', 1, 57990, true, NULL),
    ('SKU-002', 2, 61990, true, NULL),
    ('SKU-002', 3, 58990, true, NULL),
    ('SKU-002', 4, 62990, true, NULL),
    ('SKU-002', 5, 56990, true, NULL),
    ('SKU-002', 6, 63990, false, NULL),
    ('SKU-002', 7, 60990, true, NULL),
    -- SKU-003
    ('SKU-003', 1, 92990, true, NULL),
    ('SKU-003', 2, 88990, true, NULL),
    ('SKU-003', 3, 91990, false, NULL),
    ('SKU-003', 4, 87990, true, NULL),
    ('SKU-003', 5, 90990, true, NULL),
    -- SKU-004
    ('SKU-004', 1, 52990, true, NULL),
    ('SKU-004', 2, 55990, true, NULL),
    ('SKU-004', 3, 51990, true, NULL),
    ('SKU-004', 4, 56990, true, NULL),
    ('SKU-004', 5, 53990, false, NULL),
    -- SKU-005
    ('SKU-005', 1, 77990, true, NULL),
    ('SKU-005', 2, 73990, true, NULL),
    ('SKU-005', 3, 78990, true, NULL),
    ('SKU-005', 4, 75990, true, NULL),
    -- SKU-006
    ('SKU-006', 1, 42990, true, NULL),
    ('SKU-006', 2, 46990, true, NULL),
    ('SKU-006', 3, 41990, true, NULL),
    -- SKU-007
    ('SKU-007', 1, 33990, true, NULL),
    ('SKU-007', 2, 36990, true, NULL),
    ('SKU-007', 3, 32990, true, NULL),
    -- SKU-008
    ('SKU-008', 1, 23990, true, NULL),
    ('SKU-008', 2, 26990, true, NULL),
    ('SKU-008', 3, 22990, true, NULL),
    -- SKU-009
    ('SKU-009', 1, 27990, true, NULL),
    ('SKU-009', 2, 30990, true, NULL),
    ('SKU-009', 3, 26990, true, NULL),
    -- SKU-010
    ('SKU-010', 1, 13990, true, NULL),
    ('SKU-010', 2, 15990, true, NULL),
    ('SKU-010', 3, 12990, true, NULL)
ON CONFLICT (sku, competitor_id) DO NOTHING;

-- Price history (last 7 days for SKU-001)
INSERT INTO price_history (time, sku, competitor_id, price, in_stock)
SELECT
    NOW() - (n || ' days')::INTERVAL,
    'SKU-001',
    (ARRAY[1,2,3,4,5])[((n % 5) + 1)],
    (65000 + (random() * 10000))::NUMERIC(12,2),
    true
FROM generate_series(0, 6) AS n;

-- Seed initial analytics
INSERT INTO price_analytics (sku, avg_price, min_price, max_price, volatility, market_position, competitor_count)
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
    COUNT(DISTINCT cp.competitor_id)
FROM own_skus s
JOIN competitor_prices cp ON s.sku = cp.sku
WHERE cp.competitor_price IS NOT NULL
GROUP BY s.sku, s.our_price
ON CONFLICT (sku) DO UPDATE SET
    avg_price = EXCLUDED.avg_price,
    min_price = EXCLUDED.min_price,
    max_price = EXCLUDED.max_price,
    volatility = EXCLUDED.volatility,
    market_position = EXCLUDED.market_position,
    competitor_count = EXCLUDED.competitor_count,
    updated_at = NOW();

-- Seed some sample alerts
INSERT INTO price_alerts (sku, alert_type, competitor_id, severity, message) VALUES
    ('SKU-001', 'UNDERCUT', 3, 'HIGH', 'CompetidorC está vendiendo 5.7% más barato'),
    ('SKU-002', 'UNDERCUT', 5, 'HIGH', 'CompetidorE está vendiendo 5.0% más barato'),
    ('SKU-003', 'MARKET_LEADER', NULL, 'POSITIVE', 'SKU-003 es el precio más bajo del mercado'),
    ('SKU-009', 'UNDERCUT', 3, 'MEDIUM', 'CompetidorC está vendiendo 6.9% más barato');
