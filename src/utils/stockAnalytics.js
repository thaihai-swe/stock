import {
  DEFAULT_BANK_INTEREST_RATE,
  VNINDEX_VOLATILITY,
  SHARPE_BRACKETS,
  DOWNSIDE_DEVIATION_PARAMS,
  calculateDateRange,
} from './constants.js';

/**
 * Các chế độ tính mẫu số vốn đầu tư cho ROI theo từng mã cổ phiếu:
 * - 'peak_net': Vốn thực tối đa từ túi (Peak Net Cash Outflow) — phản ánh chính xác khi đảo hàng / xoay vòng vốn
 * - 'peak_active': Vốn đỉnh vị thế nắm giữ tại 1 thời điểm (Peak Active Cost Basis)
 * - 'gross_buy': Tổng giá trị mua cộng dồn (Gross Buy Turnover — cách tính cũ)
 */
export const CAPITAL_MODES = {
  PEAK_NET: 'peak_net',
  PEAK_ACTIVE: 'peak_active',
  GROSS_BUY: 'gross_buy',
};

function getOrderDateKey(dateStr) {
  return dateStr ? String(dateStr).slice(0, 10) : '';
}

function getBuyOrderCost(b) {
  const val = b?.totalCost ?? ((b?.quantity || 0) * (b?.price || 0));
  return Number.isFinite(Number(val)) ? Math.max(0, Number(val)) : 0;
}

function getSellOrderNetRevenue(s) {
  if (s?.netRevenue !== undefined && s?.netRevenue !== null) return Math.max(0, Number(s.netRevenue) || 0);
  if (s?.totalRevenue !== undefined && s?.totalRevenue !== null) return Math.max(0, Number(s.totalRevenue) || 0);
  const gross = s?.grossRevenue !== undefined && s?.grossRevenue !== null
    ? Number(s.grossRevenue)
    : ((s?.quantity || 0) * (s?.price || 0));
  return Math.max(0, gross - (Number(s?.fee) || 0) - (Number(s?.tax) || 0));
}

function getSellOrderCostBasis(s) {
  if (s?.totalCost !== undefined && s?.totalCost !== null) return Math.max(0, Number(s.totalCost) || 0);
  if (s?.costBasis !== undefined && s?.costBasis !== null) return Math.max(0, Number(s.costBasis) || 0);
  const netRev = getSellOrderNetRevenue(s);
  return Math.max(0, netRev - (Number(s?.profitLoss) || 0));
}

/**
 * Tính giá vốn còn lại thực tế của 1 mã cổ phiếu (đồng bộ chuẩn CTCK khi có lệnh bán 'average').
 * Khi có bán theo 'average', bảo toàn giá vốn: RemainingCost = Sum(Buy.totalCost) - Sum(Sell.totalCost).
 */
export function computeSymbolHoldingCost(symbolBuys = [], symbolSells = []) {
  const holdingQty = symbolBuys.reduce(
    (sum, b) => sum + (b.remainingQty !== undefined ? Number(b.remainingQty) : Number(b.quantity) || 0),
    0
  );
  if (holdingQty <= 0) return 0;

  const isAverageActive = (symbolSells || []).some(s => (s.matchMethod || s.match_method) === 'average');
  if (isAverageActive) {
    const grossBuyCost = symbolBuys.reduce((sum, b) => sum + getBuyOrderCost(b), 0);
    const closedSellCost = symbolSells.reduce((sum, s) => sum + getSellOrderCostBasis(s), 0);
    return Math.max(0, Math.round(grossBuyCost - closedSellCost));
  }

  return Math.round(
    symbolBuys.reduce((sum, b) => sum + ((Number(b.remainingQty) || 0) * (b.costPerShare ?? b.price ?? 0)), 0)
  );
}

/**
 * Tính tổng giá vốn đang nắm giữ của toàn danh mục (hỗ trợ cả mã chọn lô và mã Moving Weighted Average).
 */
export function computeTotalHoldingCost(buyOrders = [], sellOrders = []) {
  const symbolSet = new Set();
  buyOrders.forEach(b => b.symbol && symbolSet.add(b.symbol.toUpperCase()));
  let total = 0;
  for (const sym of symbolSet) {
    const symBuys = buyOrders.filter(b => b.symbol?.toUpperCase() === sym);
    const symSells = (sellOrders || []).filter(s => s.symbol?.toUpperCase() === sym);
    total += computeSymbolHoldingCost(symBuys, symSells);
  }
  return Math.round(total);
}

function hasMatchingBonusBuyOrder(stockDiv, buys) {
  const divDate = getOrderDateKey(stockDiv?.date);
  const divQty = Number(stockDiv?.quantity) || 0;
  const divSym = stockDiv?.symbol?.toUpperCase();
  if (!divQty) return false;
  return buys.some(b =>
    (!divSym || b?.symbol?.toUpperCase() === divSym)
    && getOrderDateKey(b?.date) === divDate
    && (Number(b?.quantity) || 0) === divQty
    && getBuyOrderCost(b) === 0
  );
}

/**
 * Động cơ tính toán dòng vốn thực theo thời gian cho 1 mã cổ phiếu (Capital Flow Tracker).
 * Xử lý chính xác:
 * - Đảo hàng / xoay vòng vốn nhiều lần (Peak Net Cash Outflow & Peak Active Cost Basis)
 * - Giao dịch T0 cùng ngày (bán hàng có sẵn trước, mua lại sau dựa trên matchedLots & tồn kho đầu ngày)
 * - Cổ tức tiền mặt tái đầu tư & cổ tức cổ phiếu (tránh đếm trùng với lô mua 0đ tự động tạo)
 * - Vị thế mở đầu kỳ (Opening Cost Basis) khi bật lọc chu kỳ thời gian
 */
export function computeSymbolCapitalMetrics({
  allBuys = [],
  allSells = [],
  allDivs = [],
  startDate = '',
  endDate = '',
  holdingCost = 0,
} = {}) {
  const isPeriodFilterActive = Boolean(startDate || endDate);

  // 1. Tính vị thế mở đầu kỳ (trước startDate) nếu có lọc chu kỳ
  let openingQty = 0;
  let openingCostBasis = 0;

  if (startDate) {
    const buysBefore = allBuys.filter(b => getOrderDateKey(b.date) < startDate);
    const sellsBefore = allSells.filter(s => getOrderDateKey(s.date) < startDate);
    const stockDivsBefore = allDivs.filter(
      d => d.type === 'STOCK' && getOrderDateKey(d.date) < startDate && !hasMatchingBonusBuyOrder(d, buysBefore)
    );

    const qtyBefore = buysBefore.reduce((sum, b) => sum + (Number(b.quantity) || 0), 0)
      + stockDivsBefore.reduce((sum, d) => sum + (Number(d.quantity) || 0), 0)
      - sellsBefore.reduce((sum, s) => sum + (Number(s.quantity) || 0), 0);

    openingQty = Math.max(0, qtyBefore);
    if (openingQty > 0) {
      const costBefore = buysBefore.reduce((sum, b) => sum + getBuyOrderCost(b), 0)
        - sellsBefore.reduce((sum, s) => sum + getSellOrderCostBasis(s), 0);
      openingCostBasis = Math.max(0, Math.round(costBefore));
    }
  }

  // 2. Lọc các sự kiện thuộc chu kỳ cần phân tích
  const inPeriod = (dateStr) => {
    if (!isPeriodFilterActive) return true;
    const d = getOrderDateKey(dateStr);
    if (startDate && d < startDate) return false;
    if (endDate && d > endDate) return false;
    return true;
  };

  const periodBuys = allBuys.filter(b => inPeriod(b.date));
  const periodSells = allSells.filter(s => inPeriod(s.date));
  const periodDivs = allDivs.filter(d => inPeriod(d.date));

  // Gom sự kiện theo từng ngày YYYY-MM-DD
  const dayMap = new Map();
  const ensureDay = (d) => {
    const key = d || '0000-00-00';
    if (!dayMap.has(key)) dayMap.set(key, { buys: [], sells: [], divs: [] });
    return dayMap.get(key);
  };

  periodBuys.forEach(b => ensureDay(getOrderDateKey(b.date)).buys.push(b));
  periodSells.forEach(s => ensureDay(getOrderDateKey(s.date)).sells.push(s));
  periodDivs.forEach(d => ensureDay(getOrderDateKey(d.date)).divs.push(d));

  const sortedDates = Array.from(dayMap.keys()).sort();

  // 3. Chạy mô phỏng dòng vốn theo trình tự thời gian
  let runningQty = openingQty;
  let activeCost = openingCostBasis;
  let netOutflow = openingCostBasis;
  let peakActiveCost = openingCostBasis;
  let peakNetCapital = openingCostBasis;
  let roundTrips = 0;
  let hadPosition = openingQty > 0;

  for (const dateKey of sortedDates) {
    const { buys, sells, divs } = dayMap.get(dateKey);
    const qtyStartOfDay = runningQty;

    // Phân loại lệnh bán trong cùng ngày (xử lý T0 chuẩn TTCK VN)
    const sellsFromOldLots = [];
    const sellsFromSameDayBuys = [];

    for (const s of sells) {
      const lots = Array.isArray(s.matchedLots) ? s.matchedLots : [];
      if (lots.length > 0) {
        const allFromEarlierDays = lots.every(l => {
          const lotDate = getOrderDateKey(l.buyDate);
          return lotDate && lotDate < dateKey;
        });
        if (allFromEarlierDays) {
          sellsFromOldLots.push(s);
        } else {
          sellsFromSameDayBuys.push(s);
        }
      } else if (qtyStartOfDay > 0 && qtyStartOfDay >= (Number(s.quantity) || 0)) {
        sellsFromOldLots.push(s);
      } else {
        sellsFromSameDayBuys.push(s);
      }
    }

    // Bước 3a: Cổ tức trong ngày (tiền mặt giảm áp lực vốn túi; cổ phiếu tăng số lượng nếu chưa có lô mua 0đ tương ứng)
    for (const d of divs) {
      if (d.type === 'CASH') {
        netOutflow -= (Number(d.netAmount) || 0);
      } else if (d.type === 'STOCK' && !hasMatchingBonusBuyOrder(d, allBuys)) {
        runningQty += (Number(d.quantity) || 0);
        if (runningQty > 0) hadPosition = true;
      }
    }

    // Bước 3b: Bán lô có sẵn từ ngày trước (đảo hàng T0 không làm nhân đôi vốn)
    for (const s of sellsFromOldLots) {
      netOutflow -= getSellOrderNetRevenue(s);
      activeCost = Math.max(0, activeCost - getSellOrderCostBasis(s));
      runningQty = Math.max(0, runningQty - (Number(s.quantity) || 0));
      if (runningQty === 0) {
        activeCost = 0;
        if (hadPosition) {
          roundTrips += 1;
          hadPosition = false;
        }
      }
    }

    // Bước 3c: Giải ngân mua trong ngày -> cập nhật đỉnh vốn thực & đỉnh vị thế
    for (const b of buys) {
      const buyCost = getBuyOrderCost(b);
      netOutflow += buyCost;
      activeCost += buyCost;
      runningQty += (Number(b.quantity) || 0);
      if (runningQty > 0) hadPosition = true;

      if (netOutflow > peakNetCapital) peakNetCapital = netOutflow;
      if (activeCost > peakActiveCost) peakActiveCost = activeCost;
    }

    // Bước 3d: Lệnh bán khớp với chính lô mua cùng ngày
    for (const s of sellsFromSameDayBuys) {
      netOutflow -= getSellOrderNetRevenue(s);
      activeCost = Math.max(0, activeCost - getSellOrderCostBasis(s));
      runningQty = Math.max(0, runningQty - (Number(s.quantity) || 0));
      if (runningQty === 0) {
        activeCost = 0;
        if (hadPosition) {
          roundTrips += 1;
          hadPosition = false;
        }
      }
    }
  }

  const periodBuyVolume = periodBuys.reduce((sum, b) => sum + getBuyOrderCost(b), 0);
  const sellsCostBasis = periodSells.reduce((sum, s) => sum + getSellOrderCostBasis(s), 0);
  const allTimeBuyVolume = allBuys.reduce((sum, b) => sum + getBuyOrderCost(b), 0);

  // Tổng giá trị mua (gồm vị thế đầu kỳ nếu đang lọc chu kỳ để không bị hụt về 0)
  let totalBuyVolume = isPeriodFilterActive
    ? (openingCostBasis + periodBuyVolume)
    : allTimeBuyVolume;

  if (totalBuyVolume <= 0) {
    totalBuyVolume = holdingCost > 0 ? holdingCost : (sellsCostBasis > 0 ? sellsCostBasis : allTimeBuyVolume);
  }

  // Fallback an toàn cho dữ liệu lịch sử bị thiếu lệnh mua gốc
  const safePeakActiveCost = Math.round(
    peakActiveCost > 0
      ? peakActiveCost
      : (holdingCost > 0 ? holdingCost : (sellsCostBasis > 0 ? sellsCostBasis : totalBuyVolume))
  );

  const safePeakNetCapital = Math.round(
    peakNetCapital > 0
      ? peakNetCapital
      : safePeakActiveCost
  );

  const safeTotalBuyVolume = Math.round(totalBuyVolume);
  const capitalTurnover = safePeakNetCapital > 0
    ? parseFloat((safeTotalBuyVolume / safePeakNetCapital).toFixed(2))
    : 1;

  return {
    openingCostBasis: Math.round(openingCostBasis),
    peakNetCapital: safePeakNetCapital,
    peakActiveCost: safePeakActiveCost,
    totalBuyVolume: safeTotalBuyVolume,
    capitalTurnover: Math.max(1, capitalTurnover),
    roundTrips,
  };
}

/**
 * Động cơ tính toán Vốn Thực Tối Đa cấp Toàn Danh Mục (Portfolio-Level Peak Net Capital).
 * Phản ánh chính xác khi nhà đầu tư xoay vòng vốn giữa nhiều mã (VD: bán FPT 11tr -> mua MBB 10tr => vốn thực danh mục vẫn 10tr).
 */
export function computePortfolioCapitalMetrics({
  buyOrders = [],
  sellOrders = [],
  dividends = [],
  startDate = '',
  endDate = '',
  holdingCost = 0,
} = {}) {
  const isPeriodFilterActive = Boolean(startDate || endDate);

  // 1. Vị thế mở đầu kỳ toàn danh mục (theo từng mã)
  const qtyBySymbol = new Map();
  let openingCostBasis = 0;

  if (startDate) {
    const buysBefore = buyOrders.filter(b => getOrderDateKey(b.date) < startDate);
    const sellsBefore = sellOrders.filter(s => getOrderDateKey(s.date) < startDate);
    const stockDivsBefore = (dividends || []).filter(
      d => d.type === 'STOCK' && getOrderDateKey(d.date) < startDate && !hasMatchingBonusBuyOrder(d, buysBefore)
    );

    const symbolsBefore = new Set([
      ...buysBefore.map(b => b.symbol?.toUpperCase()),
      ...sellsBefore.map(s => s.symbol?.toUpperCase()),
      ...stockDivsBefore.map(d => d.symbol?.toUpperCase()),
    ].filter(Boolean));

    for (const sym of symbolsBefore) {
      const sBuys = buysBefore.filter(b => b.symbol?.toUpperCase() === sym);
      const sSells = sellsBefore.filter(s => s.symbol?.toUpperCase() === sym);
      const sDivs = stockDivsBefore.filter(d => d.symbol?.toUpperCase() === sym);
      const qty = Math.max(
        0,
        sBuys.reduce((s, b) => s + (Number(b.quantity) || 0), 0)
        + sDivs.reduce((s, d) => s + (Number(d.quantity) || 0), 0)
        - sSells.reduce((s, o) => s + (Number(o.quantity) || 0), 0)
      );
      qtyBySymbol.set(sym, qty);
      if (qty > 0) {
        const symCost = sBuys.reduce((s, b) => s + getBuyOrderCost(b), 0)
          - sSells.reduce((s, o) => s + getSellOrderCostBasis(o), 0);
        openingCostBasis += Math.max(0, symCost);
      }
    }
    openingCostBasis = Math.round(openingCostBasis);
  }

  const inPeriod = (dateStr) => {
    if (!isPeriodFilterActive) return true;
    const d = getOrderDateKey(dateStr);
    if (startDate && d < startDate) return false;
    if (endDate && d > endDate) return false;
    return true;
  };

  const periodBuys = buyOrders.filter(b => inPeriod(b.date));
  const periodSells = sellOrders.filter(s => inPeriod(s.date));
  const periodDivs = (dividends || []).filter(d => inPeriod(d.date));

  const dayMap = new Map();
  const ensureDay = (d) => {
    const key = d || '0000-00-00';
    if (!dayMap.has(key)) dayMap.set(key, { buys: [], sells: [], divs: [] });
    return dayMap.get(key);
  };

  periodBuys.forEach(b => ensureDay(getOrderDateKey(b.date)).buys.push(b));
  periodSells.forEach(s => ensureDay(getOrderDateKey(s.date)).sells.push(s));
  periodDivs.forEach(d => ensureDay(getOrderDateKey(d.date)).divs.push(d));

  const sortedDates = Array.from(dayMap.keys()).sort();

  let activeCost = openingCostBasis;
  let netOutflow = openingCostBasis;
  let peakActiveCost = openingCostBasis;
  let peakNetCapital = openingCostBasis;

  for (const dateKey of sortedDates) {
    const { buys, sells, divs } = dayMap.get(dateKey);
    const qtyStartMap = new Map(qtyBySymbol);

    const sellsFromOldLots = [];
    const sellsFromSameDayBuys = [];

    for (const s of sells) {
      const sym = s.symbol?.toUpperCase() || '';
      const lots = Array.isArray(s.matchedLots) ? s.matchedLots : [];
      const symQtyStart = qtyStartMap.get(sym) || 0;
      if (lots.length > 0) {
        const allFromEarlier = lots.every(l => {
          const lotDate = getOrderDateKey(l.buyDate);
          return lotDate && lotDate < dateKey;
        });
        if (allFromEarlier) sellsFromOldLots.push(s);
        else sellsFromSameDayBuys.push(s);
      } else if (symQtyStart > 0 && symQtyStart >= (Number(s.quantity) || 0)) {
        sellsFromOldLots.push(s);
      } else {
        sellsFromSameDayBuys.push(s);
      }
    }

    for (const d of divs) {
      if (d.type === 'CASH') {
        netOutflow -= (Number(d.netAmount) || 0);
      } else if (d.type === 'STOCK' && !hasMatchingBonusBuyOrder(d, buyOrders)) {
        const sym = d.symbol?.toUpperCase() || '';
        qtyBySymbol.set(sym, (qtyBySymbol.get(sym) || 0) + (Number(d.quantity) || 0));
      }
    }

    for (const s of sellsFromOldLots) {
      const sym = s.symbol?.toUpperCase() || '';
      netOutflow -= getSellOrderNetRevenue(s);
      activeCost = Math.max(0, activeCost - getSellOrderCostBasis(s));
      qtyBySymbol.set(sym, Math.max(0, (qtyBySymbol.get(sym) || 0) - (Number(s.quantity) || 0)));
    }

    for (const b of buys) {
      const sym = b.symbol?.toUpperCase() || '';
      const cost = getBuyOrderCost(b);
      netOutflow += cost;
      activeCost += cost;
      qtyBySymbol.set(sym, (qtyBySymbol.get(sym) || 0) + (Number(b.quantity) || 0));
      if (netOutflow > peakNetCapital) peakNetCapital = netOutflow;
      if (activeCost > peakActiveCost) peakActiveCost = activeCost;
    }

    for (const s of sellsFromSameDayBuys) {
      const sym = s.symbol?.toUpperCase() || '';
      netOutflow -= getSellOrderNetRevenue(s);
      activeCost = Math.max(0, activeCost - getSellOrderCostBasis(s));
      qtyBySymbol.set(sym, Math.max(0, (qtyBySymbol.get(sym) || 0) - (Number(s.quantity) || 0)));
    }
  }

  const periodBuyVolume = periodBuys.reduce((s, b) => s + getBuyOrderCost(b), 0);
  const allTimeBuyVolume = buyOrders.reduce((s, b) => s + getBuyOrderCost(b), 0);
  const sellsCostBasis = periodSells.reduce((s, o) => s + getSellOrderCostBasis(o), 0);

  let totalBuyVolume = isPeriodFilterActive ? (openingCostBasis + periodBuyVolume) : allTimeBuyVolume;
  if (totalBuyVolume <= 0) {
    totalBuyVolume = holdingCost > 0 ? holdingCost : (sellsCostBasis > 0 ? sellsCostBasis : allTimeBuyVolume);
  }

  const safePeakActiveCost = Math.round(
    peakActiveCost > 0 ? peakActiveCost : (holdingCost > 0 ? holdingCost : (sellsCostBasis > 0 ? sellsCostBasis : totalBuyVolume))
  );
  const safePeakNetCapital = Math.round(peakNetCapital > 0 ? peakNetCapital : safePeakActiveCost);
  const safeTotalBuyVolume = Math.round(totalBuyVolume);
  const capitalTurnover = safePeakNetCapital > 0
    ? Math.max(1, parseFloat((safeTotalBuyVolume / safePeakNetCapital).toFixed(2)))
    : 1;

  return {
    openingCostBasis,
    peakNetCapital: safePeakNetCapital,
    peakActiveCost: safePeakActiveCost,
    totalBuyVolume: safeTotalBuyVolume,
    capitalTurnover,
  };
}

/**
 * Engine Phân Tích Lãi / Lỗ Tích Luỹ Theo Từng Mã Cổ Phiếu (Per-Stock Cumulative P&L Engine)
 */
export function computeStockPerformance(buyOrders = [], sellOrders = [], dividends = [], marketPrices = {}, options = {}) {
  const { startDate = '', endDate = '', capitalMode = CAPITAL_MODES.PEAK_NET } = options;
  const isPeriodFilterActive = Boolean(startDate || endDate);

  // Bộ lọc ngày chuẩn YYYY-MM-DD
  const isDateInPeriod = (dateStr) => {
    if (!isPeriodFilterActive) return true;
    const d = getOrderDateKey(dateStr);
    if (startDate && d < startDate) return false;
    if (endDate && d > endDate) return false;
    return true;
  };

  const periodSellOrders = isPeriodFilterActive
    ? sellOrders.filter(s => isDateInPeriod(s.date))
    : sellOrders;

  const periodDividends = isPeriodFilterActive
    ? dividends.filter(d => isDateInPeriod(d.date))
    : dividends;

  const periodBuyOrders = isPeriodFilterActive
    ? buyOrders.filter(b => isDateInPeriod(b.date))
    : buyOrders;

  // 1. Gom nhóm danh sách các mã duy nhất từng xuất hiện
  const symbolSet = new Set();
  buyOrders.forEach(b => b.symbol && symbolSet.add(b.symbol.toUpperCase()));
  sellOrders.forEach(s => s.symbol && symbolSet.add(s.symbol.toUpperCase()));
  dividends.forEach(d => d.symbol && symbolSet.add(d.symbol.toUpperCase()));

  const allSymbols = Array.from(symbolSet).sort();

  // 2. Tính toán chi tiết cho từng mã cổ phiếu
  const rawStockList = allSymbols.map(symbol => {
    const allSymbolBuys = buyOrders.filter(b => b.symbol?.toUpperCase() === symbol);
    const allSymbolSells = sellOrders.filter(s => s.symbol?.toUpperCase() === symbol);
    const allSymbolDivs = dividends.filter(d => d.symbol?.toUpperCase() === symbol);

    const symbolBuysInPeriod = periodBuyOrders.filter(b => b.symbol?.toUpperCase() === symbol);
    const symbolSells = periodSellOrders.filter(s => s.symbol?.toUpperCase() === symbol);
    const symbolDivs = periodDividends.filter(d => d.symbol?.toUpperCase() === symbol);

    // a. Khối lượng và giá vốn đang còn nắm giữ (vị thế mở thực tế — đồng bộ chuẩn CTCK khi có bán 'average')
    const holdingQty = allSymbolBuys.reduce((sum, b) => sum + (b.remainingQty !== undefined ? b.remainingQty : b.quantity), 0);
    const holdingCost = computeSymbolHoldingCost(allSymbolBuys, allSymbolSells);
    const avgCost = holdingQty > 0 ? Math.round(holdingCost / holdingQty) : 0;
    const isHolding = holdingQty > 0;
    const status = isHolding ? 'HOLDING' : 'CLOSED';

    // b. Nếu đang bật lọc chu kỳ mà mã này không có bất kỳ lệnh mua/bán/cổ tức nào trong kỳ và không nắm giữ, đánh dấu bỏ qua
    const hasActivityInPeriod = symbolBuysInPeriod.length > 0 || symbolSells.length > 0 || symbolDivs.length > 0;
    if (isPeriodFilterActive && !hasActivityInPeriod && !isHolding) {
      return null;
    }

    // c. Tính toán dòng vốn thực theo thời gian (xử lý đảo hàng, T0, vị thế đầu kỳ)
    const capitalMetrics = computeSymbolCapitalMetrics({
      allBuys: allSymbolBuys,
      allSells: allSymbolSells,
      allDivs: allSymbolDivs,
      startDate,
      endDate,
      holdingCost,
    });

    const {
      openingCostBasis,
      peakNetCapital,
      peakActiveCost,
      totalBuyVolume,
      capitalTurnover,
      roundTrips,
    } = capitalMetrics;

    let capitalBasis = peakNetCapital;
    if (capitalMode === CAPITAL_MODES.PEAK_ACTIVE) {
      capitalBasis = peakActiveCost;
    } else if (capitalMode === CAPITAL_MODES.GROSS_BUY) {
      capitalBasis = totalBuyVolume;
    }
    const totalInvested = capitalBasis;

    // d. Lãi / Lỗ đã chốt từ các lệnh bán trong kỳ (Realized P&L)
    const realizedPL = symbolSells.reduce((sum, s) => sum + (s.profitLoss || 0), 0);
    const sellCount = symbolSells.length;
    const winTrades = symbolSells.filter(s => (s.profitLoss || 0) > 0);
    const lossTrades = symbolSells.filter(s => (s.profitLoss || 0) < 0);
    const winCount = winTrades.length;
    const lossCount = lossTrades.length;
    const winRate = sellCount > 0 ? parseFloat(((winCount / sellCount) * 100).toFixed(1)) : 0;

    // e. Giá thị trường và Lãi / Lỗ tạm tính hiện tại (Unrealized P&L)
    const quote = marketPrices[symbol];
    const livePrice = quote?.price || null;
    let unrealizedPL = 0;
    let unrealizedPLPct = 0;
    let marketVal = holdingCost;

    if (holdingQty > 0 && livePrice) {
      marketVal = holdingQty * livePrice;
      unrealizedPL = marketVal - holdingCost;
      unrealizedPLPct = holdingCost > 0 ? parseFloat(((unrealizedPL / holdingCost) * 100).toFixed(2)) : 0;
    }

    // f. Cổ tức đã nhận trong kỳ
    const cashDividends = symbolDivs
      .filter(d => d.type === 'CASH')
      .reduce((sum, d) => sum + (d.netAmount || 0), 0);
    const stockDividends = symbolDivs
      .filter(d => d.type === 'STOCK')
      .reduce((sum, d) => sum + (d.quantity || 0), 0);

    // g. Tổng Lãi / Lỗ Tích Luỹ Chu Kỳ (Cumulative P&L)
    // = Lãi đã chốt trong kỳ + Lãi tạm tính hiện tại (nếu đang giữ) + Cổ tức tiền mặt trong kỳ
    const cumulativePL = realizedPL + (holdingQty > 0 ? unrealizedPL : 0) + cashDividends;

    // h. Tỷ suất sinh lời chu kỳ (ROI %) theo 3 phương pháp
    const calcRoi = (denom) => (denom > 0 ? parseFloat(((cumulativePL / denom) * 100).toFixed(2)) : 0);
    const roiByPeakNet = calcRoi(peakNetCapital);
    const roiByPeakActive = calcRoi(peakActiveCost);
    const roiByGrossBuy = calcRoi(totalBuyVolume);
    const roiPct = calcRoi(capitalBasis);

    // i. Mốc thời gian giao dịch đầu tiên & gần nhất trong kỳ
    const activeBuys = isPeriodFilterActive ? symbolBuysInPeriod : allSymbolBuys;
    const allDates = [
      ...activeBuys.map(b => b.date),
      ...symbolSells.map(s => s.date),
      ...symbolDivs.map(d => d.date),
    ].filter(Boolean).sort();
    const firstTradeDate = allDates[0] || '';
    const lastTradeDate = allDates[allDates.length - 1] || '';

    return {
      symbol,
      status,
      isHolding,
      holdingQty,
      holdingCost,
      avgCost,
      livePrice,
      marketVal,
      openingCostBasis,
      peakNetCapital,
      peakActiveCost,
      totalBuyVolume,
      capitalBasis,
      capitalTurnover,
      roundTrips,
      totalInvested,
      realizedPL,
      sellCount,
      winCount,
      lossCount,
      winRate,
      unrealizedPL: isHolding ? unrealizedPL : 0,
      unrealizedPLPct: isHolding ? unrealizedPLPct : 0,
      cashDividends,
      stockDividends,
      cumulativePL,
      roiPct,
      roiByPeakNet,
      roiByPeakActive,
      roiByGrossBuy,
      buyCount: activeBuys.length,
      divCount: symbolDivs.length,
      totalTrades: activeBuys.length + symbolSells.length + symbolDivs.length,
      firstTradeDate,
      lastTradeDate,
    };
  });

  const stockList = rawStockList.filter(Boolean);

  // 3. Tính toán các mã nổi bật (Key Highlights)
  const sortedByCumulative = [...stockList].sort((a, b) => b.cumulativePL - a.cumulativePL);
  const topProfitStock = sortedByCumulative.find(s => s.cumulativePL > 0) || null;
  const topLossStock = [...stockList].sort((a, b) => a.cumulativePL - b.cumulativePL).find(s => s.cumulativePL < 0) || null;
  const topDividendStock = [...stockList].sort((a, b) => b.cashDividends - a.cashDividends).find(s => s.cashDividends > 0) || null;

  const totalAllCumulativePL = stockList.reduce((sum, s) => sum + s.cumulativePL, 0);
  const totalAllRealizedPL = stockList.reduce((sum, s) => sum + s.realizedPL, 0);
  const totalAllCashDividends = stockList.reduce((sum, s) => sum + s.cashDividends, 0);
  const totalAllUnrealizedPL = stockList.reduce((sum, s) => sum + (s.isHolding ? s.unrealizedPL : 0), 0);

  const totalSells = stockList.reduce((sum, s) => sum + s.sellCount, 0);
  const totalWins = stockList.reduce((sum, s) => sum + s.winCount, 0);
  const overallWinRate = totalSells > 0 ? parseFloat(((totalWins / totalSells) * 100).toFixed(1)) : 0;

  return {
    stockList,
    topProfitStock,
    topLossStock,
    topDividendStock,
    totalAllCumulativePL,
    totalAllRealizedPL,
    totalAllCashDividends,
    totalAllUnrealizedPL,
    overallWinRate,
    totalSymbols: stockList.length,
    holdingSymbolsCount: stockList.filter(s => s.isHolding).length,
    closedSymbolsCount: stockList.filter(s => !s.isHolding).length,
  };
}

/**
 * Tính toán Bộ Chỉ Số Sharpe & Sortino Đo Lường Tỷ Suất Sinh Lời Vượt Trội / Rủi Ro
 * @param {Array} buyOrders
 * @param {Array} sellOrders
 * @param {Array} portfolio
 * @param {Array} dividends
 * @param {Object} marketPrices
 * @param {Object} fundamentalsMap
 * @param {Number} riskFreeRate - Lãi suất phi rủi ro / tiền gửi (mặc định 5.0%/năm)
 */
export function computeRiskAdjustedRatios(
  buyOrders = [],
  sellOrders = [],
  portfolio = [],
  dividends = [],
  marketPrices = {},
  fundamentalsMap = {},
  riskFreeRate = DEFAULT_BANK_INTEREST_RATE
) {
  const holdingCost = computeTotalHoldingCost(buyOrders, sellOrders);
  const portfolioCapital = computePortfolioCapitalMetrics({
    buyOrders,
    sellOrders,
    dividends,
    holdingCost,
  });
  const totalInvested = portfolioCapital.peakNetCapital;
  if (totalInvested <= 0) {
    return {
      sharpe: 0,
      sortino: 0,
      annualizedReturn: 0,
      portfolioVolatility: 0,
      downsideDeviation: 0,
      ratingText: 'Chưa đủ dữ liệu',
      ratingColor: 'text-gray-400',
      riskFreeRate,
    };
  }

  const realizedPL = sellOrders.reduce((s, o) => s + (o.profitLoss || 0), 0);
  const totalMarketVal = portfolio.reduce((s, p) => {
    const curP = marketPrices[p.symbol]?.price || p.avgCost;
    return s + (p.totalQty * curP);
  }, 0);
  const unrealizedPL = totalMarketVal - holdingCost;
  const cashDividends = (dividends || []).filter(d => d.type === 'CASH').reduce((s, d) => s + (d.netAmount || 0), 0);
  const totalCumulativePL = realizedPL + unrealizedPL + cashDividends;
  const roiPct = (totalCumulativePL / totalInvested) * 100;

  // Xác định khoảng thời gian đầu tư
  const dates = buyOrders.map(b => b.date).filter(Boolean).sort();
  const firstDate = dates[0] ? new Date(dates[0]) : new Date();
  const diffDays = Math.max(1, Math.round((new Date().getTime() - firstDate.getTime()) / (1000 * 86400)));
  const holdingYears = Math.max(diffDays / 365, 0.08); // Tối thiểu ~1 tháng

  // Tỷ suất sinh lời hàng năm (Annualized Return)
  let annualizedReturn = 0;
  if (holdingYears >= 1) {
    const totalReturnFactor = 1 + (totalCumulativePL / totalInvested);
    if (totalReturnFactor > 0) {
      annualizedReturn = (Math.pow(totalReturnFactor, 1 / holdingYears) - 1) * 100;
    } else {
      annualizedReturn = -100;
    }
  } else {
    annualizedReturn = (roiPct / holdingYears);
  }
  // Giới hạn biên độ hiển thị hợp lý
  annualizedReturn = Math.max(-100, Math.min(annualizedReturn, 500));

  // Tính độ biến động danh mục (Portfolio Volatility - Sigma)
  let weightedBeta = 0;
  let validBetaWeight = 0;
  portfolio.forEach(p => {
    const curP = marketPrices[p.symbol]?.price || p.avgCost;
    const val = p.totalQty * curP;
    const beta = fundamentalsMap[p.symbol]?.technicals?.beta;
    if (beta != null && !isNaN(beta)) {
      weightedBeta += val * beta;
      validBetaWeight += val;
    }
  });

  const avgBeta = validBetaWeight > 0 ? (weightedBeta / validBetaWeight) : 1.0;
  // Biến động chuẩn VN-Index
  let portfolioVolatility = Math.max(5.0, avgBeta * VNINDEX_VOLATILITY);

  // Tính độ lệch chuẩn giảm (Downside Deviation) cho Sortino
  // Dựa trên tỷ lệ lệnh lỗ
  const lossTrades = sellOrders.filter(s => (s.profitLoss || 0) < 0);
  const lossRatio = sellOrders.length > 0
    ? (lossTrades.length / sellOrders.length)
    : (DOWNSIDE_DEVIATION_PARAMS.defaultLossRatio ?? 0.3);
  let downsideDeviation = Math.max(
    DOWNSIDE_DEVIATION_PARAMS.minDownsideFloor ?? 3.0,
    portfolioVolatility * Math.sqrt(Math.max(DOWNSIDE_DEVIATION_PARAMS.minLossRatioFloor ?? 0.15, lossRatio))
  );

  // Sharpe Ratio = (R_p - R_f) / Sigma
  const excessReturn = annualizedReturn - riskFreeRate;
  const sharpe = parseFloat((excessReturn / portfolioVolatility).toFixed(2));

  // Sortino Ratio = (R_p - R_f) / Downside Sigma
  const sortino = parseFloat((excessReturn / downsideDeviation).toFixed(2));

  // Xếp hạng chất lượng đầu tư theo thang điểm từ cấu hình
  let ratingText = 'Chưa đủ dữ liệu';
  let ratingColor = 'text-gray-400';

  const brackets = Array.isArray(SHARPE_BRACKETS)
    ? SHARPE_BRACKETS
    : (SHARPE_BRACKETS && typeof SHARPE_BRACKETS === 'object'
        ? Object.values(SHARPE_BRACKETS)
        : []);

  for (const b of brackets) {
    const minVal = b?.minSharpe ?? b?.min ?? -999;
    if (sharpe >= minVal) {
      ratingText = b?.text ?? b?.label ?? 'Chưa đủ dữ liệu';
      ratingColor = b?.color ?? 'text-gray-400';
      break;
    }
  }

  return {
    sharpe,
    sortino,
    annualizedReturn: parseFloat(annualizedReturn.toFixed(1)),
    portfolioVolatility: parseFloat(portfolioVolatility.toFixed(1)),
    downsideDeviation: parseFloat(downsideDeviation.toFixed(1)),
    ratingText,
    ratingColor,
    riskFreeRate,
  };
}

/**
 * Phân Tích Chi Phí Cơ Hội (Opportunity Cost vs Lãi Suất Tiết Kiệm Ngân Hàng)
 * @param {Array} buyOrders
 * @param {Number} totalCumulativePL
 * @param {Number} bankRate - Lãi suất gửi tiết kiệm %/năm (mặc định theo cấu hình)
 */
export function computeOpportunityCost(
  buyOrders = [],
  totalCumulativePL = 0,
  bankRate = DEFAULT_BANK_INTEREST_RATE,
  sellOrders = [],
  dividends = []
) {
  if (!buyOrders || buyOrders.length === 0) {
    return {
      totalSimulatedInterest: 0,
      alphaCash: 0,
      alphaPct: 0,
      bankRoiPct: 0,
      stockRoiPct: 0,
      outperformed: false,
      totalInvested: 0,
      holdingDaysAvg: 0,
      bankRate,
    };
  }

  const now = new Date();
  let grossBuyVolume = 0;
  let grossWeightedDays = 0;

  buyOrders.forEach(b => {
    const cost = b.totalCost || (b.quantity * b.price);
    if (!cost || cost <= 0) return;
    grossBuyVolume += cost;

    let buyDate = b.date ? new Date(b.date) : now;
    if (isNaN(buyDate.getTime())) buyDate = now;
    const days = Math.max(1, Math.floor((now.getTime() - buyDate.getTime()) / (1000 * 86400)));
    grossWeightedDays += days * cost;
  });

  // Dùng Vốn thực tối đa (Peak Net Capital) để không tính trùng lãi tiết kiệm khi đảo hàng xoay vòng vốn
  const holdingCost = computeTotalHoldingCost(buyOrders, sellOrders);
  const portfolioCapital = computePortfolioCapitalMetrics({
    buyOrders,
    sellOrders,
    dividends,
    holdingCost,
  });
  const totalInvested = portfolioCapital.peakNetCapital > 0 ? portfolioCapital.peakNetCapital : grossBuyVolume;
  const holdingDaysAvg = grossBuyVolume > 0 ? Math.round(grossWeightedDays / grossBuyVolume) : 0;

  // Lãi tiết kiệm giả định trên vốn thực tối đa trong khoảng thời gian bình quân
  const totalSimulatedInterest = totalInvested * (bankRate / 100) * (holdingDaysAvg / 365);
  const alphaCash = totalCumulativePL - totalSimulatedInterest;
  const stockRoiPct = totalInvested > 0 ? parseFloat(((totalCumulativePL / totalInvested) * 100).toFixed(2)) : 0;
  const bankRoiPct = totalInvested > 0 ? parseFloat(((totalSimulatedInterest / totalInvested) * 100).toFixed(2)) : 0;
  const alphaPct = parseFloat((stockRoiPct - bankRoiPct).toFixed(2));
  const outperformed = alphaCash >= 0;

  return {
    totalSimulatedInterest: Math.round(totalSimulatedInterest),
    alphaCash: Math.round(alphaCash),
    alphaPct,
    bankRoiPct,
    stockRoiPct,
    outperformed,
    totalInvested,
    holdingDaysAvg,
    bankRate,
  };
}

function parseCandlePoints(rawData, startDate) {
  const rawCandles = rawData?.data || rawData || {};
  const tArr = rawCandles.t || [];
  const cArr = rawCandles.c || [];
  const rawPoints = [];
  for (let i = 0; i < tArr.length; i++) {
    const epochSec = tArr[i];
    const closePoint = cArr[i];
    if (!epochSec || !closePoint || closePoint <= 0) continue;
    const dateStr = new Date(epochSec * 1000).toISOString().slice(0, 10);
    rawPoints.push({ date: dateStr, point: Number(closePoint), timestamp: epochSec });
  }
  rawPoints.sort((a, b) => a.timestamp - b.timestamp);
  let filtered = rawPoints.filter(p => !startDate || p.date >= startDate);
  if (filtered.length === 0 && rawPoints.length > 0) {
    filtered = rawPoints.slice(-30);
  }
  return filtered;
}

function computeSeriesRiskMetrics({
  dates = [],
  portReturns = [],
  benchReturns = [],
  finalPortReturn = 0,
  finalBenchReturn = 0,
  fallbackBeta = 1.0,
  riskFreeAnnualPct = 4.5,
}) {
  const n = Math.min(portReturns.length, benchReturns.length);
  if (n < 2) {
    const excessReturn = parseFloat((finalPortReturn - finalBenchReturn).toFixed(2));
    return {
      excessReturn,
      jensensAlpha: excessReturn,
      realizedBeta: fallbackBeta,
      correlation: 1.0,
      trackingError: 0,
      informationRatio: 0,
      dailyWinRatePct: excessReturn >= 0 ? 100 : 0,
      dailyWins: excessReturn >= 0 ? 1 : 0,
      dailyTotal: 1,
      monthlyWinRatePct: excessReturn >= 0 ? 100 : 0,
      winningMonths: excessReturn >= 0 ? 1 : 0,
      totalMonths: 1,
      cumulativeOutperformPct: excessReturn >= 0 ? 100 : 0,
    };
  }

  // Tính lợi suất từng phiên (daily simple returns từ wealth index 100 + cumReturn)
  const portDaily = [];
  const benchDaily = [];
  const activeDaily = [];
  let dailyWins = 0;
  let cumulativeOutperformDays = 0;

  for (let i = 0; i < n; i++) {
    if (portReturns[i] >= benchReturns[i]) cumulativeOutperformDays++;
    if (i === 0) continue;
    const prevP = Math.max(1, 100 + portReturns[i - 1]);
    const currP = Math.max(1, 100 + portReturns[i]);
    const prevB = Math.max(1, 100 + benchReturns[i - 1]);
    const currB = Math.max(1, 100 + benchReturns[i]);

    const rP = (currP - prevP) / prevP;
    const rB = (currB - prevB) / prevB;
    const active = rP - rB;
    portDaily.push(rP);
    benchDaily.push(rB);
    activeDaily.push(active);
    if (rP > rB) dailyWins++;
  }

  const m = portDaily.length;
  const meanP = portDaily.reduce((s, v) => s + v, 0) / m;
  const meanB = benchDaily.reduce((s, v) => s + v, 0) / m;
  const meanActive = activeDaily.reduce((s, v) => s + v, 0) / m;

  let cov = 0;
  let varP = 0;
  let varB = 0;
  let varActive = 0;

  for (let i = 0; i < m; i++) {
    const dP = portDaily[i] - meanP;
    const dB = benchDaily[i] - meanB;
    const dA = activeDaily[i] - meanActive;
    cov += dP * dB;
    varP += dP * dP;
    varB += dB * dB;
    varActive += dA * dA;
  }

  const denomStd = Math.sqrt(varP * varB);
  const correlation = denomStd > 0
    ? Math.max(-1, Math.min(1, parseFloat((cov / denomStd).toFixed(2))))
    : 1.0;

  const realizedBeta = varB > 1e-12
    ? parseFloat(Math.max(-3, Math.min(5, cov / varB)).toFixed(2))
    : fallbackBeta;

  // Tracking Error thường niên hóa (Annualized Tracking Error %)
  const sampleVarActive = m > 1 ? (varActive / (m - 1)) : 0;
  const trackingError = parseFloat((Math.sqrt(sampleVarActive) * Math.sqrt(252) * 100).toFixed(2));

  // Excess Return & Jensen's Alpha
  const excessReturn = parseFloat((finalPortReturn - finalBenchReturn).toFixed(2));
  const years = Math.max(1 / 12, m / 252);
  const rfPeriodPct = riskFreeAnnualPct * years;
  const jensensAlpha = parseFloat(
    (finalPortReturn - (rfPeriodPct + realizedBeta * (finalBenchReturn - rfPeriodPct))).toFixed(2)
  );

  // Information Ratio = Annualized Active Return / Tracking Error
  const annualizedActivePct = meanActive * 252 * 100;
  const informationRatio = trackingError > 0.05
    ? parseFloat((annualizedActivePct / trackingError).toFixed(2))
    : 0;

  // Tỷ lệ tháng thắng so với benchmark (Monthly Outperformance Win Rate)
  const monthBounds = new Map();
  for (let i = 0; i < n; i++) {
    const d = dates[i] || '';
    const monthKey = d.length >= 7 ? d.slice(0, 7) : 'all';
    if (!monthBounds.has(monthKey)) {
      monthBounds.set(monthKey, { firstIdx: i, lastIdx: i });
    } else {
      monthBounds.get(monthKey).lastIdx = i;
    }
  }
  let winningMonths = 0;
  let totalMonths = 0;
  let prevMonthLastIdx = 0;
  for (const [, bounds] of monthBounds.entries()) {
    const startIdx = totalMonths === 0 ? bounds.firstIdx : prevMonthLastIdx;
    const endIdx = bounds.lastIdx;
    if (endIdx > startIdx) {
      const pStart = Math.max(1, 100 + portReturns[startIdx]);
      const pEnd = Math.max(1, 100 + portReturns[endIdx]);
      const bStart = Math.max(1, 100 + benchReturns[startIdx]);
      const bEnd = Math.max(1, 100 + benchReturns[endIdx]);
      const pMonthRet = (pEnd - pStart) / pStart;
      const bMonthRet = (bEnd - bStart) / bStart;
      totalMonths++;
      if (pMonthRet >= bMonthRet) winningMonths++;
    }
    prevMonthLastIdx = endIdx;
  }
  if (totalMonths === 0) {
    totalMonths = 1;
    if (excessReturn >= 0) winningMonths = 1;
  }

  return {
    excessReturn,
    jensensAlpha,
    realizedBeta,
    correlation,
    trackingError,
    informationRatio,
    dailyWinRatePct: m > 0 ? parseFloat(((dailyWins / m) * 100).toFixed(1)) : 0,
    dailyWins,
    dailyTotal: m,
    monthlyWinRatePct: totalMonths > 0 ? parseFloat(((winningMonths / totalMonths) * 100).toFixed(1)) : 0,
    winningMonths,
    totalMonths,
    cumulativeOutperformPct: n > 0 ? parseFloat(((cumulativeOutperformDays / n) * 100).toFixed(1)) : 0,
  };
}

/**
 * Động cơ So sánh Hiệu suất Danh mục với Chỉ số VN-Index & VN30 (Benchmark Engine)
 * Hỗ trợ:
 * - Đường lợi nhuận danh mục cạnh VN-Index & VN30 trên cùng mốc chuẩn hóa 0.00%
 * - Tái tạo biến động thực theo nến ngày các mã nắm giữ (nếu có symbolCandlesMap) hoặc mô phỏng Beta
 * - Đầy đủ chỉ số định lượng: Excess Return, Jensen's Alpha, Realized Beta, Tracking Error,
 *   Information Ratio, Correlation (r), Tỷ lệ phiên thắng & Tỷ lệ tháng thắng thị trường.
 *
 * @param {Object} params
 * @param {Array} params.buyOrders - Danh sách lệnh mua
 * @param {Array} params.sellOrders - Danh sách lệnh bán
 * @param {Array} params.dividends - Danh sách cổ tức
 * @param {Array} params.portfolio - Danh mục đang nắm giữ
 * @param {Object} params.marketPrices - Thị giá realtime { [sym]: { price } }
 * @param {Object} params.fundamentalsMap - Dữ liệu chỉ số & Beta từng mã
 * @param {Object} params.vnindexData - Dữ liệu nến ngày VN-Index từ DNSE { t: [...], c: [...] }
 * @param {Object} params.vn30Data - Dữ liệu nến ngày VN30 từ DNSE { t: [...], c: [...] }
 * @param {Object} params.symbolCandlesMap - Nến ngày từng mã trong danh mục { [sym]: { t, c } } (tùy chọn)
 * @param {string} params.activeBenchmark - 'VNINDEX' | 'VN30'
 * @param {string} params.timeframe - '1M' | '3M' | '6M' | 'YTD' | '1Y' | 'ALL'
 * @returns {Object} { timeline: Array, summary: Object }
 */
export function computeBenchmarkComparison({
  buyOrders = [],
  sellOrders = [],
  dividends = [],
  portfolio = [],
  marketPrices = {},
  fundamentalsMap = {},
  vnindexData = null,
  vn30Data = null,
  symbolCandlesMap = {},
  activeBenchmark = 'VNINDEX',
  timeframe = '1Y',
} = {}) {
  const now = new Date();
  const nowIso = now.toISOString().slice(0, 10);

  // 1. Xác định ngày bắt đầu T0 theo chu kỳ được chọn qua bộ động cơ Timeframe thống nhất
  const buyDates = buyOrders.map(b => b.date ? String(b.date).slice(0, 10) : '').filter(Boolean).sort();
  const firstTradeDate = buyDates.length > 0 ? buyDates[0] : `${now.getFullYear() - 1}-01-01`;

  const dateRange = calculateDateRange(timeframe, null, null, {
    firstTradeDate,
    now,
  });
  const startDate = dateRange.startDate;

  // 2. Bóc tách dữ liệu nến ngày VN-Index & VN30
  const vnindexPoints = parseCandlePoints(vnindexData, startDate);
  const vn30Points = parseCandlePoints(vn30Data, startDate);

  // Map nhanh điểm đóng cửa VN30 theo ngày để căn khớp trục thời gian với VN-Index
  const vn30ByDate = new Map(vn30Points.map(p => [p.date, p.point]));
  const hasVn30 = vn30Points.length >= 2;

  // Nếu VN-Index rỗng nhưng VN30 có dữ liệu, dùng VN30 làm khung ngày
  const masterPoints = vnindexPoints.length >= 2 ? vnindexPoints : vn30Points;

  // 3. Tính toán vốn thực tối đa toàn danh mục (Peak Net Capital) & P&L thực tế
  const holdingCost = computeTotalHoldingCost(buyOrders, sellOrders);
  const portfolioCapital = computePortfolioCapitalMetrics({
    buyOrders,
    sellOrders,
    dividends,
    startDate: timeframe === 'ALL' ? '' : startDate,
    holdingCost,
  });

  const totalMarketVal = portfolio.reduce((sum, p) => {
    const curP = marketPrices[p.symbol]?.price || p.avgCost || 0;
    return sum + (p.totalQty * curP);
  }, 0);

  const unrealizedPL = totalMarketVal - holdingCost;

  // Lọc lệnh bán và cổ tức trong chu kỳ
  const relevantSellOrders = sellOrders.filter(s => !startDate || (s.date && String(s.date).slice(0, 10) >= startDate));
  const relevantDividends = (dividends || []).filter(d => d.type === 'CASH' && (!startDate || (d.date && String(d.date).slice(0, 10) >= startDate)));

  const periodRealizedPL = relevantSellOrders.reduce((sum, s) => sum + (s.profitLoss || 0), 0);
  const periodCashDividends = relevantDividends.reduce((sum, d) => sum + (d.netAmount || 0), 0);

  // Tổng P&L lũy kế thực tế hiện tại của danh mục trong chu kỳ
  const totalCumulativePL = periodRealizedPL + periodCashDividends + unrealizedPL;
  const effectiveCapital = portfolioCapital.peakNetCapital > 0
    ? portfolioCapital.peakNetCapital
    : (holdingCost > 0 ? holdingCost : 1);
  const finalPortfolioReturn = parseFloat(((totalCumulativePL / effectiveCapital) * 100).toFixed(2));

  // 4. Tính toán hệ số Beta cơ bản gia quyền theo tỷ trọng danh mục
  let weightedBeta = 0;
  let totalBetaWeight = 0;
  portfolio.forEach(p => {
    const curP = marketPrices[p.symbol]?.price || p.avgCost || 0;
    const val = p.totalQty * curP;
    const b = fundamentalsMap[p.symbol]?.technicals?.beta;
    if (b != null && !isNaN(b) && b > 0) {
      weightedBeta += val * b;
      totalBetaWeight += val;
    }
  });
  const fundamentalBeta = totalBetaWeight > 0 ? parseFloat((weightedBeta / totalBetaWeight).toFixed(2)) : 1.0;

  // 4b. Chuẩn bị rổ nến thực tế của các mã đang nắm giữ (nếu caller truyền symbolCandlesMap)
  const symbolDatePriceMaps = [];
  let coveredWeight = 0;
  if (symbolCandlesMap && typeof symbolCandlesMap === 'object' && totalMarketVal > 0) {
    portfolio.forEach(p => {
      const sym = p.symbol?.toUpperCase();
      const raw = symbolCandlesMap[sym];
      const pts = parseCandlePoints(raw, startDate);
      if (pts.length >= 2) {
        const curP = marketPrices[sym]?.price || p.avgCost || 0;
        const weight = (p.totalQty * curP) / totalMarketVal;
        if (weight > 0) {
          symbolDatePriceMaps.push({
            sym,
            weight,
            byDate: new Map(pts.map(pt => [pt.date, pt.point])),
            firstPoint: pts[0].point,
          });
          coveredWeight += weight;
        }
      }
    });
  }
  const hasRealSymbolPath = coveredWeight >= 0.4 && symbolDatePriceMaps.length > 0;

  // 5. Giá trị đầu kỳ / cuối kỳ VN-Index & VN30
  const initialVnindexClose = vnindexPoints.length > 0 ? vnindexPoints[0].point : 1250.0;
  const latestVnindexClose = vnindexPoints.length > 0 ? vnindexPoints[vnindexPoints.length - 1].point : initialVnindexClose;
  const finalVnindexReturn = parseFloat((((latestVnindexClose - initialVnindexClose) / initialVnindexClose) * 100).toFixed(2));

  const initialVn30Close = hasVn30 ? vn30Points[0].point : null;
  const latestVn30Close = hasVn30 ? vn30Points[vn30Points.length - 1].point : null;
  const finalVn30Return = hasVn30
    ? parseFloat((((latestVn30Close - initialVn30Close) / initialVn30Close) * 100).toFixed(2))
    : null;

  // 6. Xây dựng mảng chuỗi thời gian (Timeline) chuẩn hóa về mốc 0.00%
  const timeline = [];
  let runningPeakPortWealth = 100;
  let maxDrawdownPortfolio = 0;
  let runningPeakVniWealth = 100;
  let maxDrawdownVnindex = 0;
  let runningPeakVn30Wealth = 100;
  let maxDrawdownVn30 = 0;

  if (masterPoints.length >= 2) {
    const firstVni = vnindexPoints.length >= 2 ? vnindexPoints[0].point : initialVnindexClose;
    let lastKnownVn30 = initialVn30Close;
    const lastKnownSymPrices = new Map(symbolDatePriceMaps.map(s => [s.sym, s.firstPoint]));

    // Nếu có đường giá thực của các mã nắm giữ, tính chuỗi thô trước rồi neo điểm cuối về finalPortfolioReturn thực tế
    const rawPortPath = [];
    if (hasRealSymbolPath) {
      masterPoints.forEach((pt) => {
        let weightedRet = 0;
        let wSum = 0;
        symbolDatePriceMaps.forEach((s) => {
          const pVal = s.byDate.get(pt.date) ?? lastKnownSymPrices.get(s.sym);
          if (pVal && s.firstPoint > 0) {
            lastKnownSymPrices.set(s.sym, pVal);
            weightedRet += ((pVal - s.firstPoint) / s.firstPoint) * 100 * s.weight;
            wSum += s.weight;
          }
        });
        rawPortPath.push(wSum > 0 ? (weightedRet / wSum) : 0);
      });
    }

    const totalVniChangePct = ((masterPoints[masterPoints.length - 1].point - firstVni) / firstVni) * 100;
    const rawFinalPort = rawPortPath.length > 0 ? rawPortPath[rawPortPath.length - 1] : 0;

    masterPoints.forEach((pt, idx) => {
      const vnindexReturn = parseFloat((((pt.point - firstVni) / firstVni) * 100).toFixed(2));
      const progress = idx / (masterPoints.length - 1);

      let vn30Point = null;
      let vn30Return = null;
      if (hasVn30 && initialVn30Close) {
        const matched = vn30ByDate.get(pt.date) ?? lastKnownVn30;
        lastKnownVn30 = matched;
        vn30Point = Math.round(matched * 100) / 100;
        vn30Return = parseFloat((((matched - initialVn30Close) / initialVn30Close) * 100).toFixed(2));
      }

      let portReturn;
      if (hasRealSymbolPath) {
        // Giữ nguyên nhịp biến động thực hàng ngày của rổ cổ phiếu + phân bổ phần chênh lệch (lãi chốt/cổ tức)
        const drift = progress * (finalPortfolioReturn - rawFinalPort);
        portReturn = parseFloat((rawPortPath[idx] + drift).toFixed(2));
      } else {
        const marketImpact = vnindexReturn * fundamentalBeta;
        const finalMarketImpact = totalVniChangePct * fundamentalBeta;
        const alphaComponent = progress * (finalPortfolioReturn - finalMarketImpact);
        portReturn = parseFloat((alphaComponent + marketImpact).toFixed(2));
      }

      const activeBenchRet = (activeBenchmark === 'VN30' && vn30Return != null) ? vn30Return : vnindexReturn;
      const alphaVsVni = parseFloat((portReturn - vnindexReturn).toFixed(2));
      const alphaVsVn30 = vn30Return != null ? parseFloat((portReturn - vn30Return).toFixed(2)) : null;
      const alpha = parseFloat((portReturn - activeBenchRet).toFixed(2));

      const portWealth = Math.max(0.01, 100 + portReturn);
      if (portWealth > runningPeakPortWealth) runningPeakPortWealth = portWealth;
      const portfolioDrawdown = parseFloat((((portWealth - runningPeakPortWealth) / runningPeakPortWealth) * 100).toFixed(2));
      if (Math.abs(portfolioDrawdown) > maxDrawdownPortfolio) maxDrawdownPortfolio = Math.abs(portfolioDrawdown);

      const vniWealth = Math.max(0.01, 100 + vnindexReturn);
      if (vniWealth > runningPeakVniWealth) runningPeakVniWealth = vniWealth;
      const benchmarkDrawdown = parseFloat((((vniWealth - runningPeakVniWealth) / runningPeakVniWealth) * 100).toFixed(2));
      if (Math.abs(benchmarkDrawdown) > maxDrawdownVnindex) maxDrawdownVnindex = Math.abs(benchmarkDrawdown);

      let vn30Drawdown = null;
      if (vn30Return != null) {
        const vn30Wealth = Math.max(0.01, 100 + vn30Return);
        if (vn30Wealth > runningPeakVn30Wealth) runningPeakVn30Wealth = vn30Wealth;
        vn30Drawdown = parseFloat((((vn30Wealth - runningPeakVn30Wealth) / runningPeakVn30Wealth) * 100).toFixed(2));
        if (Math.abs(vn30Drawdown) > maxDrawdownVn30) maxDrawdownVn30 = Math.abs(vn30Drawdown);
      }

      const dateParts = pt.date.split('-');
      const dateLabel = `${dateParts[2]}/${dateParts[1]}`;

      timeline.push({
        date: pt.date,
        dateLabel,
        vnindexPoint: Math.round(pt.point * 100) / 100,
        vnindexReturn,
        vn30Point,
        vn30Return,
        portfolioReturn: portReturn,
        portfolioDrawdown,
        benchmarkDrawdown,
        vn30Drawdown,
        alpha,
        alphaVsVni,
        alphaVsVn30,
        outperformed: alpha >= 0,
      });
    });
  } else {
    timeline.push({
      date: startDate || nowIso,
      dateLabel: 'Bắt đầu',
      vnindexPoint: initialVnindexClose,
      vnindexReturn: 0.0,
      vn30Point: initialVn30Close,
      vn30Return: hasVn30 ? 0.0 : null,
      portfolioReturn: 0.0,
      portfolioDrawdown: 0.0,
      benchmarkDrawdown: 0.0,
      vn30Drawdown: hasVn30 ? 0.0 : null,
      alpha: 0.0,
      alphaVsVni: 0.0,
      alphaVsVn30: hasVn30 ? 0.0 : null,
      outperformed: true,
    });
    const activeFinalBench = (activeBenchmark === 'VN30' && finalVn30Return != null) ? finalVn30Return : finalVnindexReturn;
    timeline.push({
      date: nowIso,
      dateLabel: 'Hiện tại',
      vnindexPoint: latestVnindexClose,
      vnindexReturn: finalVnindexReturn,
      vn30Point: latestVn30Close,
      vn30Return: finalVn30Return,
      portfolioReturn: finalPortfolioReturn,
      portfolioDrawdown: finalPortfolioReturn < 0 ? finalPortfolioReturn : 0.0,
      benchmarkDrawdown: finalVnindexReturn < 0 ? finalVnindexReturn : 0.0,
      vn30Drawdown: finalVn30Return != null && finalVn30Return < 0 ? finalVn30Return : (hasVn30 ? 0.0 : null),
      alpha: parseFloat((finalPortfolioReturn - activeFinalBench).toFixed(2)),
      alphaVsVni: parseFloat((finalPortfolioReturn - finalVnindexReturn).toFixed(2)),
      alphaVsVn30: finalVn30Return != null ? parseFloat((finalPortfolioReturn - finalVn30Return).toFixed(2)) : null,
      outperformed: finalPortfolioReturn >= activeFinalBench,
    });
  }

  // 7. Tính đầy đủ chỉ số định lượng cho cả VN-Index & VN30
  const dates = timeline.map(t => t.date);
  const portSeries = timeline.map(t => t.portfolioReturn);
  const vniSeries = timeline.map(t => t.vnindexReturn);

  const vsVnindex = computeSeriesRiskMetrics({
    dates,
    portReturns: portSeries,
    benchReturns: vniSeries,
    finalPortReturn: finalPortfolioReturn,
    finalBenchReturn: finalVnindexReturn,
    fallbackBeta: fundamentalBeta,
  });

  const vsVn30 = hasVn30
    ? computeSeriesRiskMetrics({
        dates,
        portReturns: portSeries,
        benchReturns: timeline.map(t => t.vn30Return ?? 0),
        finalPortReturn: finalPortfolioReturn,
        finalBenchReturn: finalVn30Return,
        fallbackBeta: fundamentalBeta,
      })
    : null;

  const useVn30 = activeBenchmark === 'VN30' && vsVn30 != null;
  const activeMetrics = useVn30 ? vsVn30 : vsVnindex;
  const activeBenchReturn = useVn30 ? finalVn30Return : finalVnindexReturn;
  const activeMaxDrawdownBench = useVn30 ? maxDrawdownVn30 : maxDrawdownVnindex;

  return {
    timeline,
    summary: {
      activeBenchmark: useVn30 ? 'VN30' : 'VNINDEX',
      hasVn30,
      hasRealSymbolPath,
      portfolioReturn: finalPortfolioReturn,
      benchmarkReturn: activeBenchReturn,
      vnindexReturn: finalVnindexReturn,
      vn30Return: finalVn30Return,
      alpha: activeMetrics.excessReturn,
      jensensAlpha: activeMetrics.jensensAlpha,
      outperformed: activeMetrics.excessReturn >= 0,
      portfolioBeta: activeMetrics.realizedBeta,
      fundamentalBeta,
      correlation: activeMetrics.correlation,
      trackingError: activeMetrics.trackingError,
      informationRatio: activeMetrics.informationRatio,
      winRateDaysPct: activeMetrics.cumulativeOutperformPct,
      dailyWinRatePct: activeMetrics.dailyWinRatePct,
      dailyWins: activeMetrics.dailyWins,
      dailyTotal: activeMetrics.dailyTotal,
      monthlyWinRatePct: activeMetrics.monthlyWinRatePct,
      winningMonths: activeMetrics.winningMonths,
      totalMonths: activeMetrics.totalMonths,
      maxDrawdownPortfolio: parseFloat(maxDrawdownPortfolio.toFixed(1)),
      maxDrawdownBenchmark: parseFloat(activeMaxDrawdownBench.toFixed(1)),
      maxDrawdownVnindex: parseFloat(maxDrawdownVnindex.toFixed(1)),
      maxDrawdownVn30: hasVn30 ? parseFloat(maxDrawdownVn30.toFixed(1)) : null,
      initialVnindex: initialVnindexClose,
      latestVnindex: latestVnindexClose,
      initialVn30: initialVn30Close,
      latestVn30: latestVn30Close,
      vsVnindex,
      vsVn30,
      timeframe,
      startDate,
      endDate: nowIso,
      totalInvested: Math.round(effectiveCapital),
      totalBuyVolume: portfolioCapital.totalBuyVolume,
      capitalTurnover: portfolioCapital.capitalTurnover,
      totalCumulativePL: Math.round(totalCumulativePL),
    },
  };
}

