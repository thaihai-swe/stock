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

export function getOrderDateKey(dateStr) {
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
