import { Router, Request, Response, NextFunction } from 'express';
import { body, param, query as qv, validationResult } from 'express-validator';
import {
  runScrapeJob,
  getScraperConfigs,
  createScraperConfig,
  updateScraperConfig,
  deleteScraperConfig,
  getScraperHistory,
} from '../../services/scraperService';
import { ApiError } from '../../middleware/errorHandler';

const router = Router();

function validate(req: Request, res: Response): boolean {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400).json({ success: false, errors: errors.array() });
    return false;
  }
  return true;
}

/**
 * GET /api/scraper/configs
 * List all scraper configurations
 */
router.get('/configs', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const configs = await getScraperConfigs();
    res.json({ success: true, data: configs });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/scraper/configs
 * Create a new scraper configuration
 */
router.post(
  '/configs',
  [
    body('sku').trim().notEmpty().isLength({ max: 50 }),
    body('competitorId').isInt({ min: 1 }),
    body('url').trim().notEmpty().isURL(),
    body('priceSelector').trim().notEmpty().isLength({ max: 255 }),
    body('stockSelector').optional().trim().isLength({ max: 255 }),
  ],
  async (req: Request, res: Response, next: NextFunction) => {
    if (!validate(req, res)) return;
    try {
      const { sku, competitorId, url, priceSelector, stockSelector } = req.body;
      const config = await createScraperConfig(sku, competitorId, url, priceSelector, stockSelector);
      if (!config) throw new ApiError(500, 'Error al crear configuración');
      res.status(201).json({ success: true, data: config });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * PUT /api/scraper/configs/:id
 * Update a scraper configuration
 */
router.put(
  '/configs/:id',
  [
    param('id').isInt({ min: 1 }).toInt(),
    body('url').optional().trim().isURL(),
    body('priceSelector').optional().trim().isLength({ max: 255 }),
    body('stockSelector').optional().trim().isLength({ max: 255 }),
    body('active').optional().isBoolean(),
  ],
  async (req: Request, res: Response, next: NextFunction) => {
    if (!validate(req, res)) return;
    try {
      const id = Number(req.params.id);
      const config = await updateScraperConfig(id, req.body);
      if (!config) throw new ApiError(404, 'Configuración no encontrada');
      res.json({ success: true, data: config });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * DELETE /api/scraper/configs/:id
 * Delete a scraper configuration
 */
router.delete(
  '/configs/:id',
  [param('id').isInt({ min: 1 }).toInt()],
  async (req: Request, res: Response, next: NextFunction) => {
    if (!validate(req, res)) return;
    try {
      const id = Number(req.params.id);
      const deleted = await deleteScraperConfig(id);
      if (!deleted) throw new ApiError(404, 'Configuración no encontrada');
      res.json({ success: true, message: 'Configuración eliminada' });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * POST /api/scraper/run
 * Execute scraping (all active configs or specific IDs)
 * Body: { configIds?: number[] }
 */
router.post(
  '/run',
  [body('configIds').optional().isArray()],
  async (req: Request, res: Response, next: NextFunction) => {
    if (!validate(req, res)) return;
    try {
      const { configIds } = req.body;
      const result = await runScrapeJob(configIds);
      res.json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * GET /api/scraper/history
 * Get scraper execution history
 */
router.get(
  '/history',
  [qv('limit').optional().isInt({ min: 1, max: 100 }).toInt()],
  async (req: Request, res: Response, next: NextFunction) => {
    if (!validate(req, res)) return;
    try {
      const limit = Number(req.query.limit) || 20;
      const history = await getScraperHistory(limit);
      res.json({ success: true, data: history });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
