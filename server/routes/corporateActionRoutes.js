import express from 'express';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { DATA_DIR } from '../config/constants.js';
import {
  getBuyOrders,
  getSellOrders,
  getDividends,
  getCorporateActions,
  applyCorporateAction,
  deleteCorporateAction,
} from '../storage/sqliteStore.js';
import { getTodayString } from '../services/matchingService.js';
import {
  simulateCorporateAction,
  detectCorporateActionSuggestions,
} from '../services/corporateActionsService.js';
import { sanitizeSymbol, sanitizeDate } from '../middleware/validate.js';
import { asyncHandler } from '../middleware/asyncHandler.js';

const router = express.Router();
const FINANCIALS_DIR = path.join(DATA_DIR, 'financials');

// GET danh sách lịch sử sự kiện quyền đã áp dụng
router.get('/corporate-actions', asyncHandler(async (req, res) => {
  const userId = req.user?.id || 'demo';
  const actions = await getCorporateActions(userId);
  return res.json(actions);
}));

// GET gợi ý sự kiện quyền tự động từ kho sự kiện doanh nghiệp (data/financials/<MÃ>.json)
router.get('/corporate-actions/suggestions', asyncHandler(async (req, res) => {
  const userId = req.user?.id || 'demo';
  const [buyOrders, sellOrders, corporateActions, dividends] = await Promise.all([
    getBuyOrders(userId),
    getSellOrders(userId),
    getCorporateActions(userId),
    getDividends(userId),
  ]);

  const suggestions = detectCorporateActionSuggestions(
    buyOrders,
    sellOrders,
    corporateActions,
    dividends,
    FINANCIALS_DIR
  );

  return res.json({ suggestions });
}));

// POST mô phỏng tác động sự kiện quyền (không ghi DB)
router.post('/corporate-actions/preview', asyncHandler(async (req, res) => {
  const userId = req.user?.id || 'demo';
  const [buyOrders, sellOrders] = await Promise.all([
    getBuyOrders(userId),
    getSellOrders(userId),
  ]);

  const payload = {
    ...req.body,
    symbol: sanitizeSymbol(req.body.symbol),
    exDate: sanitizeDate(req.body.exDate, getTodayString()),
  };

  const preview = simulateCorporateAction(payload, buyOrders, sellOrders);
  return res.json(preview);
}));

// POST áp dụng sự kiện quyền (ghi nguyên tử vào corporate_actions + buy_orders + dividends + cash)
router.post('/corporate-actions', asyncHandler(async (req, res) => {
  const userId = req.user?.id || 'demo';
  const [buyOrders, sellOrders] = await Promise.all([
    getBuyOrders(userId),
    getSellOrders(userId),
  ]);

  const exDate = sanitizeDate(req.body.exDate, getTodayString());
  const settlementDate = req.body.settlementDate ? sanitizeDate(req.body.settlementDate, '') : '';
  const userNote = req.body.note ? String(req.body.note).slice(0, 400) : '';

  const sim = simulateCorporateAction(
    {
      ...req.body,
      symbol: sanitizeSymbol(req.body.symbol),
      exDate,
      settlementDate,
    },
    buyOrders,
    sellOrders
  );

  const actionId = uuidv4();
  const createdAt = getTodayString();
  let linkedBuyOrderId = '';
  let linkedDividendId = '';
  let buyOrder = null;
  let dividend = null;

  const settlementSuffix = settlementDate ? ` · CP về dự kiến: ${settlementDate}` : '';
  const noteSuffix = userNote ? ` - ${userNote}` : '';

  if (sim.actionType === 'STOCK_DIVIDEND') {
    if (sim.newShares > 0) {
      linkedBuyOrderId = uuidv4();
      buyOrder = {
        id: linkedBuyOrderId,
        symbol: sim.symbol,
        quantity: sim.newShares,
        price: 0,
        feePct: 0,
        fee: 0,
        totalCost: 0,
        costPerShare: 0,
        remainingQty: sim.newShares,
        date: exDate,
        note: `Sự kiện quyền: Cổ tức CP ${sim.ratioBase}:${sim.ratioReceive} (GDKHQ ${exDate}${settlementSuffix})${noteSuffix}`,
        tags: ['Sự kiện quyền', 'Cổ tức CP'],
        userId,
      };
    }

    linkedDividendId = uuidv4();
    dividend = {
      id: linkedDividendId,
      type: 'STOCK',
      symbol: sim.symbol,
      date: exDate,
      quantity: sim.newShares,
      amountPerShare: 0,
      taxPct: 0,
      grossAmount: 0,
      taxAmount: 0,
      netAmount: 0,
      note: `Tỷ lệ ${sim.ratioBase}:${sim.ratioReceive}${sim.fractionalShares > 0 ? ` (lẻ ${sim.fractionalShares} cp)` : ''}${noteSuffix}`,
      createdAt,
      userId,
    };
  } else if (sim.actionType === 'RIGHTS_ISSUE') {
    linkedBuyOrderId = uuidv4();
    buyOrder = {
      id: linkedBuyOrderId,
      symbol: sim.symbol,
      quantity: sim.newShares,
      price: sim.issuePrice,
      feePct: 0,
      fee: 0,
      totalCost: sim.grossAmount,
      costPerShare: sim.issuePrice,
      remainingQty: sim.newShares,
      date: exDate,
      note: `Sự kiện quyền: Quyền mua ưu đãi ${sim.ratioBase}:${sim.ratioReceive} giá ${sim.issuePrice.toLocaleString()}đ (GDKHQ ${exDate}${settlementSuffix})${noteSuffix}`,
      tags: ['Sự kiện quyền', 'Quyền mua'],
      userId,
    };
  } else if (sim.actionType === 'CASH_DIVIDEND') {
    linkedDividendId = uuidv4();
    dividend = {
      id: linkedDividendId,
      type: 'CASH',
      symbol: sim.symbol,
      date: exDate,
      quantity: sim.eligibleQty,
      amountPerShare: sim.cashPerShare,
      taxPct: sim.taxPct,
      grossAmount: sim.grossAmount,
      taxAmount: sim.taxAmount,
      netAmount: sim.netCashImpact,
      note: `Sự kiện quyền: Cổ tức tiền mặt ${sim.cashPerShare.toLocaleString()}đ/cp${noteSuffix}`,
      createdAt,
      userId,
    };
  } else if (sim.actionType === 'SPLIT') {
    if (sim.newShares > 0) {
      linkedBuyOrderId = uuidv4();
      buyOrder = {
        id: linkedBuyOrderId,
        symbol: sim.symbol,
        quantity: sim.newShares,
        price: 0,
        feePct: 0,
        fee: 0,
        totalCost: 0,
        costPerShare: 0,
        remainingQty: sim.newShares,
        date: exDate,
        note: `Sự kiện quyền: Chia tách CP tỷ lệ ${sim.ratioReceive}:${sim.ratioBase} (GDKHQ ${exDate})${noteSuffix}`,
        tags: ['Sự kiện quyền', 'Chia tách'],
        userId,
      };
    }
  }

  const record = {
    id: actionId,
    symbol: sim.symbol,
    actionType: sim.actionType,
    exDate,
    settlementDate,
    eligibleQty: sim.eligibleQty,
    ratioReceive: sim.ratioReceive,
    ratioBase: sim.ratioBase,
    newShares: sim.newShares,
    fractionalShares: sim.fractionalShares,
    oddLotCashPrice: sim.oddLotCashPrice,
    oddLotCash: sim.oddLotCash,
    issuePrice: sim.issuePrice,
    cashPerShare: sim.cashPerShare,
    taxPct: sim.taxPct,
    grossAmount: sim.grossAmount,
    taxAmount: sim.taxAmount,
    netCashImpact: sim.netCashImpact,
    linkedBuyOrderId,
    linkedDividendId,
    note: userNote,
    createdAt,
    userId,
  };

  await applyCorporateAction(record, { buyOrder, dividend }, userId);
  return res.json({
    action: record,
    preview: sim,
  });
}));

// DELETE hoàn tác một sự kiện quyền đã áp dụng
router.delete('/corporate-actions/:id', asyncHandler(async (req, res) => {
  const userId = req.user?.id || 'demo';
  await deleteCorporateAction(req.params.id, userId);
  return res.json({ success: true });
}));

export default router;
