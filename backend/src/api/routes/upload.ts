import { Router, Request, Response, NextFunction } from 'express';
import multer from 'multer';
import * as XLSX from 'xlsx';
import { processPriceBatch, PriceUpdatePayload } from '../../services/priceService';
import { query } from '../../db/pool';
import { refreshAnalytics } from '../../db/queries';
import { logger } from '../../config/logger';

const router = Router();

// Multer config: 20MB max, memory storage, accept anything
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
});

/** Parse uploaded file (CSV or Excel) into array of objects */
function parseFile(buffer: Buffer): Record<string, unknown>[] {
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const sheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  return XLSX.utils.sheet_to_json(sheet);
}

/** Parse multi-sheet XLSX: each sheet = one competitor */
function parseMultiSheetFile(buffer: Buffer): { sheetName: string; rows: Record<string, unknown>[] }[] {
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const result: { sheetName: string; rows: Record<string, unknown>[] }[] = [];

  for (const sheetName of workbook.SheetNames) {
    // Skip summary/total sheets
    if (sheetName.toLowerCase() === 'todos' || sheetName.toLowerCase() === 'resumen') continue;

    const sheet = workbook.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);
    if (rows.length > 0) {
      result.push({ sheetName, rows });
    }
  }

  return result;
}

/**
 * Try to find a competitor ID by name/sheet-name.
 * Creates the competitor if it doesn't exist.
 */
async function resolveCompetitorId(sheetName: string): Promise<number> {
  // Normalize the name: replace underscores with spaces, title case
  const normalizedName = sheetName.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

  // Try to find existing competitor by name (case-insensitive)
  const existing = await query<{ id: number }>(
    `SELECT id FROM competitors WHERE LOWER(REPLACE(name, ' ', '')) = LOWER(REPLACE($1, ' ', ''))
     OR LOWER(REPLACE(name, ' ', '_')) = LOWER($2)
     LIMIT 1`,
    [normalizedName, sheetName.toLowerCase()]
  );

  if (existing.length > 0) {
    return existing[0].id;
  }

  // Create new competitor
  const [newComp] = await query<{ id: number }>(
    `INSERT INTO competitors (name, domain, priority) VALUES ($1, $2, 99) RETURNING id`,
    [normalizedName, sheetName.toLowerCase().replace(/_/g, '') + '.cl']
  );

  logger.info('Auto-created competitor from sheet name', { sheetName, normalizedName, id: newComp.id });
  return newComp.id;
}

/**
 * Extract price from various column name patterns
 */
function extractPrice(row: Record<string, unknown>): number | null {
  // Try common column names for price
  const priceKeys = [
    'price', 'Price', 'precio', 'Precio', 'PRECIO',
    'PRECIO LISTA', 'precio_lista', 'PRECIO_LISTA', 'PrecioLista',
    'PRECIO OFE', 'PRECIO_OFE', 'precio_ofe', 'PrecioOfe', 'PrecioOferta',
    'PRECIO OFERTA', 'precio_oferta',
    'competitor_price', 'competitorPrice',
  ];

  for (const key of priceKeys) {
    if (row[key] !== undefined && row[key] !== null && row[key] !== '') {
      const val = parseFloat(String(row[key]).replace(/[^0-9.,]/g, '').replace(/\./g, '').replace(',', '.'));
      if (!isNaN(val) && val > 0) return Math.round(val);
    }
  }

  // Also try keys that contain "precio" or "price"
  for (const key of Object.keys(row)) {
    const lk = key.toLowerCase();
    if ((lk.includes('precio') || lk.includes('price')) && !lk.includes('transferencia')) {
      const val = parseFloat(String(row[key]).replace(/[^0-9.,]/g, '').replace(/\./g, '').replace(',', '.'));
      if (!isNaN(val) && val > 0) return Math.round(val);
    }
  }

  return null;
}

/**
 * Extract SKU from various column name patterns
 */
function extractSku(row: Record<string, unknown>): string {
  const skuKeys = ['sku', 'SKU', 'Sku', 'codigo', 'Codigo', 'CODIGO', 'code', 'Code', 'CODE', 'CÓDIGO'];
  for (const key of skuKeys) {
    if (row[key] !== undefined && row[key] !== null && String(row[key]).trim()) {
      return String(row[key]).trim();
    }
  }

  // Also try keys containing "sku" or "codigo"
  for (const key of Object.keys(row)) {
    const lk = key.toLowerCase();
    if (lk.includes('sku') || lk.includes('codigo') || lk === 'code') {
      const val = String(row[key] || '').trim();
      if (val) return val;
    }
  }

  return '';
}

/**
 * Extract product name from row
 */
function extractProductName(row: Record<string, unknown>): string {
  // Try explicit product name columns
  const nameKeys = ['product_name', 'nombre', 'Nombre', 'NOMBRE', 'ProductName', 'MODELO', 'modelo', 'Modelo'];
  for (const key of nameKeys) {
    if (row[key] !== undefined && row[key] !== null && String(row[key]).trim()) {
      return String(row[key]).trim();
    }
  }

  // Build name from MARCA + MODELO + MEDIDAS if available
  const parts: string[] = [];
  const marca = row['MARCA'] || row['marca'] || row['Marca'] || '';
  const modelo = row['MODELO'] || row['modelo'] || row['Modelo'] || '';
  const medidas = row['MEDIDAS TEXTO'] || row['MEDIDAS_TEXTO'] || row['medidas'] || '';

  if (marca) parts.push(String(marca).trim());
  if (modelo) parts.push(String(modelo).trim());
  if (medidas) parts.push(String(medidas).trim());

  return parts.join(' ') || 'Producto sin nombre';
}

/**
 * POST /api/upload/prices
 * Upload CSV/Excel with competitor prices
 * Supports two formats:
 *   1) Simple: columns sku, competitorId, price, inStock
 *   2) Multi-sheet XLSX: each sheet = competitor, columns SKU + PRECIO
 */
router.post(
  '/prices',
  upload.single('file'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const file = (req as any).file;
      if (!file) {
        res.status(400).json({ success: false, error: 'No se recibió ningún archivo' });
        return;
      }

      logger.info('Price upload received', {
        filename: file.originalname,
        mimetype: file.mimetype,
        size: file.size,
      });

      const isExcel = file.originalname.match(/\.(xlsx|xls)$/i);
      let workbook: XLSX.WorkBook;

      try {
        workbook = XLSX.read(file.buffer, { type: 'buffer' });
      } catch (parseErr) {
        res.status(400).json({
          success: false,
          error: `Error al leer el archivo: ${(parseErr as Error).message}`,
        });
        return;
      }

      // Detect mode: multi-sheet (each sheet = competitor) vs single-sheet
      const sheetCount = workbook.SheetNames.length;
      const isMultiSheet = isExcel && sheetCount > 1;

      let totalProcessed = 0;
      let totalErrors = 0;
      let totalAlerts = 0;
      const allParseErrors: { row: number; sheet?: string; error: string }[] = [];
      const sheetSummaries: { sheet: string; competitorId: number; rows: number; processed: number }[] = [];

      if (isMultiSheet) {
        // MULTI-SHEET MODE: each sheet is a competitor
        logger.info(`Multi-sheet mode: ${sheetCount} sheets detected`, {
          sheets: workbook.SheetNames,
        });

        for (const sheetName of workbook.SheetNames) {
          if (sheetName.toLowerCase() === 'todos' || sheetName.toLowerCase() === 'resumen') continue;

          const sheet = workbook.Sheets[sheetName];
          const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);
          if (rows.length === 0) continue;

          // Resolve competitor from sheet name
          let competitorId: number;
          try {
            competitorId = await resolveCompetitorId(sheetName);
          } catch (err) {
            allParseErrors.push({ sheet: sheetName, row: 0, error: `No se pudo resolver competidor: ${(err as Error).message}` });
            continue;
          }

          const updates: PriceUpdatePayload[] = [];
          let sheetProcessed = 0;

          for (let i = 0; i < rows.length; i++) {
            const row = rows[i];
            const sku = extractSku(row);
            const price = extractPrice(row);

            if (!sku) {
              // Skip rows without SKU silently (headers, empty rows)
              continue;
            }

            // Check if SKU exists in own_skus, if not create it
            const existingSku = await query<{ sku: string }>(
              `SELECT sku FROM own_skus WHERE sku = $1`,
              [sku]
            );

            if (existingSku.length === 0) {
              // Auto-create SKU from the data
              const productName = extractProductName(row);
              const category = String(row['category'] || row['CATEGORIA'] || row['categoria'] || '').trim() || null;
              try {
                await query(
                  `INSERT INTO own_skus (sku, product_name, category, our_price, cost, stock)
                   VALUES ($1, $2, $3, $4, 0, 0)
                   ON CONFLICT (sku) DO NOTHING`,
                  [sku, productName, category, price || 0]
                );
              } catch {
                // SKU might already exist from another sheet, ignore
              }
            }

            updates.push({
              sku,
              competitorId,
              price,
              inStock: price !== null && price > 0,
              url: undefined,
            });
            sheetProcessed++;
          }

          if (updates.length > 0) {
            const result = await processPriceBatch(updates);
            totalProcessed += result.processed;
            totalErrors += result.errors;
            totalAlerts += result.alerts;
            sheetSummaries.push({
              sheet: sheetName,
              competitorId,
              rows: rows.length,
              processed: result.processed,
            });
          }
        }
      } else {
        // SINGLE-SHEET MODE: simple format or auto-detect
        const sheet = workbook.Sheets[workbook.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);

        if (rows.length === 0) {
          res.status(400).json({ success: false, error: 'El archivo está vacío' });
          return;
        }

        // Check if it has competitorId column (simple format)
        const firstRow = rows[0];
        const hasCompetitorId = firstRow.competitorId !== undefined
          || firstRow.competitor_id !== undefined
          || firstRow.CompetitorId !== undefined;

        const updates: PriceUpdatePayload[] = [];

        for (let i = 0; i < rows.length; i++) {
          const row = rows[i];
          const sku = extractSku(row);
          const price = extractPrice(row);

          if (!sku) {
            allParseErrors.push({ row: i + 2, error: 'SKU vacío' });
            continue;
          }

          let competitorId: number;
          if (hasCompetitorId) {
            competitorId = parseInt(String(row.competitorId || row.competitor_id || row.CompetitorId || '0'), 10);
          } else {
            // Try to get competitor from column or default to 1
            competitorId = parseInt(String(row.competitorId || row.competitor_id || '1'), 10);
          }

          if (!competitorId || isNaN(competitorId)) {
            allParseErrors.push({ row: i + 2, error: 'competitorId inválido' });
            continue;
          }

          const inStockRaw = row.inStock ?? row.in_stock ?? row.InStock ?? row.stock ?? true;
          const inStock = String(inStockRaw).toLowerCase() !== 'false' && String(inStockRaw) !== '0';
          const url = String(row.url || row.URL || row.Url || '').trim() || undefined;

          updates.push({ sku, competitorId, price, inStock, url });
        }

        if (updates.length > 0) {
          const result = await processPriceBatch(updates);
          totalProcessed = result.processed;
          totalErrors = result.errors;
          totalAlerts = result.alerts;
        }
      }

      logger.info('Upload completed', {
        mode: isMultiSheet ? 'multi-sheet' : 'single-sheet',
        totalProcessed,
        totalErrors,
        totalAlerts,
        sheets: sheetSummaries.length,
      });

      res.json({
        success: true,
        data: {
          mode: isMultiSheet ? 'multi-sheet' : 'single-sheet',
          sheetsProcessed: sheetSummaries.length || 1,
          sheetSummaries: sheetSummaries.length > 0 ? sheetSummaries : undefined,
          processed: totalProcessed,
          errors: totalErrors,
          alerts: totalAlerts,
          parseErrors: allParseErrors.slice(0, 30),
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * POST /api/upload/own-skus
 * Upload CSV/Excel to create/update own SKUs
 * Expected columns: sku, product_name, category, cost, our_price, stock
 */
router.post(
  '/own-skus',
  upload.single('file'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const file = (req as any).file;
      if (!file) {
        res.status(400).json({ success: false, error: 'No se recibió ningún archivo' });
        return;
      }

      const rows = parseFile(file.buffer);
      if (rows.length === 0) {
        res.status(400).json({ success: false, error: 'El archivo está vacío' });
        return;
      }

      let processed = 0;
      let errorCount = 0;
      const errors: { row: number; error: string }[] = [];

      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const sku = extractSku(row);
        const productName = extractProductName(row);
        const category = String(row.category || row.categoria || row.Categoria || row.CATEGORIA || '').trim() || null;
        const cost = parseFloat(String(row.cost || row.costo || row.Costo || row.COSTO || '0'));
        const ourPrice = parseFloat(String(row.our_price || row.precio || row.Precio || row.PRECIO || row.OurPrice || '0'));
        const stock = parseInt(String(row.stock || row.Stock || row.STOCK || '0'), 10);

        if (!sku) { errors.push({ row: i + 2, error: 'SKU vacío' }); errorCount++; continue; }
        if (!productName || productName === 'Producto sin nombre') {
          errors.push({ row: i + 2, error: 'Nombre de producto vacío' }); errorCount++; continue;
        }

        try {
          await query(
            `INSERT INTO own_skus (sku, product_name, category, cost, our_price, stock)
             VALUES ($1, $2, $3, $4, $5, $6)
             ON CONFLICT (sku) DO UPDATE SET
               product_name = EXCLUDED.product_name,
               category = COALESCE(EXCLUDED.category, own_skus.category),
               cost = EXCLUDED.cost,
               our_price = EXCLUDED.our_price,
               stock = EXCLUDED.stock,
               updated_at = NOW()`,
            [sku, productName, category, cost, ourPrice, stock]
          );
          await refreshAnalytics(sku).catch(() => {});
          processed++;
        } catch (err) {
          errors.push({ row: i + 2, error: `Error DB: ${(err as Error).message}` });
          errorCount++;
        }
      }

      logger.info('CSV SKU upload completed', { total: rows.length, processed, errors: errorCount });

      res.json({
        success: true,
        data: {
          totalRows: rows.length,
          processed,
          errors: errorCount,
          parseErrors: errors.slice(0, 20),
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * GET /api/upload/template/:type
 * Download a CSV template
 */
router.get('/template/:type', (req: Request, res: Response) => {
  const { type } = req.params;

  if (type === 'prices') {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([
      ['sku', 'competitorId', 'price', 'inStock', 'url'],
      ['SKU-001', 1, 67990, true, 'https://competidor.cl/producto'],
      ['SKU-001', 2, 71990, true, ''],
      ['SKU-002', 1, 57990, true, ''],
    ]);
    XLSX.utils.book_append_sheet(wb, ws, 'Precios');
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'csv' });
    res.setHeader('Content-Disposition', 'attachment; filename=template_precios.csv');
    res.setHeader('Content-Type', 'text/csv');
    res.send(buf);
  } else if (type === 'skus') {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([
      ['sku', 'product_name', 'category', 'cost', 'our_price', 'stock'],
      ['SKU-001', 'Neumático 205/55 R16', 'Neumáticos', 45000, 69990, 150],
      ['SKU-002', 'Neumático 195/65 R15', 'Neumáticos', 38000, 59990, 200],
    ]);
    XLSX.utils.book_append_sheet(wb, ws, 'SKUs');
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'csv' });
    res.setHeader('Content-Disposition', 'attachment; filename=template_skus.csv');
    res.setHeader('Content-Type', 'text/csv');
    res.send(buf);
  } else {
    res.status(400).json({ success: false, error: 'Tipo inválido. Use "prices" o "skus"' });
  }
});

export default router;
