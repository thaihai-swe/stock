/**
 * Động Cơ Soi Biến Động BCTC 30 Giây (Quarterly Earnings Delta & Anomaly Highlighter)
 * - 100% tính toán trên số liệu kiểm toán thật từ data/financials/<MÃ>.json (không nội suy, không chế số).
 * - Hỗ trợ so sánh YoY (Cùng kỳ năm trước) và QoQ (Quý liền trước), tự động nhận diện phân kỳ bất thường.
 */

const METRIC_CATALOG = [
  { key: 'revenue', label: 'Doanh thu thuần', group: 'KQKD', polarity: 'higher_better', minBase: 20 },
  { key: 'grossProfit', label: 'Lợi nhuận gộp', group: 'KQKD', polarity: 'higher_better', minBase: 10 },
  { key: 'operatingProfit', label: 'Lợi nhuận thuần HĐKD (EBIT)', group: 'KQKD', polarity: 'higher_better', minBase: 10 },
  { key: 'netIncomeParent', fallbackKey: 'netIncome', label: 'LNST Cổ đông Công ty mẹ', group: 'KQKD', polarity: 'higher_better', minBase: 10 },
  { key: 'sellingExpense', label: 'Chi phí bán hàng', group: 'KQKD', polarity: 'lower_better', minBase: 10 },
  { key: 'adminExpense', label: 'Chi phí quản lý DN', group: 'KQKD', polarity: 'lower_better', minBase: 10 },
  { key: 'interestExpense', label: 'Chi phí lãi vay', group: 'KQKD', polarity: 'lower_better', minBase: 10 },
  { key: 'cashTotal', label: 'Tiền & Đầu tư ngắn hạn', group: 'CĐKT', polarity: 'higher_better', minBase: 20, computed: (q) => num(q.cashAndEquivalents) + num(q.shortTermInvestments) },
  { key: 'accountsReceivable', label: 'Khoản phải thu', group: 'CĐKT', polarity: 'lower_better', minBase: 20 },
  { key: 'inventory', label: 'Hàng tồn kho', group: 'CĐKT', polarity: 'neutral', minBase: 20 },
  { key: 'constructionInProgress', label: 'Xây dựng cơ bản dở dang', group: 'CĐKT', polarity: 'neutral', minBase: 20 },
  { key: 'shortTermDebt', label: 'Vay nợ ngắn hạn', group: 'CĐKT', polarity: 'lower_better', minBase: 20 },
  { key: 'longTermDebt', label: 'Vay nợ dài hạn', group: 'CĐKT', polarity: 'lower_better', minBase: 20 },
  { key: 'totalDebt', label: 'Tổng nợ vay tài chính', group: 'CĐKT', polarity: 'lower_better', minBase: 20 },
  { key: 'equity', label: 'Vốn chủ sở hữu', group: 'CĐKT', polarity: 'higher_better', minBase: 50 },
  { key: 'cfo', label: 'Dòng tiền từ HĐKD (CFO)', group: 'LCTT', polarity: 'higher_better', minBase: 15 },
  { key: 'freeCashFlow', label: 'Dòng tiền tự do (FCF)', group: 'LCTT', polarity: 'higher_better', minBase: 15 },
];

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function getVal(row, def) {
  if (!row) return 0;
  if (typeof def.computed === 'function') return def.computed(row);
  const primary = num(row[def.key]);
  if (primary !== 0 || !def.fallbackKey) return primary;
  return num(row[def.fallbackKey]);
}

function round1(v) {
  return Math.round(v * 10) / 10;
}

function parsePeriodOrder(periodStr) {
  const s = String(periodStr || '').trim();
  const qMatch = s.match(/^(\d{4})-Q([1-4])$/i);
  if (qMatch) {
    return Number(qMatch[1]) * 10 + Number(qMatch[2]);
  }
  const yMatch = s.match(/^(\d{4})$/);
  if (yMatch) {
    return Number(yMatch[1]) * 10;
  }
  return 0;
}

function getYoYPeriodLabel(periodStr) {
  const m = String(periodStr || '').trim().match(/^(\d{4})-Q([1-4])$/i);
  if (!m) return null;
  return `${Number(m[1]) - 1}-Q${m[2]}`;
}

function calcDeltaPct(curr, prev) {
  if (!Number.isFinite(curr) || !Number.isFinite(prev) || Math.abs(prev) < 1e-6) {
    return null;
  }
  return round1(((curr - prev) / Math.abs(prev)) * 100);
}

function classifySentiment(deltaPct, polarity) {
  if (deltaPct === null || Math.abs(deltaPct) < 2) return 'NEUTRAL';
  if (polarity === 'higher_better') return deltaPct > 0 ? 'POSITIVE' : 'NEGATIVE';
  if (polarity === 'lower_better') return deltaPct < 0 ? 'POSITIVE' : 'NEGATIVE';
  return 'NEUTRAL';
}

/**
 * Trả về danh sách các kỳ có sẵn để so sánh (ưu tiên quarterly, fallback yearly).
 */
export function getAvailableDeltaPeriods(financials) {
  const quarterly = Array.isArray(financials?.quarterly) ? financials.quarterly : [];
  const sortedQ = [...quarterly]
    .filter(q => q?.period)
    .sort((a, b) => parsePeriodOrder(a.period) - parsePeriodOrder(b.period));

  if (sortedQ.length >= 2) {
    return { mode: 'quarterly', items: sortedQ };
  }

  const yearly = Array.isArray(financials?.yearly) ? financials.yearly : [];
  const sortedY = [...yearly]
    .filter(y => y?.year || y?.period)
    .map(y => ({ ...y, period: String(y.year || y.period) }))
    .sort((a, b) => parsePeriodOrder(a.period) - parsePeriodOrder(b.period));

  return { mode: 'yearly', items: sortedY };
}

/**
 * Phân tích biến động BCTC trong 30 giây cho kỳ được chọn (`targetPeriod` mặc định là kỳ mới nhất)
 * với chế độ so sánh `compareMode`: 'yoy' (Cùng kỳ năm trước) hoặc 'qoq' (Kỳ liền trước).
 */
export function analyzeEarningsDelta(financials, { compareMode = 'yoy', targetPeriod = '' } = {}) {
  const { mode, items } = getAvailableDeltaPeriods(financials);
  if (!items || items.length < 2) {
    return {
      hasData: false,
      reason: 'Cần tối thiểu 2 kỳ BCTC trong kho để phân tích biến động.',
      availablePeriods: items.map(i => i.period),
    };
  }

  let currIdx = items.length - 1;
  if (targetPeriod) {
    const found = items.findIndex(i => i.period === targetPeriod);
    if (found >= 1) currIdx = found;
  }

  const current = items[currIdx];
  let resolvedCompareMode = mode === 'yearly' ? 'yoy' : compareMode;
  let baseline = null;

  if (mode === 'quarterly' && compareMode === 'yoy') {
    const yoyLabel = getYoYPeriodLabel(current.period);
    const yoyFound = items.find(i => i.period === yoyLabel);
    if (yoyFound) {
      baseline = yoyFound;
    } else {
      // Nếu chưa có quý cùng kỳ năm trước -> tự động fallback sang QoQ và báo rõ
      baseline = items[currIdx - 1];
      resolvedCompareMode = 'qoq';
    }
  } else {
    baseline = items[currIdx - 1];
  }

  if (!baseline) {
    return {
      hasData: false,
      reason: 'Không tìm thấy kỳ đối chiếu phù hợp.',
      availablePeriods: items.map(i => i.period),
    };
  }

  // 1. Tính toán delta cho toàn bộ chỉ tiêu trong danh mục
  const metricMap = {};
  const movers = [];

  for (const def of METRIC_CATALOG) {
    const currVal = getVal(current, def);
    const prevVal = getVal(baseline, def);
    const deltaAbs = round1(currVal - prevVal);
    const deltaPct = (Math.abs(prevVal) >= def.minBase) ? calcDeltaPct(currVal, prevVal) : null;
    const sentiment = classifySentiment(deltaPct, def.polarity);

    const entry = {
      key: def.key,
      label: def.label,
      group: def.group,
      polarity: def.polarity,
      currVal,
      prevVal,
      deltaAbs,
      deltaPct,
      sentiment,
    };
    metricMap[def.key] = entry;

    if (deltaPct !== null && (Math.abs(currVal) >= def.minBase || Math.abs(prevVal) >= def.minBase)) {
      movers.push(entry);
    }
  }

  // 2. Tính Biên Lợi Nhuận (bps)
  const currRev = metricMap.revenue.currVal;
  const prevRev = metricMap.revenue.prevVal;
  const currGP = metricMap.grossProfit.currVal;
  const prevGP = metricMap.grossProfit.prevVal;
  const currNI = metricMap.netIncomeParent.currVal;
  const prevNI = metricMap.netIncomeParent.prevVal;

  const hasGrossMargin = currRev > 0 && currGP > 0 && (prevGP > 0 || prevRev === 0);
  const currGrossMargin = (currRev > 0 && currGP > 0) ? round1((currGP / currRev) * 100) : null;
  const prevGrossMargin = (prevRev > 0 && prevGP > 0) ? round1((prevGP / prevRev) * 100) : null;
  const grossMarginBps = (currGrossMargin !== null && prevGrossMargin !== null)
    ? Math.round((currGrossMargin - prevGrossMargin) * 100)
    : null;

  const currNetMargin = currRev > 0 ? round1((currNI / currRev) * 100) : null;
  const prevNetMargin = prevRev > 0 ? round1((prevNI / prevRev) * 100) : null;
  const netMarginBps = (currNetMargin !== null && prevNetMargin !== null)
    ? Math.round((currNetMargin - prevNetMargin) * 100)
    : null;

  // 3. Phát hiện các Phân Kỳ & Bất Thường (Cross-Metric Anomalies)
  const anomalies = [];
  const revPct = metricMap.revenue.deltaPct;
  const niPct = metricMap.netIncomeParent.deltaPct;
  const arPct = metricMap.accountsReceivable.deltaPct;
  const invPct = metricMap.inventory.deltaPct;
  const intPct = metricMap.interestExpense.deltaPct;
  const cipPct = metricMap.constructionInProgress.deltaPct;
  const debtPct = metricMap.totalDebt.deltaPct;

  // 3a. Đòn bẩy hoạt động tích cực (Lợi nhuận tăng nhanh hơn Doanh thu)
  if (revPct !== null && niPct !== null && niPct >= 10 && niPct >= revPct + 10) {
    anomalies.push({
      id: 'OPERATING_LEVERAGE',
      severity: 'POSITIVE',
      badge: 'Tăng Tốc Lợi Nhuận',
      icon: '🚀',
      title: `LNST Công ty mẹ tăng +${niPct}%, vượt tốc độ Doanh thu (${revPct >= 0 ? '+' : ''}${revPct}%)`,
      detail: 'Đòn bẩy hoạt động và kiểm soát chi phí đang phát huy hiệu quả, giúp biên lợi nhuận mở rộng rõ rệt.',
    });
  }

  // 3b. Biên lợi nhuận gộp / ròng cải thiện mạnh (>= +150 bps)
  if (grossMarginBps !== null && grossMarginBps >= 150) {
    anomalies.push({
      id: 'GROSS_MARGIN_EXPANSION',
      severity: 'POSITIVE',
      badge: 'Mở Rộng Biên Gộp',
      icon: '📈',
      title: `Biên lãi gộp mở rộng +${grossMarginBps} bps (${prevGrossMargin}% → ${currGrossMargin}%)`,
      detail: 'Giá bán cải thiện, cơ cấu sản phẩm giá trị cao hơn hoặc chi phí đầu vào giảm mạnh.',
    });
  } else if (grossMarginBps !== null && grossMarginBps <= -150) {
    anomalies.push({
      id: 'GROSS_MARGIN_COMPRESSION',
      severity: 'WARNING',
      badge: 'Co Hẹp Biên Gộp',
      icon: '⚠️',
      title: `Biên lãi gộp thu hẹp ${grossMarginBps} bps (${prevGrossMargin}% → ${currGrossMargin}%)`,
      detail: 'Áp lực chi phí nguyên vật liệu tăng hoặc doanh nghiệp phải giảm giá bán để giữ thị phần.',
    });
  }

  // 3c. Doanh thu tăng nhưng Lợi nhuận giảm (Bào mòn lợi nhuận)
  if (revPct !== null && niPct !== null && revPct >= 5 && niPct <= -5) {
    anomalies.push({
      id: 'PROFITLESS_GROWTH',
      severity: 'CRITICAL',
      badge: 'Lệch Pha DT / LN',
      icon: '🔻',
      title: `Doanh thu tăng +${revPct}% nhưng LNST giảm ${niPct}%`,
      detail: 'Tăng trưởng doanh thu không chuyển hóa thành lợi nhuận ròng — cần kiểm tra biên gộp, chi phí bán hàng và lãi vay.',
    });
  }

  // 3d. Phải thu phình to nhanh hơn Doanh thu (Red Flag chất lượng doanh thu)
  if (arPct !== null && revPct !== null && arPct >= 15 && arPct >= revPct + 15) {
    anomalies.push({
      id: 'AR_DIVERGENCE',
      severity: 'CRITICAL',
      badge: 'Cảnh Báo Phải Thu',
      icon: '🚨',
      title: `Khoản phải thu tăng +${arPct}%, nhanh hơn Doanh thu (${revPct >= 0 ? '+' : ''}${revPct}%)`,
      detail: 'Dấu hiệu nới lỏng chính sách bán chịu để đẩy doanh số hoặc khách hàng chậm thanh toán, tiềm ẩn rủi ro trích lập dự phòng.',
    });
  }

  // 3e. Hàng tồn kho tăng mạnh hơn Doanh thu
  if (invPct !== null && revPct !== null && invPct >= 20 && invPct >= revPct + 20) {
    anomalies.push({
      id: 'INVENTORY_BUILDUP',
      severity: 'WARNING',
      badge: 'Tồn Kho Tăng Mạnh',
      icon: '📦',
      title: `Hàng tồn kho tăng +${invPct}% so với Doanh thu (${revPct >= 0 ? '+' : ''}${revPct}%)`,
      detail: 'Cần phân biệt giữa chủ động tích trữ nguyên liệu giá rẻ đón sóng mới hay dấu hiệu tiêu thụ chậm lại.',
    });
  }

  // 3f. Chi phí lãi vay tăng đột biến
  if (intPct !== null && intPct >= 25 && (revPct === null || intPct >= revPct + 15)) {
    anomalies.push({
      id: 'INTEREST_SPIKE',
      severity: 'WARNING',
      badge: 'Áp Lực Lãi Vay',
      icon: '🏦',
      title: `Chi phí lãi vay tăng +${intPct}% (${metricMap.interestExpense.prevVal.toLocaleString()} → ${metricMap.interestExpense.currVal.toLocaleString()} tỷ)`,
      detail: 'Gánh nặng tài chính tăng nhanh có thể bào mòn lợi nhuận nếu mặt bằng lãi suất neo cao.',
    });
  }

  // 3g. Nợ vay tăng mạnh (>= 25%)
  if (debtPct !== null && debtPct >= 25) {
    anomalies.push({
      id: 'DEBT_SURGE',
      severity: 'WARNING',
      badge: 'Tăng Đòn Bẩy Nợ',
      icon: '⚖️',
      title: `Tổng nợ vay tài chính tăng +${debtPct}% (+${metricMap.totalDebt.deltaAbs.toLocaleString()} tỷ)`,
      detail: 'Kiểm tra mục đích vay (tài trợ dự án CapEx mở rộng hay bù đắp thiếu hụt vốn lưu động).',
    });
  }

  // 3h. Xây dựng cơ bản dở dang tăng mạnh (CapEx Inflection)
  if (cipPct !== null && cipPct >= 25) {
    anomalies.push({
      id: 'CIP_SURGE',
      severity: 'INFO',
      badge: 'Đẩy Mạnh Đầu Tư',
      icon: '🏗️',
      title: `Xây dựng dở dang tăng +${cipPct}% (+${metricMap.constructionInProgress.deltaAbs.toLocaleString()} tỷ)`,
      detail: 'Doanh nghiệp đang đẩy nhanh tiến độ dự án đầu tư mở rộng công suất — hạt nhân tăng trưởng trung dài hạn.',
    });
  }

  // 3i. Dòng tiền kinh doanh âm trong khi Lợi nhuận dương
  const currCFO = metricMap.cfo.currVal;
  if (currNI > 20 && currCFO < -20) {
    anomalies.push({
      id: 'NEGATIVE_CFO_POSITIVE_NI',
      severity: 'CRITICAL',
      badge: 'Dòng Tiền Âm',
      icon: '💸',
      title: `LNST dương ${currNI.toLocaleString()} tỷ nhưng Dòng tiền HĐKD (CFO) âm ${currCFO.toLocaleString()} tỷ`,
      detail: 'Lợi nhuận chưa thu được thành tiền mặt thực — kiểm tra biến động vốn lưu động (phải thu, tồn kho).',
    });
  }

  // 4. Sắp xếp Top 6 Biến Động Mạnh Nhất theo |deltaPct|
  const topMovers = [...movers]
    .sort((a, b) => Math.abs(b.deltaPct) - Math.abs(a.deltaPct))
    .slice(0, 6);

  // 5. Kết luận nhanh 30 giây (Verdict)
  const criticalCount = anomalies.filter(a => a.severity === 'CRITICAL').length;
  const warningCount = anomalies.filter(a => a.severity === 'WARNING').length;
  const positiveCount = anomalies.filter(a => a.severity === 'POSITIVE').length;

  let verdict = {
    code: 'BALANCED',
    label: 'Ổn Định & Cân Bằng',
    color: 'blue',
    summary: `Kỳ ${current.period} vận động ổn định so với ${baseline.period}, chưa xuất hiện dấu hiệu bất thường lớn.`,
  };

  if (niPct !== null && niPct >= 15 && criticalCount === 0) {
    verdict = {
      code: 'ACCELERATING',
      label: 'Tăng Tốc Tích Cực',
      color: 'emerald',
      summary: `Lợi nhuận tăng mạnh +${niPct}% cùng chất lượng tăng trưởng lành mạnh (${positiveCount} điểm sáng, 0 cờ đỏ).`,
    };
  } else if (criticalCount >= 1 || (niPct !== null && niPct <= -15)) {
    verdict = {
      code: 'ALERT',
      label: 'Cảnh Báo Biến Động',
      color: 'rose',
      summary: `Phát hiện ${criticalCount} cờ đỏ và ${warningCount} lưu ý cần kiểm tra kỹ trong kỳ ${current.period}.`,
    };
  } else if (warningCount >= 2 || (niPct !== null && niPct < 0)) {
    verdict = {
      code: 'MIXED',
      label: 'Phân Hóa · Cần Theo Dõi',
      color: 'amber',
      summary: `Kết quả kỳ ${current.period} có sự phân hóa giữa tăng trưởng và áp lực chi phí/bảng cân đối.`,
    };
  }

  return {
    hasData: true,
    seriesMode: mode,
    requestedCompareMode: compareMode,
    compareMode: resolvedCompareMode,
    currentPeriod: current.period,
    baselinePeriod: baseline.period,
    availablePeriods: items.slice(1).map(i => i.period).reverse(),
    hasYoYForCurrent: mode === 'quarterly'
      ? Boolean(items.find(i => i.period === getYoYPeriodLabel(current.period)))
      : true,
    kpis: {
      revenue: metricMap.revenue,
      netIncome: metricMap.netIncomeParent,
      margin: {
        type: hasGrossMargin ? 'gross' : 'net',
        label: hasGrossMargin ? 'Biên Lãi Gộp' : 'Biên Lãi Ròng',
        currVal: hasGrossMargin ? currGrossMargin : currNetMargin,
        prevVal: hasGrossMargin ? prevGrossMargin : prevNetMargin,
        bps: hasGrossMargin ? grossMarginBps : netMarginBps,
      },
      debtOrCash: metricMap.totalDebt.currVal > 0 || metricMap.totalDebt.prevVal > 0
        ? metricMap.totalDebt
        : metricMap.cashTotal,
    },
    anomalies,
    topMovers,
    verdict,
  };
}
