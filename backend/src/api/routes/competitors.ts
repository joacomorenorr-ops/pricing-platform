import { Router, Request, Response, NextFunction } from 'express';
import { body, validationResult } from 'express-validator';
import { getCompetitors, createCompetitor } from '../../db/queries';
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
 * GET /api/competitors
 * List all active competitors
 */
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const activeOnly = req.query.all !== 'true';
    const rows = await getCompetitors(activeOnly);
    res.json({ success: true, data: rows });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/competitors
 * Create a new competitor
 */
router.post(
  '/',
  [
    body('name').trim().notEmpty().isLength({ max: 100 }),
    body('domain').trim().notEmpty().isURL().isLength({ max: 255 }),
    body('priority').isInt({ min: 1, max: 10 }).optional(),
  ],
  async (req: Request, res: Response, next: NextFunction) => {
    if (!validate(req, res)) return;
    try {
      const { name, domain, priority = 5 } = req.body;
      const competitor = await createCompetitor(name, domain, priority);
      if (!competitor) throw new ApiError(500, 'Failed to create competitor');
      res.status(201).json({ success: true, data: competitor });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
