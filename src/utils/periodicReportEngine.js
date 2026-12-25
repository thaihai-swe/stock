import { fmtMoney, getStockSector } from './format.js';

/**
 * Xác định khoảng ngày [startDate, endDate] (YYYY-MM-DD) và nhãn hiển thị cho kỳ báo cáo.
 */
export function resolveReportPeriod({ periodType = 'month', year, month, quarter } = {}) {
  const now = new Date();
  const safeYear = Number(year) || now.getFullYear();

  if (periodType === 'year') {
    return {
      periodType: 'year',
      year: safeYear,
      startDate: `${safeYear}-01-01`,
      endDate: `${safeYear}-12-31`,
      periodKey: `Y_${safeYear}`,
      label: `Năm ${safeYear}`,
      shortLabel: `${safeYear}`,
    };
  }

  if (periodType === 'quarter') {
    const q = Math.min(4, Math.max(1, Number(quarter) || Math.ceil((now.getMonth() + 1) / 3)));
    const startMonth = (q - 1) * 3 + 1;
    const endMonth = q * 3;
    const lastDay = new Date(safeYear, endMonth, 0).getDate();
    return {
      periodType: 'quarter',
      year: safeYear,
      quarter: q,
      startDate: `${safeYear}-${String(startMonth).padStart(2, '0')}-01`,
      endDate: `${safeYear}-${String(endMonth).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`,
      periodKey: `Q_${safeYear}_Q${q}`,
      label: `Quý ${q}/${safeYear}`,
      shortLabel: `Q${q}/${safeYear}`,
    };
  }

  // Mặc định: 'month'
  const m = Math.min(12, Math.max(1, Number(month) || now.getMonth() + 1));
  const lastDay = new Date(safeYear, m, 0).getDate();
  return {
    periodType: 'month',
    year: safeYear,
    month: m,
    startDate: `${safeYear}-${String(m).padStart(2, '0')}-01`,
    endDate: `${safeYear}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`,
    periodKey: `M_${safeYear}_${String(m).padStart(2, '0')}`,
    label: `Tháng ${m}/${safeYear}`,
    shortLabel: `T${m}/${safeYear}`,
  };
}

/**
 * Chuẩn hóa chuỗi ngày về YYYY-MM-DD để so sánh chuỗi an toàn.
 */
function normalizeDateStr(raw) {
  if (!raw) return '';
  const s = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

/**
 * Lấy danh sách các năm có dữ liệu giao dịch/cổ tức (+ năm hiện tại).
 */
export function getAvailableReportYears({
  buyOrders = [],
  sellOrders = [],
  dividends = [],
  corporateActions = [],
} = {}) {
  const currentYear = new Date().getFullYear();
  const years = new Set([currentYear]);

  const addYear = (dateVal) => {
    const ds = normalizeDateStr(dateVal);
    if (ds.length >= 4) {
      const y = Number(ds.slice(0, 4));
      if (y >= 2000 && y <= currentYear + 1) years.add(y);
    }
  };

  buyOrders.forEach(o => addYear(o.date || o.createdAt));
  sellOrders.forEach(o => addYear(o.date || o.createdAt));
  dividends.forEach(d => addYear(d.date || d.createdAt));
  corporateActions.forEach(c => addYear(c.exDate || c.createdAt));

  return Array.from(years).sort((a, b) => b - a);
}

/**
 * Xây dựng dữ liệu báo cáo tổng kết Tháng / Quý / Năm.
 */
export function buildPeriodicReport({
  buyOrders = [],
  sellOrders = [],
  dividends = [],
  corporateActions = [],
  portfolio = [],
  marketPrices = {},
  fundamentalsMap = {},
  cashBalance = 0,
  periodType = 'month',
  year,
  month,
  quarter,
} = {}) {
  const period = resolveReportPeriod({ periodType, year, month, quarter });
  const inRange = (dateVal) => {
    const ds = normalizeDateStr(dateVal);
    return ds >= period.startDate && ds <= period.endDate;
  };

  const periodBuys = buyOrders.filter(o => inRange(o.date || o.createdAt));
  const periodSells = sellOrders.filter(o => inRange(o.date || o.createdAt));
  const periodCashDividends = dividends.filter(
    d => d.type === 'CASH' && inRange(d.date || d.createdAt)
  );
  const periodActions = corporateActions.filter(c => inRange(c.exDate || c.createdAt));

  // 1. Hoạt động giao dịch trong kỳ
  let buyTotal = 0;
  let buyFees = 0;
  for (const b of periodBuys) {
    const qty = Number(b.quantity || 0);
    const price = Number(b.price || 0);
    const gross = qty * price;
    const fee = b.fee != null ? Number(b.fee) : gross * (Number(b.feePct || 0) / 100);
    buyTotal += Number(b.totalCost || gross + fee);
    buyFees += fee;
  }

  let sellTotal = 0;
  let sellFeesAndTax = 0;
  let realizedPL = 0;
  let realizedCostBasis = 0;
  let winCount = 0;
  let lossCount = 0;
  let totalWinPL = 0;
  let totalLossPL = 0;

  for (const s of periodSells) {
    const qty = Number(s.quantity || 0);
    const price = Number(s.price || 0);
    const gross = qty * price;
    const fee = s.fee != null ? Number(s.fee) : gross * (Number(s.feePct || 0) / 100);
    const tax = s.tax != null ? Number(s.tax) : gross * (Number(s.taxPct || 0) / 100);
    const netRev = Number(s.netRevenue ?? s.totalRevenue ?? (gross - fee - tax));
    const pl = Number(s.profitLoss || 0);
    const cost = Number(s.costBasis ?? (netRev - pl));

    sellTotal += netRev;
    sellFeesAndTax += fee + tax;
    realizedPL += pl;
    realizedCostBasis += Math.max(0, cost);

    if (pl >= 0) {
      winCount += 1;
      totalWinPL += pl;
    } else {
      lossCount += 1;
      totalLossPL += Math.abs(pl);
    }
  }

  const cashDividends = periodCashDividends.reduce(
    (sum, d) => sum + Number(d.netAmount ?? d.amount ?? 0),
    0
  );
  const totalFeesAndTaxes = buyFees + sellFeesAndTax;
  const totalRealizedIncome = realizedPL + cashDividends;
  const realizedRoiPct = realizedCostBasis > 0 ? (realizedPL / realizedCostBasis) * 100 : 0;

  const sellCount = periodSells.length;
  const winRatePct = sellCount > 0 ? (winCount / sellCount) * 100 : null;
  const avgWin = winCount > 0 ? totalWinPL / winCount : 0;
  const avgLoss = lossCount > 0 ? totalLossPL / lossCount : 0;
  const payoffRatio = avgLoss > 0 ? avgWin / avgLoss : null;

  // 2. Tổng hợp đóng góp theo từng mã trong kỳ
  const bySymbolMap = new Map();
  const ensureSym = (sym) => {
    const key = String(sym || '').toUpperCase();
    if (!key) return null;
    if (!bySymbolMap.has(key)) {
      bySymbolMap.set(key, {
        symbol: key,
        buyCount: 0,
        buyAmount: 0,
        sellCount: 0,
        sellAmount: 0,
        realizedPL: 0,
        dividends: 0,
        totalContribution: 0,
      });
    }
    return bySymbolMap.get(key);
  };

  for (const b of periodBuys) {
    const row = ensureSym(b.symbol);
    if (!row) continue;
    row.buyCount += 1;
    row.buyAmount += Number(b.totalCost || Number(b.quantity || 0) * Number(b.price || 0));
  }
  for (const s of periodSells) {
    const row = ensureSym(s.symbol);
    if (!row) continue;
    row.sellCount += 1;
    row.sellAmount += Number(s.netRevenue ?? s.totalRevenue ?? Number(s.quantity || 0) * Number(s.price || 0));
    row.realizedPL += Number(s.profitLoss || 0);
  }
  for (const d of periodCashDividends) {
    const row = ensureSym(d.symbol);
    if (!row) continue;
    row.dividends += Number(d.netAmount ?? d.amount ?? 0);
  }

  const symbolBreakdown = Array.from(bySymbolMap.values())
    .map(r => ({
      ...r,
      totalContribution: r.realizedPL + r.dividends,
    }))
    .sort((a, b) => Math.abs(b.totalContribution) - Math.abs(a.totalContribution));

  const topContributors = [...symbolBreakdown]
    .filter(r => r.totalContribution > 0)
    .sort((a, b) => b.totalContribution - a.totalContribution)
    .slice(0, 5);

  const topDetractors = [...symbolBreakdown]
    .filter(r => r.totalContribution < 0)
    .sort((a, b) => a.totalContribution - b.totalContribution)
    .slice(0, 5);

  // 3. Ảnh chụp danh mục hiện tại (Tỷ trọng tính theo TỔNG VỐN GỐC cổ phiếu)
  const totalStockCost = portfolio.reduce(
    (sum, p) => sum + Number(p.totalCost || Number(p.totalQty || 0) * Number(p.avgCost || 0)),
    0
  );
  let totalStockMarket = 0;

  const holdingsSnapshot = portfolio
    .map(p => {
      const curPrice = Number(marketPrices[p.symbol]?.price || p.avgCost || 0);
      const qty = Number(p.totalQty || 0);
      const cost = Number(p.totalCost || qty * Number(p.avgCost || 0));
      const marketValue = qty * curPrice;
      const unrealizedPL = marketValue - cost;
      const unrealizedPct = cost > 0 ? (unrealizedPL / cost) * 100 : 0;
      const weightPct = totalStockCost > 0 ? (cost / totalStockCost) * 100 : 0;
      const sector = getStockSector(p.symbol, fundamentalsMap);
      totalStockMarket += marketValue;

      return {
        symbol: p.symbol,
        totalQty: qty,
        avgCost: Number(p.avgCost || 0),
        curPrice,
        cost,
        marketValue,
        unrealizedPL,
        unrealizedPct,
        weightPct,
        sectorName: sector?.name || 'Khác',
        sectorColor: sector?.color || '#64748b',
      };
    })
    .sort((a, b) => b.cost - a.cost);

  const sectorMap = new Map();
  for (const h of holdingsSnapshot) {
    if (!sectorMap.has(h.sectorName)) {
      sectorMap.set(h.sectorName, {
        name: h.sectorName,
        color: h.sectorColor,
        cost: 0,
        weightPct: 0,
        symbols: [],
      });
    }
    const sec = sectorMap.get(h.sectorName);
    sec.cost += h.cost;
    sec.symbols.push(h.symbol);
  }
  const sectorAllocation = Array.from(sectorMap.values())
    .map(s => ({
      ...s,
      weightPct: totalStockCost > 0 ? (s.cost / totalStockCost) * 100 : 0,
    }))
    .sort((a, b) => b.cost - a.cost);

  const cash = Number(cashBalance || 0);
  const currentNav = totalStockMarket + cash;
  const totalUnrealizedPL = totalStockMarket - totalStockCost;
  const totalUnrealizedPct = totalStockCost > 0 ? (totalUnrealizedPL / totalStockCost) * 100 : 0;
  const cashPctOfNav = currentNav > 0 ? (cash / currentNav) * 100 : 0;

  // 4. Nhật ký hợp nhất trong kỳ (sắp xếp mới nhất trước)
  const timeline = [
    ...periodBuys.map(b => ({
      id: `buy_${b.id || b.date}_${b.symbol}`,
      date: normalizeDateStr(b.date || b.createdAt),
      type: 'BUY',
      symbol: b.symbol,
      qty: Number(b.quantity || 0),
      price: Number(b.price || 0),
      amount: -Number(b.totalCost || Number(b.quantity || 0) * Number(b.price || 0)),
      pl: null,
      note: b.note || '',
    })),
    ...periodSells.map(s => ({
      id: `sell_${s.id || s.date}_${s.symbol}`,
      date: normalizeDateStr(s.date || s.createdAt),
      type: 'SELL',
      symbol: s.symbol,
      qty: Number(s.quantity || 0),
      price: Number(s.price || 0),
      amount: Number(s.netRevenue ?? s.totalRevenue ?? Number(s.quantity || 0) * Number(s.price || 0)),
      pl: Number(s.profitLoss || 0),
      note: s.note || '',
    })),
    ...periodCashDividends.map(d => ({
      id: `div_${d.id || d.date}_${d.symbol}`,
      date: normalizeDateStr(d.date || d.createdAt),
      type: 'DIVIDEND',
      symbol: d.symbol,
      qty: 0,
      price: 0,
      amount: Number(d.netAmount ?? d.amount ?? 0),
      pl: Number(d.netAmount ?? d.amount ?? 0),
      note: d.note || 'Cổ tức tiền mặt',
    })),
  ].sort((a, b) => b.date.localeCompare(a.date));

  // 5. Nhận xét tự động (Executive Highlights)
  const highlights = [];
  if (periodBuys.length === 0 && periodSells.length === 0 && periodCashDividends.length === 0) {
    highlights.push(`Trong ${period.label} không phát sinh lệnh mua/bán hay cổ tức tiền mặt nào — kỷ luật nắm giữ thụ động.`);
  } else {
    highlights.push(
      `Trong ${period.label}, phát sinh ${periodBuys.length} lệnh mua và ${periodSells.length} lệnh bán${
        periodCashDividends.length > 0 ? ` cùng ${periodCashDividends.length} đợt cổ tức tiền mặt` : ''
      }.`
    );
  }
  if (sellCount > 0) {
    highlights.push(
      `Tỷ lệ chốt lệnh có lãi đạt ${winRatePct.toFixed(0)}% (${winCount}/${sellCount} lệnh)${
        realizedCostBasis > 0 ? `, ROI đã chốt ${realizedRoiPct >= 0 ? '+' : ''}${realizedRoiPct.toFixed(1)}%` : ''
      }.`
    );
  }
  if (topContributors[0]) {
    highlights.push(
      `Đóng góp tích cực nhất kỳ: ${topContributors[0].symbol}.`
    );
  }
  if (holdingsSnapshot[0]) {
    highlights.push(
      `Vị thế chiếm tỷ trọng vốn lớn nhất hiện tại: ${holdingsSnapshot[0].symbol} (${holdingsSnapshot[0].weightPct.toFixed(1)}% vốn cổ phiếu).`
    );
  }

  return {
    period,
    generatedAt: new Date().toISOString(),
    activity: {
      buyCount: periodBuys.length,
      buyTotal,
      sellCount,
      sellTotal,
      netInvested: buyTotal - sellTotal,
      totalFeesAndTaxes,
      dividendCount: periodCashDividends.length,
      cashDividends,
      corporateActionsCount: periodActions.length,
    },
    performance: {
      realizedPL,
      realizedCostBasis,
      realizedRoiPct,
      totalRealizedIncome,
      winCount,
      lossCount,
      winRatePct,
      avgWin,
      avgLoss,
      payoffRatio,
    },
    snapshot: {
      currentNav,
      totalStockCost,
      totalStockMarket,
      cashBalance: cash,
      cashPctOfNav,
      totalUnrealizedPL,
      totalUnrealizedPct,
      holdingsCount: holdingsSnapshot.length,
      holdings: holdingsSnapshot,
      sectorAllocation,
    },
    symbolBreakdown,
    topContributors,
    topDetractors,
    timeline,
    highlights,
  };
}

/**
 * Xuất báo cáo sang định dạng Markdown (hỗ trợ ẩn số tiền khi share).
 */
export function exportReportToMarkdown(report, { hideAmounts = false, userNote = '' } = {}) {
  const money = (v, prefix = '') => {
    if (hideAmounts) return '••••••đ';
    return `${prefix}${fmtMoney(Math.round(v || 0))}đ`;
  };

  const { period, activity, performance, snapshot, timeline, highlights } = report;
  const lines = [
    `# Báo Cáo Tổng Kết Đầu Tư — ${period.label}`,
    `> Kỳ báo cáo: **${period.startDate}** → **${period.endDate}** · Xuất ngày: ${new Date().toLocaleDateString('vi-VN')}`,
    '',
    '## 1. Tóm Tắt Kỳ Báo Cáo',
    `- **Tổng thu nhập thực hiện (Chốt lời + Cổ tức):** ${money(performance.totalRealizedIncome, performance.totalRealizedIncome >= 0 ? '+' : '')}`,
    `- **Lãi/Lỗ đã chốt:** ${money(performance.realizedPL, performance.realizedPL >= 0 ? '+' : '')} (${performance.realizedRoiPct >= 0 ? '+' : ''}${performance.realizedRoiPct.toFixed(1)}%)`,
    `- **Cổ tức tiền mặt nhận trong kỳ:** ${money(activity.cashDividends, '+')} (${activity.dividendCount} đợt)`,
    `- **Hoạt động lệnh:** ${activity.buyCount} lệnh mua (${money(activity.buyTotal)}) · ${activity.sellCount} lệnh bán (${money(activity.sellTotal)})`,
    `- **Tỷ lệ thắng:** ${performance.winRatePct != null ? `${performance.winRatePct.toFixed(1)}% (${performance.winCount}/${activity.sellCount})` : 'Chưa có lệnh bán'}`,
    `- **Tổng phí & thuế trong kỳ:** ${money(activity.totalFeesAndTaxes)}`,
    '',
    '## 2. Ảnh Chụp Danh Mục Hiện Tại',
    `- **Tổng tài sản ròng (NAV):** ${money(snapshot.currentNav)}`,
    `- **Tổng vốn gốc cổ phiếu:** ${money(snapshot.totalStockCost)} · **Thị giá:** ${money(snapshot.totalStockMarket)}`,
    `- **Lãi/Lỗ tạm tính:** ${money(snapshot.totalUnrealizedPL, snapshot.totalUnrealizedPL >= 0 ? '+' : '')} (${snapshot.totalUnrealizedPct >= 0 ? '+' : ''}${snapshot.totalUnrealizedPct.toFixed(1)}%)`,
    `- **Tiền mặt khả dụng:** ${money(snapshot.cashBalance)} (${snapshot.cashPctOfNav.toFixed(1)}% NAV)`,
    '',
    '### Cơ Cấu Tỷ Trọng Vốn Cổ Phiếu',
    '| Mã CP | Ngành | Tỷ trọng vốn | Lãi/Lỗ tạm tính (%) |',
    '| :--- | :--- | ---: | ---: |',
    ...snapshot.holdings.map(
      h => `| **${h.symbol}** | ${h.sectorName} | ${h.weightPct.toFixed(1)}% | ${h.unrealizedPct >= 0 ? '+' : ''}${h.unrealizedPct.toFixed(1)}% |`
    ),
    '',
    '## 3. Điểm Nhấn & Nhận Xét',
    ...highlights.map(h => `- ${h}`),
  ];

  if (userNote && userNote.trim()) {
    lines.push('', '## 4. Ghi Chú & Bài Học Cá Nhân', userNote.trim());
  }

  if (timeline.length > 0) {
    lines.push(
      '',
      `## ${userNote && userNote.trim() ? '5' : '4'}. Nhật Ký Giao Dịch Trong Kỳ (${timeline.length} phát sinh)`,
      '| Ngày | Loại | Mã CP | SL | Giá trị | Lãi/Lỗ |',
      '| :--- | :--- | :--- | ---: | ---: | ---: |',
      ...timeline.map(t => {
        const typeLabel = t.type === 'BUY' ? 'Mua' : t.type === 'SELL' ? 'Bán' : 'Cổ tức';
        const plStr = t.pl != null ? money(t.pl, t.pl >= 0 ? '+' : '') : '—';
        return `| ${t.date} | ${typeLabel} | **${t.symbol}** | ${t.qty > 0 ? t.qty.toLocaleString() : '—'} | ${money(Math.abs(t.amount))} | ${plStr} |`;
      })
    );
  }

  return lines.join('\n');
}
