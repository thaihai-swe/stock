import express from 'express';
import valuationStockRoutes from './valuation/valuationStockRoutes.js';
import valuationMacroRoutes from './valuation/valuationMacroRoutes.js';
import valuationPipelineRoutes from './valuation/valuationPipelineRoutes.js';

export { queueRequestedStock } from './valuation/requestedStocksHelper.js';

const router = express.Router();
router.use(valuationStockRoutes);
router.use(valuationMacroRoutes);
router.use(valuationPipelineRoutes);

export default router;
