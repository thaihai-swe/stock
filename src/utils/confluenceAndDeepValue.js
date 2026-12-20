/**
 * Động Cơ Hội Tụ Cơ Bản × Kỹ Thuật (4 Góc Phần Tư) & Bộ Quét Tiền Mặt Ròng Graham
 */

export const CONFLUENCE_QUADRANTS = {
  GOLDEN_BUY: {
    id: 'GOLDEN_BUY',
    label: 'Vùng Vàng Giải Ngân',
    shortLabel: 'Rẻ + Kỹ Thuật Lên',
    icon: '🟢',
    color: '#10b981',
    cardClass: 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-800/70',
    badgeClass: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200',
    action: 'Ưu tiên giải ngân / gia tăng tỷ trọng — hội tụ cả biên an toàn lẫn dòng tiền kỹ thuật.',
  },
  FALLING_KNIFE: {
    id: 'FALLING_KNIFE',
    label: 'Rẻ Nhưng Đang Rơi',
    shortLabel: 'Rẻ + Kỹ Thuật Yếu',
    icon: '🟡',
    color: '#f59e0b',
    cardClass: 'bg-amber-50/70 dark:bg-amber-950/25 border-amber-200 dark:border-amber-800/70',
    badgeClass: 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200',
    action: 'Kiên nhẫn chờ tạo đáy hoặc chia nhỏ DCA từng phần — tránh bắt dao rơi một lần.',
  },
  MOMENTUM_HOLD: {
    id: 'MOMENTUM_HOLD',
    label: 'Đà Tăng Nóng / Định Giá Cao',
    shortLabel: 'Đắt + Kỹ Thuật Mạnh',
    icon: '🔵',
    color: '#3b82f6',
    cardClass: 'bg-blue-50/70 dark:bg-blue-950/25 border-blue-200 dark:border-blue-800/70',
    badgeClass: 'bg-blue-100 text-blue-800 dark:bg-blue-900/60 dark:text-blue-200',
    action: 'Nắm giữ theo Trailing Stop nếu đang có hàng; hạn chế mua đuổi vì biên an toàn đã mỏng.',
  },
  DANGER_EXIT: {
    id: 'DANGER_EXIT',
    label: 'Vùng Nguy Hiểm',
    shortLabel: 'Đắt + Kỹ Thuật Gãy',
    icon: '🔴',
    color: '#f43f5e',
    cardClass: 'bg-rose-50/70 dark:bg-rose-950/25 border-rose-200 dark:border-rose-800/70',
    badgeClass: 'bg-rose-100 text-rose-800 dark:bg-rose-900/60 dark:text-rose-200',
    action: 'Ưu tiên hạ tỷ trọng / chốt lời cơ cấu sang các mã nằm ở Vùng Vàng.',
  },
};

export const MOS_THRESHOLD_DEFAULT = 10; // Biên an toàn >= 10% là vùng Rẻ/Hấp dẫn
export const TECH_THRESHOLD_DEFAULT = 0; // Tech Score >= 0 là xu hướng tích cực/ổn định

/**
 * Phân loại 1 mã cổ phiếu vào 1 trong 4 góc phần tư Hội Tụ Cơ Bản × Kỹ Thuật.
 */
export function classifyConfluenceQuadrant(stock, mosThreshold = MOS_THRESHOLD_DEFAULT, techThreshold = TECH_THRESHOLD_DEFAULT) {
  const mos = Number(stock?.marginOfSafety);
  const tech = Number(stock?.techScore ?? 0);
  if (!Number.isFinite(mos)) return null;

  const isCheap = mos >= mosThreshold;
  const isTechStrong = tech >= techThreshold;

  if (isCheap && isTechStrong) return CONFLUENCE_QUADRANTS.GOLDEN_BUY;
  if (isCheap && !isTechStrong) return CONFLUENCE_QUADRANTS.FALLING_KNIFE;
  if (!isCheap && isTechStrong) return CONFLUENCE_QUADRANTS.MOMENTUM_HOLD;
  return CONFLUENCE_QUADRANTS.DANGER_EXIT;
}

/**
 * Xây dựng dữ liệu Ma Trận Hội Tụ 4 Góc Phần Tư cho ScatterChart & 4 thẻ góc phần tư.
 */
export function buildConfluenceMatrix(
  stocks = [],
  {
    portfolioSymbols = [],
    watchlistSymbols = [],
    scope = 'ALL', // 'ALL' | 'PORTFOLIO_WATCHLIST' | 'PORTFOLIO'
    mosThreshold = MOS_THRESHOLD_DEFAULT,
    techThreshold = TECH_THRESHOLD_DEFAULT,
  } = {}
) {
  const portSet = new Set((portfolioSymbols || []).map(s => String(s).toUpperCase()));
  const watchSet = new Set((watchlistSymbols || []).map(s => String(s).toUpperCase()));

  const buckets = {
    GOLDEN_BUY: [],
    FALLING_KNIFE: [],
    MOMENTUM_HOLD: [],
    DANGER_EXIT: [],
  };

  const points = [];

  for (const s of stocks || []) {
    const sym = String(s.symbol || '').toUpperCase();
    const inPortfolio = portSet.has(sym);
    const inWatchlist = watchSet.has(sym);

    if (scope === 'PORTFOLIO' && !inPortfolio) continue;
    if (scope === 'PORTFOLIO_WATCHLIST' && !inPortfolio && !inWatchlist) continue;

    const quadrant = classifyConfluenceQuadrant(s, mosThreshold, techThreshold);
    if (!quadrant) continue;

    const enriched = {
      ...s,
      symbol: sym,
      inPortfolio,
      inWatchlist,
      quadrantId: quadrant.id,
      quadrant,
      // Kẹp nhẹ tọa độ hiển thị trên biểu đồ để không bị ngoại lai phá khung
      plotMos: Math.max(-60, Math.min(80, Number(s.marginOfSafety))),
      plotTech: Math.max(-100, Math.min(100, Number(s.techScore ?? 0))),
    };

    buckets[quadrant.id].push(enriched);
    points.push(enriched);
  }

  // Sắp xếp từng góc phần tư theo MoS giảm dần
  Object.keys(buckets).forEach(k => {
    buckets[k].sort((a, b) => (b.marginOfSafety ?? -999) - (a.marginOfSafety ?? -999));
  });

  return {
    total: points.length,
    points,
    buckets,
    thresholds: { mosThreshold, techThreshold },
  };
}

/**
 * Phân loại bậc định giá Tiền Mặt Ròng theo tinh thần Benjamin Graham.
 */
export function classifyGrahamNetCashTier(stock) {
  if (stock.isBank) {
    return {
      code: 'BANK_EXEMPT',
      label: 'Ngân Hàng / Tài Chính',
      badgeClass: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
    };
  }
  const ncPct = stock.netCashToMarketCapPct;
  const pb = stock.pb;

  if (ncPct !== null && ncPct >= 30) {
    return {
      code: 'NET_CASH_BARGAIN',
      label: '💎 Siêu Rẻ Tiền Mặt (≥30% VH)',
      badgeClass: 'bg-purple-100 text-purple-800 dark:bg-purple-950/70 dark:text-purple-300',
    };
  }
  if (stock.netCashBn > 0 && pb !== null && pb > 0 && pb < 1.0) {
    return {
      code: 'NET_CASH_BELOW_BOOK',
      label: '💎 Tiền Ròng Dương + P/B < 1x',
      badgeClass: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300',
    };
  }
  if (stock.netCashBn > 0) {
    return {
      code: 'NET_CASH_POSITIVE',
      label: '🟢 Tiền Mặt Ròng Dương',
      badgeClass: 'bg-teal-100 text-teal-800 dark:bg-teal-950/70 dark:text-teal-300',
    };
  }
  if (pb !== null && pb > 0 && pb < 1.0) {
    return {
      code: 'BELOW_BOOK',
      label: '🔵 Dưới Sổ Sách (P/B < 1x)',
      badgeClass: 'bg-blue-100 text-blue-800 dark:bg-blue-950/70 dark:text-blue-300',
    };
  }
  return {
    code: 'STANDARD',
    label: 'Nợ Ròng Dương',
    badgeClass: 'bg-gray-100 text-gray-600 dark:bg-slate-800 dark:text-slate-400',
  };
}

/**
 * Lọc và xếp hạng danh sách cổ phiếu cho Bộ Quét Tiền Mặt Ròng Graham.
 */
export function filterAndRankNetCashStocks(
  stocks = [],
  {
    excludeBanks = true,
    onlyPositiveNetCash = false,
    onlyBelowBook = false,
    minNetCashPct = -999,
  } = {}
) {
  const enriched = (stocks || [])
    .filter(s => s.hasFinancials || s.cashTotalBn > 0 || s.totalDebtBn > 0 || (s.pb && s.pb > 0))
    .map(s => ({
      ...s,
      grahamTier: classifyGrahamNetCashTier(s),
    }));

  const filtered = enriched.filter(s => {
    if (excludeBanks && s.isBank) return false;
    if (onlyPositiveNetCash && !(s.netCashBn > 0)) return false;
    if (onlyBelowBook && !(s.pb !== null && s.pb > 0 && s.pb < 1.0)) return false;
    if (minNetCashPct > -999) {
      if (s.netCashToMarketCapPct === null || s.netCashToMarketCapPct < minNetCashPct) return false;
    }
    return true;
  });

  // Sắp xếp theo Net Cash / Vốn hóa (%) giảm dần, sau đó đến Tiền mặt ròng (tỷ) giảm dần
  filtered.sort((a, b) => {
    const pctA = a.netCashToMarketCapPct ?? -9999;
    const pctB = b.netCashToMarketCapPct ?? -9999;
    if (pctB !== pctA) return pctB - pctA;
    return (b.netCashBn ?? -9999) - (a.netCashBn ?? -9999);
  });

  const nonBankAll = enriched.filter(s => !s.isBank);
  const positiveNetCashCount = nonBankAll.filter(s => s.netCashBn > 0).length;
  const belowBookCount = enriched.filter(s => s.pb !== null && s.pb > 0 && s.pb < 1.0).length;
  const topNetCashStock = nonBankAll
    .filter(s => s.netCashToMarketCapPct !== null)
    .sort((a, b) => b.netCashToMarketCapPct - a.netCashToMarketCapPct)[0] || null;

  return {
    items: filtered,
    stats: {
      scannedCount: enriched.length,
      positiveNetCashCount,
      belowBookCount,
      topNetCashStock,
    },
  };
}
