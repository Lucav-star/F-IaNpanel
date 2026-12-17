import { Router } from 'express';
import { requireAuth } from '../middleware/auth';
import { getEggsCatalogWithStatus } from '../services/eggs';

const router = Router();
router.use(requireAuth);

router.get('/', (_req, res) => {
  res.json({ eggs: getEggsCatalogWithStatus() });
});

export default router;
