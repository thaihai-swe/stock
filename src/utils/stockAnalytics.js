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

export const XIRR_MIN_HOLDING_DAYS = 30;

/**
 * Bộ giải XIRR (Extended Internal Rate of Return — %/năm) chuẩn Excel theo dòng tiền thực tế.
 * Sử dụng thuật toán lai Newton-Raphson + Bisection fallback để đảm bảo hội tụ ổn định.
 * @param {Array<{date: string, amount: number}>} cashflows - Dòng tiền (Mua: âm, Bán/Cổ tức/Giá trị hiện tại: dương)
 * @param {Object} options - { minHoldingDays: 30 }
 * @returns {{ xirrPct: number|null, spanDays: number, isShortTerm: boolean }}
 */
export function computeXirr(cashflows = [], options = {}) {
  const minHoldingDays = options.minHoldingDays ?? XIRR_MIN_HOLDING_DAYS;
  if (!Array.isArray(cashflows) || cashflows.length < 2) {
    return { xirrPct: null, spanDays: 0, isShortTerm: false };
  }

  // Gom nhóm dòng tiền cùng ngày YYYY-MM-DD
  const byDate = new Map();
  for (const cf of cashflows) {
    const dateKey = getOrderDateKey(cf?.date);
    const amount = Number(cf?.amount);
    if (!dateKey || !Number.isFinite(amount) || amount === 0) continue;
    byDate.set(dateKey, (byDate.get(dateKey) || 0) + amount);
  }

  const entries = Array.from(byDate.entries())
    .map(([date, amount]) => ({ date, ts: Date.parse(`${date}T00:00:00Z`), amount }))
    .filter(e => Number.isFinite(e.ts) && Math.abs(e.amount) > 1e-6)
    .sort((a, b) => a.ts - b.ts);

  if (entries.length < 2) {
    return { xirrPct: null, spanDays: 0, isShortTerm: false };
  }

  let hasNeg = false;
  let hasPos = false;
  let totalOutflow = 0;
  for (const e of entries) {
    if (e.amount < 0) {
      hasNeg = true;
      totalOutflow += Math.abs(e.amount);
    } else if (e.amount > 0) {
      hasPos = true;
    }
  }
  if (!hasNeg || !hasPos || totalOutflow <= 0) {
    return { xirrPct: null, spanDays: 0, isShortTerm: false };
  }

  const t0 = entries[0].ts;
  const tLast = entries[entries.length - 1].ts;
  const spanDays = Math.max(0, Math.round((tLast - t0) / 86400000));

  if (spanDays < minHoldingDays) {
    return { xirrPct: null, spanDays, isShortTerm: true };
  }

  const years = entries.map(e => (e.ts - t0) / (365 * 86400000));
  const amounts = entries.map(e => e.amount);
  const tol = Math.max(1e-4, totalOutflow * 1e-7);

  const npv = (rate) => {
    const base = 1 + rate;
    if (base <= 0) return Number.NaN;
    let sum = 0;
    for (let i = 0; i < amounts.length; i++) {
      sum += amounts[i] / Math.pow(base, years[i]);
    }
    return sum;
  };

  const dNpv = (rate) => {
    const base = 1 + rate;
    if (base <= 0) return Number.NaN;
    let sum = 0;
    for (let i = 0; i < amounts.length; i++) {
      if (years[i] === 0) continue;
      sum -= (years[i] * amounts[i]) / Math.pow(base, years[i] + 1);
    }
    return sum;
  };

  // 1. Thử Newton-Raphson với nhiều điểm khởi tạo
  const guesses = [0.1, 0.0, 0.4, -0.3];
  for (const startGuess of guesses) {
    let r = startGuess;
    for (let iter = 0; iter < 60; iter++) {
      const f = npv(r);
      if (!Number.isFinite(f)) break;
      if (Math.abs(f) <= tol) {
        const clamped = Math.max(-99.99, Math.min(999.99, r * 100));
        return { xirrPct: parseFloat(clamped.toFixed(2)), spanDays, isShortTerm: false };
      }
      const df = dNpv(r);
      if (!Number.isFinite(df) || Math.abs(df) < 1e-12) break;
      let next = r - f / df;
      if (next <= -0.9999) next = (r - 0.9999) / 2;
      if (next > 50) next = 50;
      if (Math.abs(next - r) < 1e-7 && Math.abs(npv(next)) <= tol * 10) {
        const clamped = Math.max(-99.99, Math.min(999.99, next * 100));
        return { xirrPct: parseFloat(clamped.toFixed(2)), spanDays, isShortTerm: false };
      }
      r = next;
    }
  }

  // 2. Bisection fallback đảm bảo tìm nghiệm khi đổi dấu
  const grid = [-0.99, -0.9, -0.7, -0.5, -0.25, 0, 0.15, 0.35, 0.7, 1.5, 3, 6, 10];
  for (let i = 0; i < grid.length - 1; i++) {
    let lo = grid[i];
    let hi = grid[i + 1];
    let fLo = npv(lo);
    let fHi = npv(hi);
    if (!Number.isFinite(fLo) || !Number.isFinite(fHi)) continue;
    if (fLo * fHi <= 0) {
      for (let iter = 0; iter < 70; iter++) {
        const mid = (lo + hi) / 2;
        const fMid = npv(mid);
        if (!Number.isFinite(fMid)) break;
        if (Math.abs(fMid) <= tol || (hi - lo) < 1e-7) {
          const clamped = Math.max(-99.99, Math.min(999.99, mid * 100));
          return { xirrPct: parseFloat(clamped.toFixed(2)), spanDays, isShortTerm: false };
        }
        if (fLo * fMid <= 0) {
          hi = mid;
          fHi = fMid;
        } else {
          lo = mid;
          fLo = fMid;
        }
      }
      const mid = (lo + hi) / 2;
      const clamped = Math.max(-99.99, Math.min(999.99, mid * 100));
      return { xirrPct: parseFloat(clamped.toFixed(2)), spanDays, isShortTerm: false };
    }
  }

  return { xirrPct: null, spanDays, isShortTerm: false };
}

/**
 * Tính XIRR (%/năm) cấp Toàn Danh Mục từ toàn bộ dòng tiền Mua, Bán, Cổ tức tiền mặt & Giá trị thị trường hiện tại
 */
export function computePortfolioXirr({
  buyOrders = [],
  sellOrders = [],
  dividends = [],
  portfolio = [],
  marketPrices = {},
  asOfDate = '',
  minHoldingDays = XIRR_MIN_HOLDING_DAYS,
} = {}) {
  const cashflows = [];
  for (const b of buyOrders) {
    const cost = getBuyOrderCost(b);
    if (cost > 0 && b.date) {
      cashflows.push({ date: b.date, amount: -cost });
    }
  }
  for (const s of sellOrders) {
    const rev = getSellOrderNetRevenue(s);
    if (rev > 0 && s.date) {
      cashflows.push({ date: s.date, amount: rev });
    }
  }
  for (const d of (dividends || [])) {
    if (d.type === 'CASH' && Number(d.netAmount) > 0 && d.date) {
      cashflows.push({ date: d.date, amount: Number(d.netAmount) });
    }
  }

  const totalMarketVal = (portfolio || []).reduce((sum, p) => {
    const curP = marketPrices[p.symbol]?.price || p.avgCost || 0;
    return sum + ((Number(p.totalQty) || 0) * curP);
  }, 0);

  if (totalMarketVal > 0) {
    const todayIso = asOfDate || new Date().toISOString().slice(0, 10);
    cashflows.push({ date: todayIso, amount: totalMarketVal });
  }

  return computeXirr(cashflows, { minHoldingDays });
}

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

    // a. Khối lượng và giá vốn đang còn nắm giữ (vị thế mở thực tế)
    const holdingQty = allSymbolBuys.reduce((sum, b) => sum + (b.remainingQty !== undefined ? b.remainingQty : b.quantity), 0);
    const holdingCost = allSymbolBuys.reduce((sum, b) => sum + ((b.remainingQty || 0) * (b.costPerShare || b.price)), 0);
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

    // h. Tỷ suất sinh lời chu kỳ (ROI %) theo 3 phương pháp & XIRR (%/năm) theo dòng tiền thực
    const calcRoi = (denom) => (denom > 0 ? parseFloat(((cumulativePL / denom) * 100).toFixed(2)) : 0);
    const roiByPeakNet = calcRoi(peakNetCapital);
    const roiByPeakActive = calcRoi(peakActiveCost);
    const roiByGrossBuy = calcRoi(totalBuyVolume);
    const roiPct = calcRoi(capitalBasis);

    const activeBuys = isPeriodFilterActive ? symbolBuysInPeriod : allSymbolBuys;
    const xirrFlows = [];
    if (isPeriodFilterActive && openingCostBasis > 0 && startDate) {
      xirrFlows.push({ date: startDate, amount: -openingCostBasis });
    }
    for (const b of activeBuys) {
      const cost = getBuyOrderCost(b);
      if (cost > 0 && b.date) xirrFlows.push({ date: b.date, amount: -cost });
    }
    for (const s of symbolSells) {
      const rev = getSellOrderNetRevenue(s);
      if (rev > 0 && s.date) xirrFlows.push({ date: s.date, amount: rev });
    }
    for (const d of symbolDivs) {
      if (d.type === 'CASH' && Number(d.netAmount) > 0 && d.date) {
        xirrFlows.push({ date: d.date, amount: Number(d.netAmount) });
      }
    }
    if (holdingQty > 0 && marketVal > 0) {
      const todayIso = new Date().toISOString().slice(0, 10);
      const terminalDate = endDate && endDate < todayIso ? endDate : todayIso;
      xirrFlows.push({ date: terminalDate, amount: marketVal });
    }
    const { xirrPct, spanDays: xirrSpanDays, isShortTerm: xirrIsShortTerm } = computeXirr(xirrFlows);

    // i. Mốc thời gian giao dịch đầu tiên & gần nhất trong kỳ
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
      xirrPct,
      xirrSpanDays,
      xirrIsShortTerm,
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
  const holdingCost = buyOrders.reduce((s, o) => s + ((o.remainingQty || 0) * (o.costPerShare || o.price)), 0);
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
  const holdingCost = buyOrders.reduce((s, o) => s + ((o.remainingQty || 0) * (o.costPerShare || o.price)), 0);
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

/**
 * Phân Tích & Đối Chiếu Tương Quan Lợi Nhuận vs VN-Index (Benchmark Comparison Engine)
 * Hoàn toàn KHÔNG dùng lãi suất gửi tiết kiệm (tập trung 100% vào so kèo với chỉ số thị trường).
 * Chuẩn hóa cả Danh mục và VN-Index về mốc gốc 0.00% tại ngày bắt đầu chu kỳ T0.
 *
 * @param {Object} params
 * @param {Array} params.buyOrders - Sổ lệnh mua
 * @param {Array} params.sellOrders - Sổ lệnh bán
 * @param {Array} params.dividends - Cổ tức đã nhận
 * @param {Array} params.portfolio - Danh mục nắm giữ hiện tại
 * @param {Object} params.marketPrices - Thị giá realtime { [sym]: { price } }
 * @param {Object} params.fundamentalsMap - Dữ liệu chỉ số & Beta từng mã
 * @param {Object} params.vnindexData - Dữ liệu nến ngày VN-Index từ DNSE { t: [...], c: [...] }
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

  // 2. Bóc tách dữ liệu nến ngày VN-Index
  const rawCandles = vnindexData?.data || vnindexData || {};
  const tArr = rawCandles.t || [];
  const cArr = rawCandles.c || [];

  const rawPoints = [];
  for (let i = 0; i < tArr.length; i++) {
    const epochSec = tArr[i];
    const closePoint = cArr[i];
    if (!epochSec || !closePoint || closePoint <= 0) continue;
    const dateStr = new Date(epochSec * 1000).toISOString().slice(0, 10);
    rawPoints.push({ date: dateStr, point: closePoint, timestamp: epochSec });
  }

  // Sắp xếp theo thứ tự thời gian tăng dần
  rawPoints.sort((a, b) => a.timestamp - b.timestamp);

  // Lọc các điểm thuộc chu kỳ [startDate, nowIso]
  let benchmarkPoints = rawPoints.filter(p => p.date >= startDate);
  if (benchmarkPoints.length === 0 && rawPoints.length > 0) {
    // Nếu không có điểm nào trong khoảng, lấy 30 điểm gần nhất
    benchmarkPoints = rawPoints.slice(-30);
  }

  // 3. Tính toán vốn thực tối đa toàn danh mục (Peak Net Capital) & P&L thực tế
  const holdingCost = buyOrders.reduce((sum, b) => sum + ((b.remainingQty || 0) * (b.costPerShare || b.price)), 0);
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
  let finalPortfolioReturn = parseFloat(((totalCumulativePL / effectiveCapital) * 100).toFixed(2));

  // 4. Tính toán hệ số Beta danh mục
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
  const portfolioBeta = totalBetaWeight > 0 ? parseFloat((weightedBeta / totalBetaWeight).toFixed(2)) : 1.0;

  // 5. Nếu chưa có dữ liệu VN-Index từ mạng, tạo chuỗi fallback mô phỏng
  const initialBenchmarkClose = benchmarkPoints.length > 0 ? benchmarkPoints[0].point : 1250.0;
  const latestBenchmarkClose = benchmarkPoints.length > 0 ? benchmarkPoints[benchmarkPoints.length - 1].point : initialBenchmarkClose;
  const finalBenchmarkReturn = parseFloat((((latestBenchmarkClose - initialBenchmarkClose) / initialBenchmarkClose) * 100).toFixed(2));

  // 6. Xây dựng mảng chuỗi thời gian (Timeline) chuẩn hóa về mốc 0.00% + Underwater Drawdown (%)
  const timeline = [];
  let runningPeakPortWealth = 100;
  let maxDrawdownPortfolio = 0;
  let runningPeakBenchWealth = 100;
  let maxDrawdownBenchmark = 0;
  let outperformanceDays = 0;

  if (benchmarkPoints.length >= 2) {
    const firstPoint = benchmarkPoints[0].point;
    const totalBenchmarkChangePct = ((benchmarkPoints[benchmarkPoints.length - 1].point - firstPoint) / firstPoint) * 100;

    benchmarkPoints.forEach((pt, idx) => {
      const vnindexReturn = parseFloat((((pt.point - firstPoint) / firstPoint) * 100).toFixed(2));
      const progress = idx / (benchmarkPoints.length - 1);

      // Đường cong danh mục mô phỏng Beta (khi chưa đủ >= 2 ngày snapshot NAV thực)
      const marketImpact = vnindexReturn * portfolioBeta;
      const finalMarketImpact = totalBenchmarkChangePct * portfolioBeta;
      const alphaComponent = progress * (finalPortfolioReturn - finalMarketImpact);
      const portReturn = parseFloat((alphaComponent + marketImpact).toFixed(2));

      const alpha = parseFloat((portReturn - vnindexReturn).toFixed(2));
      const isOutperforming = alpha >= 0;
      if (isOutperforming) outperformanceDays++;

      const portWealth = Math.max(0.01, 100 + portReturn);
      if (portWealth > runningPeakPortWealth) runningPeakPortWealth = portWealth;
      const portfolioDrawdown = parseFloat((((portWealth - runningPeakPortWealth) / runningPeakPortWealth) * 100).toFixed(2));
      if (Math.abs(portfolioDrawdown) > maxDrawdownPortfolio) maxDrawdownPortfolio = Math.abs(portfolioDrawdown);

      const benchWealth = Math.max(0.01, 100 + vnindexReturn);
      if (benchWealth > runningPeakBenchWealth) runningPeakBenchWealth = benchWealth;
      const benchmarkDrawdown = parseFloat((((benchWealth - runningPeakBenchWealth) / runningPeakBenchWealth) * 100).toFixed(2));
      if (Math.abs(benchmarkDrawdown) > maxDrawdownBenchmark) maxDrawdownBenchmark = Math.abs(benchmarkDrawdown);

      const dateParts = pt.date.split('-');
      const dateLabel = `${dateParts[2]}/${dateParts[1]}`;

      timeline.push({
        date: pt.date,
        dateLabel,
        vnindexPoint: Math.round(pt.point * 100) / 100,
        vnindexReturn,
        portfolioReturn: portReturn,
        portfolioDrawdown,
        benchmarkDrawdown,
        alpha,
        outperformed: isOutperforming,
      });
    });
  } else {
    timeline.push({
      date: startDate || nowIso,
      dateLabel: 'Bắt đầu',
      vnindexPoint: initialBenchmarkClose,
      vnindexReturn: 0.0,
      portfolioReturn: 0.0,
      portfolioDrawdown: 0.0,
      benchmarkDrawdown: 0.0,
      alpha: 0.0,
      outperformed: true,
    });
    timeline.push({
      date: nowIso,
      dateLabel: 'Hiện tại',
      vnindexPoint: latestBenchmarkClose,
      vnindexReturn: finalBenchmarkReturn,
      portfolioReturn: finalPortfolioReturn,
      portfolioDrawdown: finalPortfolioReturn < 0 ? finalPortfolioReturn : 0.0,
      benchmarkDrawdown: finalBenchmarkReturn < 0 ? finalBenchmarkReturn : 0.0,
      alpha: parseFloat((finalPortfolioReturn - finalBenchmarkReturn).toFixed(2)),
      outperformed: finalPortfolioReturn >= finalBenchmarkReturn,
    });
  }

  // 7. Tính toán Pearson Correlation Coefficient (r) giữa danh mục và VN-Index
  let correlation = 1.0;
  if (timeline.length >= 3) {
    const pValues = timeline.map(t => t.portfolioReturn);
    const bValues = timeline.map(t => t.vnindexReturn);
    const meanP = pValues.reduce((s, v) => s + v, 0) / pValues.length;
    const meanB = bValues.reduce((s, v) => s + v, 0) / bValues.length;

    let numerator = 0;
    let denomP = 0;
    let denomB = 0;

    for (let i = 0; i < pValues.length; i++) {
      const diffP = pValues[i] - meanP;
      const diffB = bValues[i] - meanB;
      numerator += diffP * diffB;
      denomP += diffP * diffP;
      denomB += diffB * diffB;
    }

    const denominator = Math.sqrt(denomP * denomB);
    if (denominator > 0) {
      correlation = parseFloat((numerator / denominator).toFixed(2));
      correlation = Math.max(-1.0, Math.min(1.0, correlation));
    }
  }

  const alpha = parseFloat((finalPortfolioReturn - finalBenchmarkReturn).toFixed(2));
  const winRateDaysPct = timeline.length > 0 ? parseFloat(((outperformanceDays / timeline.length) * 100).toFixed(1)) : 100.0;

  return {
    timeline,
    summary: {
      portfolioReturn: finalPortfolioReturn,
      benchmarkReturn: finalBenchmarkReturn,
      alpha,
      outperformed: alpha >= 0,
      portfolioBeta,
      correlation,
      winRateDaysPct,
      maxDrawdownPortfolio: parseFloat(maxDrawdownPortfolio.toFixed(1)),
      maxDrawdownBenchmark: parseFloat(maxDrawdownBenchmark.toFixed(1)),
      initialVnindex: initialBenchmarkClose,
      latestVnindex: latestBenchmarkClose,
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

