import express from 'express';
import { v4 as uuidv4 } from 'uuid';
import {
  getAllData,
  getBuyOrders,
  getSellOrders,
  addBuyOrder,
  updateBuyOrder,
  deleteBuyOrder,
  executeSellOrder,
  updateSellOrder,
  deleteSellOrder,
} from '../storage/sqliteStore.js';
import { matchSellOrder, getTodayString } from '../services/matchingService.js';
import {
  sanitizeSymbol,
  validatePositiveNumber,
  validatePercentage,
  sanitizeDate,
} from '../middleware/validate.js';
import { asyncHandler } from '../middleware/asyncHandler.js';

const router = express.Router();

// GET tất cả dữ liệu + portfolio tính sẵn
router.get('/data', asyncHandler(async (req, res) => {
  const data = await getAllData(req.user?.id || 'demo');
  return res.json(data);
}));

// POST lệnh mua
router.post('/buy', asyncHandler(async (req, res) => {
  const { symbol, quantity, price, note, date, feePct, tags } = req.body;
  const sym = sanitizeSymbol(symbol);
  const qty = validatePositiveNumber(quantity, 'số lượng', { min: 0, max: 10_000_000, integer: true });
  const prc = validatePositiveNumber(price, 'giá', { min: 0, max: 2_000_000 });
  const feePercent = validatePercentage(feePct, 'tỷ lệ phí', { min: 0, max: 10, defaultVal: 0 });
  const orderDate = sanitizeDate(date, getTodayString());

  const gross = qty * prc;
  const fee = gross * (feePercent / 100);
  const totalCost = gross + fee;
  const costPerShare = totalCost / qty;
  const userId = req.user?.id || 'demo';

  const order = {
    id: uuidv4(),
    symbol: sym,
    quantity: qty,
    price: prc,
    feePct: feePercent,
    fee: Math.round(fee),
    totalCost: Math.round(totalCost),
    costPerShare: Math.round(costPerShare * 100) / 100,
    remainingQty: qty,
    date: orderDate,
    note: note ? String(note).slice(0, 500) : '',
    tags: Array.isArray(tags) ? tags.map(t => String(t).slice(0, 50)) : [],
    userId,
  };

  await addBuyOrder(order, userId);
  return res.json(order);
}));

// PUT chỉnh sửa lệnh mua trực tiếp
router.put('/buy/:id', asyncHandler(async (req, res) => {
  const { quantity, price, feePct, date, note, tags } = req.body;
  const userId = req.user?.id || 'demo';
  const updates = {};

  if (quantity !== undefined) {
    updates.quantity = validatePositiveNumber(quantity, 'số lượng', { min: 0, max: 10_000_000, integer: true });
  }
  if (price !== undefined) {
    updates.price = validatePositiveNumber(price, 'giá', { min: 0, max: 2_000_000 });
  }
  if (feePct !== undefined) {
    updates.feePct = validatePercentage(feePct, 'tỷ lệ phí', { min: 0, max: 10, defaultVal: 0 });
  }
  if (date !== undefined) {
    updates.date = sanitizeDate(date, getTodayString());
  }
  if (note !== undefined) {
    updates.note = note ? String(note).slice(0, 500) : '';
  }
  if (tags !== undefined) {
    updates.tags = Array.isArray(tags) ? tags.map(t => String(t).slice(0, 50)) : [];
  }

  const updated = await updateBuyOrder(req.params.id, updates, userId);
  return res.json(updated);
}));

// POST lệnh bán (có tính lãi/lỗ tự động, tách phí môi giới & thuế bán 0.1%, trừ các lô mua theo matchMethod)
router.post('/sell', asyncHandler(async (req, res) => {
  const { symbol, quantity, price, note, date, feePct, taxPct, tags, matchMethod = 'lowest' } = req.body;
  const sym = sanitizeSymbol(symbol);
  const qty = validatePositiveNumber(quantity, 'số lượng', { min: 0, max: 10_000_000, integer: true });
  const prc = validatePositiveNumber(price, 'giá', { min: 0, max: 2_000_000 });
  const feePercent = validatePercentage(feePct, 'tỷ lệ phí', { min: 0, max: 10, defaultVal: 0.15 });
  const taxPercent = validatePercentage(taxPct, 'thuế bán CK', { min: 0, max: 10, defaultVal: 0.1 });
  const sellDate = sanitizeDate(date, getTodayString());

  const userId = req.user?.id || 'demo';
  // Lấy cả buyOrders và sellOrders của user để hỗ trợ chuẩn Moving Weighted Average (CTCK)
  const [buyOrders, sellOrders] = await Promise.all([
    getBuyOrders(userId),
    getSellOrders(userId),
  ]);

  const {
    matchedLots,
    totalCost,
    grossRevenue,
    netPrice,
    fee,
    tax,
    totalRevenue,
    netRevenue,
    profitLoss,
    profitLossPct,
  } = matchSellOrder(sym, qty, prc, buyOrders, feePercent, matchMethod, taxPercent, sellOrders);

  const sellOrder = {
    id: uuidv4(),
    symbol: sym,
    quantity: qty,
    price: prc,
    feePct: feePercent,
    fee,
    taxPct: taxPercent,
    tax,
    grossRevenue,
    netRevenue,
    totalRevenue,
    netPrice,
    totalCost,
    profitLoss,
    profitLossPct,
    matchedLots,
    matchMethod,
    date: sellDate,
    note: note ? String(note).slice(0, 500) : '',
    tags: Array.isArray(tags) ? tags.map(t => String(t).slice(0, 50)) : [],
    userId,
  };

  await executeSellOrder(sellOrder, matchedLots, userId);
  return res.json(sellOrder);
}));

// PUT chỉnh sửa lệnh bán trực tiếp (giá bán, phí, thuế, ngày, ghi chú, thẻ)
router.put('/sell/:id', asyncHandler(async (req, res) => {
  const { price, feePct, taxPct, date, note, tags } = req.body;
  const userId = req.user?.id || 'demo';
  const updates = {};

  if (price !== undefined) {
    updates.price = validatePositiveNumber(price, 'giá bán', { min: 0, max: 2_000_000 });
  }
  if (feePct !== undefined) {
    updates.feePct = validatePercentage(feePct, 'tỷ lệ phí', { min: 0, max: 10, defaultVal: 0.15 });
  }
  if (taxPct !== undefined) {
    updates.taxPct = validatePercentage(taxPct, 'thuế bán CK', { min: 0, max: 10, defaultVal: 0.1 });
  }
  if (date !== undefined) {
    updates.date = sanitizeDate(date, getTodayString());
  }
  if (note !== undefined) {
    updates.note = note ? String(note).slice(0, 500) : '';
  }
  if (tags !== undefined) {
    updates.tags = Array.isArray(tags) ? tags.map(t => String(t).slice(0, 50)) : [];
  }

  const updated = await updateSellOrder(req.params.id, updates, userId);
  return res.json(updated);
}));

// DELETE lệnh mua (chỉ xóa nếu chưa dùng trong giao dịch bán)
router.delete('/buy/:id', asyncHandler(async (req, res) => {
  const userId = req.user?.id || 'demo';
  await deleteBuyOrder(req.params.id, userId);
  return res.json({ success: true });
}));

// DELETE lệnh bán (hoàn lại số lượng cho các lô mua tương ứng)
router.delete('/sell/:id', asyncHandler(async (req, res) => {
  const userId = req.user?.id || 'demo';
  await deleteSellOrder(req.params.id, userId);
  return res.json({ success: true });
}));

export default router;
