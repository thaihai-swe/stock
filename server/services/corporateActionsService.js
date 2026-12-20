import fs from 'fs';
import path from 'path';
import { computeSymbolRemainingCost } from './matchingService.js';

export const VALID_ACTION_TYPES = [
  'STOCK_DIVIDEND',
  'RIGHTS_ISSUE',
  'CASH_DIVIDEND',
  'SPLIT',
];

/**
 * Tính số lượng cổ phiếu đủ điều kiện hưởng quyền tại ngày GDKHQ (exDate):
 * Theo quy chế TTCK Việt Nam (VSD), chỉ những lệnh mua có ngày giao dịch < exDate
 * và chưa bị bán trước ngày exDate mới được hưởng quyền.
 */
export function computeEligibleQtyOnDate(symbol, exDate, buyOrders = [], sellOrders = []) {
  const sym = String(symbol || '').trim().toUpperCase();
  const cutoff = String(exDate || '').trim();
  if (!sym) return 0;

  let boughtBefore = 0;
  for (const b of buyOrders) {
    if (String(b.symbol || '').toUpperCase() !== sym) continue;
    if (!cutoff || String(b.date || '') < cutoff) {
      boughtBefore += Number(b.quantity || 0);
    }
  }

  let soldBefore = 0;
  for (const s of sellOrders) {
    if (String(s.symbol || '').toUpperCase() !== sym) continue;
    if (!cutoff || String(s.date || '') < cutoff) {
      soldBefore += Number(s.quantity || 0);
    }
  }

  return Math.max(0, Math.round(boughtBefore - soldBefore));
}

/**
 * Phân tích tỷ lệ quyền từ chuỗi văn bản (VD: "0.1", "10%", "10:1", "100:15", "20.0%")
 * Trả về { ratioReceive, ratioBase } theo quy ước: sở hữu ratioBase CP nhận ratioReceive CP mới.
 */
export function parseRatioString(rawRatio, content = '') {
  const str = String(rawRatio || '').trim();

  // Dạng "100:15" hoặc "10:1" (quy ước VN: 10 cổ phiếu cũ nhận 1 cổ phiếu mới => base=10, receive=1)
  const colonMatch = str.match(/^(\d+(?:\.\d+)?)\s*:\s*(\d+(?:\.\d+)?)$/);
  if (colonMatch) {
    const a = parseFloat(colonMatch[1]);
    const b = parseFloat(colonMatch[2]);
    if (a > 0 && b > 0) {
      return { ratioBase: a, ratioReceive: b };
    }
  }

  // Dạng phần trăm "15%" hoặc "10.5%"
  const pctMatch = str.match(/^(\d+(?:\.\d+)?)\s*%$/);
  if (pctMatch) {
    const pct = parseFloat(pctMatch[1]);
    if (pct > 0) {
      return { ratioBase: 100, ratioReceive: pct };
    }
  }

  // Dạng thập phân "0.1" (= 10%) hoặc "0.15" (= 15%)
  const num = parseFloat(str);
  if (!Number.isNaN(num) && num > 0 && num <= 5) {
    return { ratioBase: 100, ratioReceive: Math.round(num * 10000) / 100 };
  }

  // Fallback: thử bóc tách từ nội dung văn bản (VD: "tỉ lệ 10.0%", "tỷ lệ 15%")
  const contentPct = String(content || '').match(/t[ỷỉ]\s*lệ\s*(\d+(?:\.\d+)?)\s*%/i);
  if (contentPct) {
    const pct = parseFloat(contentPct[1]);
    if (pct > 0) return { ratioBase: 100, ratioReceive: pct };
  }

  const contentColon = String(content || '').match(/t[ỷỉ]\s*lệ\s*(\d+(?:\.\d+)?)\s*:\s*(\d+(?:\.\d+)?)/i);
  if (contentColon) {
    const a = parseFloat(contentColon[1]);
    const b = parseFloat(contentColon[2]);
    if (a > 0 && b > 0) return { ratioBase: a, ratioReceive: b };
  }

  return null;
}

/**
 * Mô phỏng & tính toán đầy đủ tác động của Sự Kiện Quyền trước khi ghi DB:
 * - Tự động xác định eligibleQty nếu người dùng không truyền tay
 * - Xử lý cổ phiếu lẻ theo chuẩn VSD (làm tròn xuống hàng đơn vị + tùy chọn tiền mua lại CP lẻ)
 * - Tính chính xác trạng thái Trước / Sau (Số lượng, Tổng vốn, Giá vốn TB, % thay đổi giá vốn)
 */
export function simulateCorporateAction(input, buyOrders = [], sellOrders = []) {
  const symbol = String(input.symbol || '').trim().toUpperCase();
  const actionType = String(input.actionType || '').trim().toUpperCase();
  const exDate = String(input.exDate || '').trim();
  const settlementDate = String(input.settlementDate || '').trim();

  if (!symbol) {
    const err = new Error('Vui lòng chọn mã cổ phiếu.');
    err.status = 400;
    throw err;
  }
  if (!VALID_ACTION_TYPES.includes(actionType)) {
    const err = new Error(`Loại sự kiện quyền không hợp lệ (${VALID_ACTION_TYPES.join(', ')}).`);
    err.status = 400;
    throw err;
  }

  const autoEligibleQty = computeEligibleQtyOnDate(symbol, exDate, buyOrders, sellOrders);
  const currentState = computeSymbolRemainingCost(symbol, buyOrders, sellOrders);

  const hasCustomEligible = input.eligibleQty !== undefined && input.eligibleQty !== '' && input.eligibleQty !== null;
  const eligibleQty = hasCustomEligible
    ? Math.max(0, Math.floor(Number(input.eligibleQty) || 0))
    : (autoEligibleQty > 0 ? autoEligibleQty : currentState.totalQty);

  if (eligibleQty <= 0) {
    const err = new Error('Số lượng cổ phiếu hưởng quyền phải lớn hơn 0.');
    err.status = 400;
    throw err;
  }

  let ratioReceive = Number(input.ratioReceive || 0);
  let ratioBase = Number(input.ratioBase || 100);
  let newShares = 0;
  let fractionalShares = 0;
  let oddLotCashPrice = Math.max(0, Number(input.oddLotCashPrice || 0));
  let oddLotCash = 0;
  let issuePrice = Math.max(0, Number(input.issuePrice || 0));
  let cashPerShare = Math.max(0, Number(input.cashPerShare || 0));
  let taxPct = input.taxPct !== undefined && input.taxPct !== '' ? Math.max(0, Math.min(50, Number(input.taxPct))) : 5;
  let grossAmount = 0;
  let taxAmount = 0;
  let netCashImpact = 0;
  let maxSubscribableQty = 0;

  if (actionType === 'STOCK_DIVIDEND') {
    if (ratioReceive <= 0 || ratioBase <= 0) {
      const err = new Error('Tỷ lệ cổ tức cổ phiếu phải lớn hơn 0.');
      err.status = 400;
      throw err;
    }
    const rawBonus = eligibleQty * (ratioReceive / ratioBase);
    newShares = Math.floor(rawBonus);
    fractionalShares = Math.round((rawBonus - newShares) * 10000) / 10000;
    oddLotCash = oddLotCashPrice > 0 ? Math.round(fractionalShares * oddLotCashPrice) : 0;
    netCashImpact = oddLotCash;
    taxPct = 0;
  } else if (actionType === 'RIGHTS_ISSUE') {
    if (ratioReceive <= 0 || ratioBase <= 0) {
      const err = new Error('Tỷ lệ quyền mua phát hành thêm phải lớn hơn 0.');
      err.status = 400;
      throw err;
    }
    if (issuePrice <= 0) {
      const err = new Error('Giá phát hành ưu đãi phải lớn hơn 0.');
      err.status = 400;
      throw err;
    }
    const rawRights = eligibleQty * (ratioReceive / ratioBase);
    maxSubscribableQty = Math.floor(rawRights);
    fractionalShares = Math.round((rawRights - maxSubscribableQty) * 10000) / 10000;

    const hasCustomSub = input.subscribedQty !== undefined && input.subscribedQty !== '' && input.subscribedQty !== null;
    newShares = hasCustomSub
      ? Math.max(0, Math.floor(Number(input.subscribedQty) || 0))
      : maxSubscribableQty;

    if (newShares <= 0) {
      const err = new Error('Số lượng cổ phiếu đăng ký mua quyền phải lớn hơn 0.');
      err.status = 400;
      throw err;
    }
    grossAmount = Math.round(newShares * issuePrice);
    netCashImpact = -grossAmount; // Chi tiền nộp mua quyền
    taxPct = 0;
  } else if (actionType === 'CASH_DIVIDEND') {
    if (cashPerShare <= 0) {
      const err = new Error('Số tiền cổ tức trên mỗi cổ phiếu phải lớn hơn 0.');
      err.status = 400;
      throw err;
    }
    ratioReceive = 0;
    ratioBase = 1;
    grossAmount = Math.round(eligibleQty * cashPerShare);
    taxAmount = Math.round(grossAmount * (taxPct / 100));
    netCashImpact = grossAmount - taxAmount;
  } else if (actionType === 'SPLIT') {
    if (ratioReceive <= ratioBase || ratioBase <= 0) {
      const err = new Error('Tỷ lệ chia tách cổ phiếu phải có số CP mới lớn hơn số CP cũ (VD: 2 : 1 hoặc 3 : 2).');
      err.status = 400;
      throw err;
    }
    const multiplier = ratioReceive / ratioBase;
    const rawAdded = eligibleQty * (multiplier - 1);
    newShares = Math.floor(rawAdded);
    fractionalShares = Math.round((rawAdded - newShares) * 10000) / 10000;
    oddLotCash = oddLotCashPrice > 0 ? Math.round(fractionalShares * oddLotCashPrice) : 0;
    netCashImpact = oddLotCash;
    taxPct = 0;
  }

  // Tính tác động Trước / Sau lên danh mục hiện tại
  const beforeQty = currentState.totalQty;
  const beforeTotalCost = currentState.totalCost;
  const beforeAvgCost = currentState.avgCost;

  const addedCost = actionType === 'RIGHTS_ISSUE' ? grossAmount : 0;
  const afterQty = beforeQty + newShares;
  const afterTotalCost = beforeTotalCost + addedCost;
  const afterAvgCost = afterQty > 0 ? afterTotalCost / afterQty : 0;
  const avgCostChangePct = beforeAvgCost > 0
    ? Math.round(((afterAvgCost - beforeAvgCost) / beforeAvgCost) * 10000) / 100
    : 0;

  return {
    symbol,
    actionType,
    exDate,
    settlementDate,
    autoEligibleQty,
    eligibleQty,
    ratioReceive,
    ratioBase,
    maxSubscribableQty,
    newShares,
    fractionalShares,
    oddLotCashPrice,
    oddLotCash,
    issuePrice,
    cashPerShare,
    taxPct,
    grossAmount,
    taxAmount,
    netCashImpact,
    before: {
      qty: beforeQty,
      totalCost: beforeTotalCost,
      avgCost: Math.round(beforeAvgCost),
    },
    after: {
      qty: afterQty,
      totalCost: afterTotalCost,
      avgCost: Math.round(afterAvgCost),
      avgCostChangePct,
    },
  };
}

/**
 * Quét thư mục data/financials/<MÃ>.json để tự động phát hiện các Sự Kiện Quyền
 * (Cổ tức CP, Cổ tức tiền mặt, Quyền mua, Chia tách) cho những mã nhà đầu tư đang/đã nắm giữ
 * và chưa được hạch toán trong corporate_actions / dividends.
 */
export function detectCorporateActionSuggestions(
  buyOrders = [],
  sellOrders = [],
  corporateActions = [],
  dividends = [],
  financialsDir = ''
) {
  if (!financialsDir || !fs.existsSync(financialsDir)) return [];

  const heldSymbols = Array.from(
    new Set(buyOrders.map(b => String(b.symbol || '').toUpperCase()).filter(Boolean))
  );
  if (heldSymbols.length === 0) return [];

  const suggestions = [];

  for (const symbol of heldSymbols) {
    const filePath = path.join(financialsDir, `${symbol}.json`);
    if (!fs.existsSync(filePath)) continue;

    let raw;
    try {
      raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    } catch {
      continue;
    }

    const events = Array.isArray(raw?.corporateEvents) ? raw.corporateEvents : [];
    for (const ev of events) {
      const evDate = String(ev.date || '').slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(evDate)) continue;

      const typeStr = String(ev.type || '').toLowerCase();
      const contentStr = String(ev.content || '');
      const contentLower = contentStr.toLowerCase();

      // Bỏ qua các tin tức không phải sự kiện quyền trực tiếp
      if (
        typeStr.includes('nội bộ') ||
        typeStr.includes('đại hội') ||
        typeStr.includes('niêm yết') ||
        contentLower.includes('chào bán riêng lẻ')
      ) {
        continue;
      }

      let actionType = null;
      let ratioReceive = 0;
      let ratioBase = 100;
      let cashPerShare = 0;

      if (typeStr.includes('cổ tức tiền mặt') || (typeStr.includes('cổ tức') && contentLower.includes('tiền mặt') && Number(ev.value) > 0)) {
        actionType = 'CASH_DIVIDEND';
        cashPerShare = Number(ev.value || 0);
        if (cashPerShare <= 0) {
          const parsed = parseRatioString(ev.ratio, contentStr);
          if (parsed && parsed.ratioBase === 100) {
            // 10% mệnh giá 10.000đ = 1.000đ/cp
            cashPerShare = Math.round(parsed.ratioReceive * 100);
          }
        }
        if (cashPerShare <= 0) continue;
      } else if (
        typeStr.includes('cổ tức cổ phiếu') ||
        typeStr.includes('cổ phiếu thưởng') ||
        (typeStr.includes('phát hành cổ phiếu') && (contentLower.includes('thưởng') || contentLower.includes('cổ tức')))
      ) {
        const parsed = parseRatioString(ev.ratio, contentStr);
        if (!parsed || parsed.ratioReceive <= 0) continue;
        actionType = 'STOCK_DIVIDEND';
        ratioReceive = parsed.ratioReceive;
        ratioBase = parsed.ratioBase;
      } else if (typeStr.includes('quyền mua') || contentLower.includes('quyền mua')) {
        const parsed = parseRatioString(ev.ratio, contentStr);
        if (!parsed || parsed.ratioReceive <= 0) continue;
        actionType = 'RIGHTS_ISSUE';
        ratioReceive = parsed.ratioReceive;
        ratioBase = parsed.ratioBase;
      } else {
        continue;
      }

      // Kiểm tra xem nhà đầu tư có sở hữu cổ phiếu trước ngày GDKHQ hay không
      const eligibleQty = computeEligibleQtyOnDate(symbol, evDate, buyOrders, sellOrders);
      if (eligibleQty <= 0) continue;

      // Kiểm tra đã hạch toán chưa (so khớp trong biên độ ±7 ngày cùng mã & loại)
      const evTime = new Date(evDate).getTime();
      const sevenDaysMs = 7 * 86400 * 1000;

      const alreadyInCA = corporateActions.some(ca => {
        if (ca.symbol !== symbol || ca.actionType !== actionType) return false;
        const diff = Math.abs(new Date(ca.exDate).getTime() - evTime);
        return diff <= sevenDaysMs;
      });
      if (alreadyInCA) continue;

      const alreadyInDiv = dividends.some(d => {
        if (d.symbol !== symbol) return false;
        const matchType =
          (actionType === 'CASH_DIVIDEND' && d.type === 'CASH') ||
          (actionType === 'STOCK_DIVIDEND' && d.type === 'STOCK');
        if (!matchType) return false;
        const diff = Math.abs(new Date(d.date).getTime() - evTime);
        return diff <= sevenDaysMs;
      });
      if (alreadyInDiv) continue;

      suggestions.push({
        suggestionKey: `${symbol}_${actionType}_${evDate}`,
        symbol,
        actionType,
        exDate: evDate,
        eligibleQty,
        ratioReceive,
        ratioBase,
        cashPerShare,
        title: ev.type || actionType,
        content: contentStr,
        source: ev.source || 'BCTC / Sự kiện DN',
      });
    }
  }

  // Khử trùng lặp theo suggestionKey và sắp xếp mới nhất trước
  const uniqueMap = new Map();
  for (const s of suggestions) {
    if (!uniqueMap.has(s.suggestionKey)) {
      uniqueMap.set(s.suggestionKey, s);
    }
  }
  return Array.from(uniqueMap.values()).sort((a, b) => b.exDate.localeCompare(a.exDate));
}
