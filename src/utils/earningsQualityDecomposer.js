/**
 * Động Cơ Giải Phẫu Chất Lượng Lợi Nhuận:
 * 1. Phân Rã Nguồn Gốc Tăng Trưởng Lợi Nhuận (Core vs One-Off Decomposer)
 * 2. Lợi Nhuận Chủ Sở Hữu Thực (Warren Buffett Owner Earnings — 1986 Formula)
 *
 * 100% tính toán trực tiếp trên BCTC kiểm toán thật từ data/financials/<MÃ>.json.
 */

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function round1(v) {
  return Math.round((Number(v) || 0) * 10) / 10;
}

function round2(v) {
  return Math.round((Number(v) || 0) * 100) / 100;
}

function getSortedYearly(financials) {
  const yearly = Array.isArray(financials?.yearly) ? financials.yearly : [];
  return [...yearly]
    .filter(y => y && (y.year || y.period))
    .map(y => ({ ...y, year: String(y.year || y.period) }))
    .sort((a, b) => a.year.localeCompare(b.year));
}

function extractCoreOperatingProfit(row) {
  const rev = num(row.revenue);
  const gp = num(row.grossProfit);
  const opRaw = num(row.operatingProfit);
  const pbt = num(row.profitBeforeTax);

  // Phi ngân hàng: ưu tiên operatingProfit nếu có, ngược lại tính chuẩn VAS: GP - |SG&A|
  if (opRaw !== 0) {
    return { coreOp: opRaw, isBankFallback: false };
  }
  if (gp > 0) {
    const selling = Math.abs(num(row.sellingExpense));
    const admin = Math.abs(num(row.adminExpense));
    return { coreOp: round1(gp - selling - admin), isBankFallback: false };
  }
  // Ngân hàng / Định chế tài chính không có giá vốn hàng bán
  if (rev > 0 && pbt !== 0) {
    return { coreOp: pbt, isBankFallback: true };
  }
  return { coreOp: 0, isBankFallback: false };
}

/**
 * 1. PHÂN RÃ NGUỒN GỐC TĂNG TRƯỞNG LỢI NHUẬN (CORE vs ONE-OFF DECOMPOSER)
 * Phân rã chính xác 100% biến động LNTT (ΔPBT) thành 3 cấu phần cộng gộp không sai số:
 *   ΔPBT = [Tác động Quy mô Doanh thu] + [Tác động Biên HĐKD Cốt lõi] + [Tác động Phi cốt lõi / Tài chính & Khác]
 */
export function decomposeEarningsGrowth(financials, { targetYear = '' } = {}) {
  const yearly = getSortedYearly(financials);
  if (yearly.length < 2) {
    return {
      hasData: false,
      reason: 'Cần tối thiểu 2 năm BCTC kiểm toán để phân rã nguồn gốc tăng trưởng lợi nhuận.',
    };
  }

  let currIdx = yearly.length - 1;
  if (targetYear) {
    const found = yearly.findIndex(y => y.year === String(targetYear));
    if (found >= 1) currIdx = found;
  }

  const curr = yearly[currIdx];
  const prev = yearly[currIdx - 1];

  const rev0 = num(prev.revenue);
  const rev1 = num(curr.revenue);
  const pbt0 = num(prev.profitBeforeTax);
  const pbt1 = num(curr.profitBeforeTax);
  const ni0 = num(prev.netIncomeParent) || num(prev.netIncome);
  const ni1 = num(curr.netIncomeParent) || num(curr.netIncome);

  const { coreOp: coreOp0, isBankFallback: bank0 } = extractCoreOperatingProfit(prev);
  const { coreOp: coreOp1, isBankFallback: bank1 } = extractCoreOperatingProfit(curr);
  const isBankMode = bank0 || bank1;

  const nonCore0 = round1(pbt0 - coreOp0);
  const nonCore1 = round1(pbt1 - coreOp1);

  const coreMargin0 = rev0 > 0 ? coreOp0 / rev0 : 0;
  const coreMargin1 = rev1 > 0 ? coreOp1 / rev1 : 0;

  // 3 cấu phần cộng gộp chính xác bằng deltaPBT
  const deltaPBT = round1(pbt1 - pbt0);
  const revenueScaleEffect = rev0 > 0 ? round1((rev1 - rev0) * coreMargin0) : 0;
  const coreMarginEffect = rev0 > 0 ? round1(rev1 * (coreMargin1 - coreMargin0)) : round1(coreOp1 - coreOp0);
  const nonCoreOneOffEffect = round1(nonCore1 - nonCore0);

  const coreTotalDelta = round1(revenueScaleEffect + coreMarginEffect);
  const pbtGrowthPct = Math.abs(pbt0) > 1e-6 ? round1((deltaPBT / Math.abs(pbt0)) * 100) : null;
  const niGrowthPct = Math.abs(ni0) > 1e-6 ? round1(((ni1 - ni0) / Math.abs(ni0)) * 100) : null;
  const revGrowthPct = rev0 > 0 ? round1(((rev1 - rev0) / rev0) * 100) : null;

  const coreShareOfPBT = pbt1 > 0 ? round1((coreOp1 / pbt1) * 100) : 0;
  const nonCoreShareOfPBT = pbt1 > 0 ? round1((nonCore1 / pbt1) * 100) : 0;

  // Tỷ trọng đóng góp của cốt lõi vào mức tăng LNTT
  const coreContributionPct = deltaPBT > 0
    ? round1((coreTotalDelta / deltaPBT) * 100)
    : null;
  const nonCoreContributionPct = deltaPBT > 0
    ? round1((nonCoreOneOffEffect / deltaPBT) * 100)
    : null;

  // Đánh giá chất lượng tăng trưởng
  let verdict = {
    code: 'PURE_CORE',
    label: 'Tăng Trưởng Cốt Lõi Thực Chất',
    color: 'emerald',
    summary: `Hoạt động kinh doanh cốt lõi đóng góp ${coreTotalDelta >= 0 ? '+' : ''}${coreTotalDelta.toLocaleString()} tỷ trong tổng mức thay đổi LNTT (${deltaPBT >= 0 ? '+' : ''}${deltaPBT.toLocaleString()} tỷ).`,
  };

  if (deltaPBT < 0) {
    const mainDrag =
      coreMarginEffect < revenueScaleEffect && coreMarginEffect < nonCoreOneOffEffect
        ? 'co hẹp biên lợi nhuận cốt lõi'
        : revenueScaleEffect < nonCoreOneOffEffect
          ? 'sụt giảm quy mô doanh thu'
          : 'biến động chi phí tài chính / thu nhập khác';
    verdict = {
      code: 'CONTRACTING',
      label: 'Lợi Nhuận Suy Giảm',
      color: 'rose',
      summary: `LNTT giảm ${deltaPBT.toLocaleString()} tỷ (${pbtGrowthPct ?? 0}%), nguyên nhân kéo lùi lớn nhất đến từ ${mainDrag}.`,
    };
  } else if (!isBankMode && deltaPBT > 0 && (coreTotalDelta <= 0 || nonCoreContributionPct > 50)) {
    verdict = {
      code: 'ONE_OFF_DRIVEN',
      label: 'Cảnh Báo: Lãi Nhờ Phi Cốt Lõi / One-Off',
      color: 'rose',
      summary: `Mảng phi cốt lõi (tài chính / thu nhập khác) đóng góp tới ${nonCoreContributionPct}% mức tăng LNTT (+${nonCoreOneOffEffect.toLocaleString()} tỷ). Cần thận trọng độ bền vững.`,
    };
  } else if (!isBankMode && deltaPBT > 0 && nonCoreContributionPct > 30) {
    verdict = {
      code: 'MIXED_CORE_FIN',
      label: 'Hỗn Hợp Cốt Lõi & Tài Chính',
      color: 'amber',
      summary: `Cốt lõi đóng góp ${coreContributionPct}% và thu nhập tài chính / khác đóng góp ${nonCoreContributionPct}% mức tăng LNTT.`,
    };
  }

  return {
    hasData: true,
    isBankMode,
    currentYear: curr.year,
    baselineYear: prev.year,
    availableYears: yearly.slice(1).map(y => y.year).reverse(),
    summary: {
      rev0,
      rev1,
      revGrowthPct,
      pbt0,
      pbt1,
      deltaPBT,
      pbtGrowthPct,
      ni0,
      ni1,
      niGrowthPct,
      coreOp0,
      coreOp1,
      nonCore0,
      nonCore1,
      coreMargin0Pct: round1(coreMargin0 * 100),
      coreMargin1Pct: round1(coreMargin1 * 100),
      coreMarginBps: Math.round((coreMargin1 - coreMargin0) * 10000),
      coreShareOfPBT,
      nonCoreShareOfPBT,
    },
    components: [
      {
        id: 'revenue_scale',
        label: '1. Mở rộng Quy mô Doanh thu',
        desc: 'Tác động thuần từ tăng/giảm doanh số (giữ nguyên biên năm trước)',
        value: revenueScaleEffect,
        sharePct: deltaPBT > 0 ? round1((revenueScaleEffect / deltaPBT) * 100) : null,
        type: 'core',
      },
      {
        id: 'core_margin',
        label: '2. Cải thiện Biên HĐKD Cốt lõi',
        desc: `Biên hoạt động thay đổi ${round1(coreMargin0 * 100)}% → ${round1(coreMargin1 * 100)}%`,
        value: coreMarginEffect,
        sharePct: deltaPBT > 0 ? round1((coreMarginEffect / deltaPBT) * 100) : null,
        type: 'core',
      },
      {
        id: 'non_core',
        label: '3. Tài chính & Thu nhập khác (One-off)',
        desc: 'Lãi tiền gửi, tỷ giá, lãi vay, liên doanh & thu nhập bất thường',
        value: nonCoreOneOffEffect,
        sharePct: deltaPBT > 0 ? round1((nonCoreOneOffEffect / deltaPBT) * 100) : null,
        type: 'non_core',
      },
    ],
    coreTotalDelta,
    coreContributionPct,
    nonCoreContributionPct,
    verdict,
  };
}

/**
 * 2. TÍNH TOÁN LỢI NHUẬN CHỦ SỞ HỮU THỰC (WARREN BUFFETT OWNER EARNINGS)
 * Công thức gốc 1986:
 *   Owner Earnings = LNST CĐ Mẹ + Khấu hao - CapEx - ΔVốn lưu động (Phải thu + Tồn kho)
 * Hỗ trợ 2 góc nhìn:
 *   - Strict Owner Earnings: trừ 100% CapEx (tương đương Free Cash Flow sau vốn lưu động)
 *   - Maintenance-Adjusted Owner Earnings: tách CapEx Duy trì (≈ min(CapEx, Khấu hao)) vs CapEx Mở rộng (Growth CapEx)
 */
export function computeBuffettOwnerEarnings(financials, { marketCapBn = 0 } = {}) {
  const yearly = getSortedYearly(financials);
  if (yearly.length === 0) {
    return {
      hasData: false,
      reason: 'Chưa có dữ liệu BCTC năm để tính Lợi nhuận Chủ sở hữu (Owner Earnings).',
    };
  }

  const series = [];
  for (let i = 0; i < yearly.length; i += 1) {
    const row = yearly[i];
    const prev = i > 0 ? yearly[i - 1] : null;

    const netIncome = num(row.netIncomeParent) || num(row.netIncome);
    const depreciation = Math.abs(num(row.depreciation));
    const capex = Math.abs(num(row.capex));
    const cfo = num(row.cfo);

    const wcCurr = num(row.accountsReceivable) + num(row.inventory);
    const wcPrev = prev ? (num(prev.accountsReceivable) + num(prev.inventory)) : wcCurr;
    const deltaWorkingCapital = prev ? round1(wcCurr - wcPrev) : 0;

    // Tách CapEx Duy trì (Maintenance CapEx ≈ min(CapEx, Khấu hao)) và CapEx Mở rộng (Growth CapEx)
    const maintenanceCapex = capex > 0
      ? (depreciation > 0 ? Math.min(capex, depreciation) : round1(capex * 0.5))
      : 0;
    const growthCapex = round1(Math.max(0, capex - maintenanceCapex));

    // Strict Owner Earnings (trừ 100% CapEx)
    const strictOwnerEarnings = round1(netIncome + depreciation - capex - deltaWorkingCapital);
    // Maintenance-Adjusted Owner Earnings (chỉ trừ CapEx duy trì, không phạt doanh nghiệp đang xây nhà máy mới)
    const maintenanceOwnerEarnings = round1(netIncome + depreciation - maintenanceCapex - deltaWorkingCapital);

    const strictConversionPct = netIncome > 0 ? round1((strictOwnerEarnings / netIncome) * 100) : null;
    const maintConversionPct = netIncome > 0 ? round1((maintenanceOwnerEarnings / netIncome) * 100) : null;

    series.push({
      year: row.year,
      netIncome: round1(netIncome),
      depreciation: round1(depreciation),
      capex: round1(capex),
      maintenanceCapex: round1(maintenanceCapex),
      growthCapex: round1(growthCapex),
      deltaWorkingCapital,
      cfo: round1(cfo),
      strictOwnerEarnings,
      maintenanceOwnerEarnings,
      strictConversionPct,
      maintConversionPct,
    });
  }

  const latest = series[series.length - 1];
  const validCount = series.length;
  const avgNetIncome = round1(series.reduce((s, r) => s + r.netIncome, 0) / validCount);
  const avgStrictOE = round1(series.reduce((s, r) => s + r.strictOwnerEarnings, 0) / validCount);
  const avgMaintOE = round1(series.reduce((s, r) => s + r.maintenanceOwnerEarnings, 0) / validCount);
  const avgStrictConversionPct = avgNetIncome > 0 ? round1((avgStrictOE / avgNetIncome) * 100) : 0;
  const avgMaintConversionPct = avgNetIncome > 0 ? round1((avgMaintOE / avgNetIncome) * 100) : 0;

  // Owner Earnings Yield & Price / Owner Earnings nếu có Vốn hóa (tỷ đồng)
  const mc = num(marketCapBn);
  const strictYieldPct = mc > 0 ? round2((latest.strictOwnerEarnings / mc) * 100) : null;
  const maintYieldPct = mc > 0 ? round2((latest.maintenanceOwnerEarnings / mc) * 100) : null;
  const priceToMaintOE = (mc > 0 && latest.maintenanceOwnerEarnings > 0)
    ? round2(mc / latest.maintenanceOwnerEarnings)
    : null;

  // Phân loại hồ sơ tạo tiền của doanh nghiệp
  let profile = {
    code: 'CASH_COW',
    label: 'Cỗ Máy Tạo Tiền Thực (Cash Machine)',
    color: 'emerald',
    summary: `Bình quân ${validCount} năm, Lợi nhuận Chủ sở hữu đạt ${avgStrictConversionPct}% LNST — doanh nghiệp thu tiền mặt thực chất mà không cần đốt nhiều CapEx.`,
  };

  if (avgStrictConversionPct < 40 && (avgMaintConversionPct >= 50 || (latest.netIncome > 0 && latest.growthCapex > latest.netIncome * 0.5))) {
    profile = {
      code: 'HEAVY_GROWTH_CAPEX',
      label: 'Đang Đẩy Mạnh CapEx Mở Rộng',
      color: 'indigo',
      summary: `Owner Earnings toàn phần bị âm/thấp (${avgStrictConversionPct}% LNST) do đang đổ vốn xây dựng mở rộng (Growth CapEx năm gần nhất: ${latest.growthCapex.toLocaleString()} tỷ), trong khi năng lực sinh tiền duy trì đạt ${avgMaintConversionPct}% LNST.`,
    };
  } else if (avgMaintConversionPct < 50) {
    profile = {
      code: 'CASH_BURNER',
      label: 'Thâm Dụng Vốn Lưu Động / Khó Thu Tiền',
      color: 'amber',
      summary: `Lợi nhuận Chủ sở hữu bình quân chỉ đạt ${avgMaintConversionPct}% LNST (ngay cả khi chỉ trừ CapEx duy trì). Cần kiểm tra kỹ tăng trưởng phải thu & tồn kho.`,
    };
  } else if (avgStrictConversionPct < 75) {
    profile = {
      code: 'BALANCED_REINVEST',
      label: 'Tái Đầu Tư Cân Bằng',
      color: 'blue',
      summary: `Doanh nghiệp duy trì tỷ lệ chuyển đổi tiền mặt chủ sở hữu ở mức lành mạnh (${avgStrictConversionPct}% toàn phần / ${avgMaintConversionPct}% sau CapEx duy trì).`,
    };
  }

  return {
    hasData: true,
    yearsCount: validCount,
    latest,
    averages: {
      netIncome: avgNetIncome,
      strictOwnerEarnings: avgStrictOE,
      maintenanceOwnerEarnings: avgMaintOE,
      strictConversionPct: avgStrictConversionPct,
      maintConversionPct: avgMaintConversionPct,
    },
    valuation: {
      marketCapBn: mc,
      strictYieldPct,
      maintYieldPct,
      priceToMaintOE,
    },
    profile,
    series,
  };
}
