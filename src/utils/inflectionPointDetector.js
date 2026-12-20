/**
 * Bộ Quét "Điểm Uốn Kinh Doanh" (Business Inflection Point Detector)
 * - Tự động quét chuỗi BCTC nhiều quý thật từ data/financials/<MÃ>.json để nhận diện 4 tín hiệu đảo chiều / bứt phá:
 *   1. Đảo chiều tăng trưởng Doanh thu & LNST CĐ Mẹ (Earnings Turnaround / Acceleration)
 *   2. Biên lợi nhuận tạo đáy & mở rộng liên tiếp (Margin Bottom & Expansion)
 *   3. Nghiệm thu dự án XDCB dở dang sang Tài sản cố định (CapEx Commissioning)
 *   4. Xả hàng tồn kho thành công khi Doanh thu tăng (Inventory Clearing) / Mở rộng quy mô (Ngân hàng)
 */

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function round1(v) {
  return Math.round((Number(v) || 0) * 10) / 10;
}

function parsePeriodOrder(periodStr) {
  const s = String(periodStr || '').trim();
  const qMatch = s.match(/^(\d{4})-Q([1-4])$/i);
  if (qMatch) return Number(qMatch[1]) * 10 + Number(qMatch[2]);
  const yMatch = s.match(/^(\d{4})$/);
  if (yMatch) return Number(yMatch[1]) * 10;
  return 0;
}

function pctChange(curr, prev) {
  if (!Number.isFinite(curr) || !Number.isFinite(prev) || Math.abs(prev) < 1e-6) return null;
  return round1(((curr - prev) / Math.abs(prev)) * 100);
}

/**
 * Quét 4 tín hiệu điểm uốn kinh doanh cho 1 mã cổ phiếu.
 */
export function detectBusinessInflection(financials) {
  const rawQ = Array.isArray(financials?.quarterly) ? financials.quarterly : [];
  const sortedQ = [...rawQ]
    .filter(q => q && q.period)
    .sort((a, b) => parsePeriodOrder(a.period) - parsePeriodOrder(b.period));

  const rawY = Array.isArray(financials?.yearly) ? financials.yearly : [];
  const sortedY = [...rawY]
    .filter(y => y && (y.year || y.period))
    .map(y => ({ ...y, period: String(y.year || y.period) }))
    .sort((a, b) => parsePeriodOrder(a.period) - parsePeriodOrder(b.period));

  const useQuarterly = sortedQ.length >= 3;
  const series = useQuarterly ? sortedQ : sortedY;

  if (series.length < 3) {
    return {
      hasData: false,
      reason: 'Cần tối thiểu 3 kỳ BCTC liên tiếp trong kho để nhận diện điểm uốn kinh doanh.',
    };
  }

  const recent = series.slice(-6);
  const n = recent.length;
  const curr = recent[n - 1];
  const prev1 = recent[n - 2];
  const prev2 = recent[n - 3];

  const getNI = (r) => num(r.netIncomeParent) || num(r.netIncome);
  const isBank = num(curr.grossProfit) === 0 && num(prev1.grossProfit) === 0;

  const signals = [];

  // ── 1. TÍN HIỆU 1: ĐẢO CHIỀU / TĂNG TỐC DOANH THU & LNST ──
  const revCurr = num(curr.revenue);
  const revPrev1 = num(prev1.revenue);
  const revPrev2 = num(prev2.revenue);
  const niCurr = getNI(curr);
  const niPrev1 = getNI(prev1);
  const niPrev2 = getNI(prev2);

  const revG1 = pctChange(revCurr, revPrev1);
  const revG0 = pctChange(revPrev1, revPrev2);
  const niG1 = pctChange(niCurr, niPrev1);
  const niG0 = pctChange(niPrev1, niPrev2);

  const niTurnaround = niG0 !== null && niG0 < 0 && niG1 !== null && niG1 >= 5;
  const revTurnaround = revG0 !== null && revG0 < 0 && revG1 !== null && revG1 >= 5;
  const strongAccel = niG1 !== null && niG1 >= 15 && (niG0 === null || niG1 >= niG0 + 15);
  const steadyUp = niG1 !== null && niG1 > 0 && revG1 !== null && revG1 > 0;

  let sig1;
  if ((niTurnaround && revTurnaround) || (niTurnaround && niG1 >= 15) || strongAccel) {
    sig1 = {
      id: 'EARNINGS_TURNAROUND',
      icon: '🚀',
      title: 'Đảo Chiều & Tăng Tốc Lợi Nhuận',
      status: 'STRONG',
      statusLabel: 'Điểm Uốn Rõ Rệt',
      score: 25,
      metricText: `LNST ${niG1 !== null ? `${niG1 >= 0 ? '+' : ''}${niG1}%` : '—'} · DT ${revG1 !== null ? `${revG1 >= 0 ? '+' : ''}${revG1}%` : '—'}`,
      detail: niTurnaround
        ? `LNST quay đầu tăng mạnh +${niG1}% trong kỳ ${curr.period} sau khi giảm ${niG0}% ở kỳ ${prev1.period} — dấu hiệu đảo chiều lợi nhuận.`
        : `LNST tăng tốc +${niG1}% trong kỳ ${curr.period} (vượt trội so với nhịp ${niG0 ?? 0}% kỳ trước).`,
    };
  } else if (niTurnaround || revTurnaround || steadyUp) {
    sig1 = {
      id: 'EARNINGS_TURNAROUND',
      icon: '🌱',
      title: 'Đảo Chiều & Tăng Tốc Lợi Nhuận',
      status: 'WATCH',
      statusLabel: steadyUp ? 'Tăng Trưởng Ổn Định' : 'Tín Hiệu Tạo Đáy',
      score: steadyUp ? 16 : 15,
      metricText: `LNST ${niG1 !== null ? `${niG1 >= 0 ? '+' : ''}${niG1}%` : '—'} · DT ${revG1 !== null ? `${revG1 >= 0 ? '+' : ''}${revG1}%` : '—'}`,
      detail: steadyUp
        ? `Cả Doanh thu (+${revG1}%) và LNST (+${niG1}%) duy trì đà tăng dương trong kỳ ${curr.period}.`
        : `Xuất hiện tín hiệu tạo đáy cục bộ ở ${niTurnaround ? 'Lợi nhuận' : 'Doanh thu'} kỳ ${curr.period}, cần thêm 1 kỳ xác nhận đồng pha.`,
    };
  } else {
    sig1 = {
      id: 'EARNINGS_TURNAROUND',
      icon: '📉',
      title: 'Đảo Chiều & Tăng Tốc Lợi Nhuận',
      status: 'NEGATIVE',
      statusLabel: 'Chưa Tạo Đáy',
      score: 4,
      metricText: `LNST ${niG1 !== null ? `${niG1 >= 0 ? '+' : ''}${niG1}%` : '—'} · DT ${revG1 !== null ? `${revG1 >= 0 ? '+' : ''}${revG1}%` : '—'}`,
      detail: `Kết quả kinh doanh kỳ ${curr.period} vẫn đang điều chỉnh so với kỳ liền trước, chưa xác nhận đảo chiều.`,
    };
  }
  signals.push(sig1);

  // ── 2. TÍN HIỆU 2: BIÊN LỢI NHUẬN TẠO ĐÁY & MỞ RỘNG ──
  const calcMargin = (r) => {
    const rev = num(r.revenue);
    if (rev <= 0) return null;
    if (!isBank && num(r.grossProfit) > 0) {
      return round1((num(r.grossProfit) / rev) * 100);
    }
    return round1((getNI(r) / rev) * 100);
  };

  const marginLabel = isBank ? 'Biên Lãi Ròng' : 'Biên Lãi Gộp';
  const mCurr = calcMargin(curr);
  const mPrev1 = calcMargin(prev1);
  const mPrev2 = calcMargin(prev2);

  const bps1 = (mCurr !== null && mPrev1 !== null) ? Math.round((mCurr - mPrev1) * 100) : null;
  const bps2 = (mCurr !== null && mPrev2 !== null) ? Math.round((mCurr - mPrev2) * 100) : null;

  const twoStepExpansion = mCurr !== null && mPrev1 !== null && mPrev2 !== null && mCurr > mPrev1 && mPrev1 > mPrev2 && bps2 >= 100;
  const vBottomMargin = mCurr !== null && mPrev1 !== null && mPrev2 !== null && mPrev1 <= mPrev2 && bps1 >= 150;

  let sig2;
  if (twoStepExpansion || vBottomMargin) {
    sig2 = {
      id: 'MARGIN_BOTTOM_EXPANSION',
      icon: '📈',
      title: `${marginLabel} Tạo Đáy & Mở Rộng`,
      status: 'STRONG',
      statusLabel: 'Mở Rộng Biên Mạnh',
      score: 25,
      metricText: `${mPrev2}% → ${mPrev1}% → ${mCurr}% (${bps1 >= 0 ? '+' : ''}${bps1} bps)`,
      detail: twoStepExpansion
        ? `${marginLabel} cải thiện 2 kỳ liên tiếp (+${bps2} bps sau 2 kỳ), xác nhận sức mạnh định giá hoặc chi phí đầu vào giảm sâu.`
        : `${marginLabel} bật tăng mạnh +${bps1} bps ngay sau khi tạo đáy ở kỳ ${prev1.period} (mẫu hình chữ V).`,
    };
  } else if (bps1 !== null && bps1 >= 40) {
    sig2 = {
      id: 'MARGIN_BOTTOM_EXPANSION',
      icon: '🌤️',
      title: `${marginLabel} Tạo Đáy & Mở Rộng`,
      status: 'WATCH',
      statusLabel: 'Bắt Đầu Cải Thiện',
      score: 15,
      metricText: `${mPrev1 ?? '—'}% → ${mCurr ?? '—'}% (+${bps1} bps)`,
      detail: `${marginLabel} nhích tăng +${bps1} bps trong kỳ ${curr.period}, theo dõi xem có duy trì được đà mở rộng sang kỳ tới không.`,
    };
  } else if (bps1 !== null && bps1 > -50) {
    sig2 = {
      id: 'MARGIN_BOTTOM_EXPANSION',
      icon: '⚖️',
      title: `${marginLabel} Tạo Đáy & Mở Rộng`,
      status: 'NEUTRAL',
      statusLabel: 'Đi Ngang Ổn Định',
      score: 10,
      metricText: `${mPrev1 ?? '—'}% → ${mCurr ?? '—'}% (${bps1 >= 0 ? '+' : ''}${bps1} bps)`,
      detail: `${marginLabel} dao động ổn định quanh mức ${mCurr}%, chưa tạo đột phá biên lợi nhuận.`,
    };
  } else {
    sig2 = {
      id: 'MARGIN_BOTTOM_EXPANSION',
      icon: '⚠️',
      title: `${marginLabel} Tạo Đáy & Mở Rộng`,
      status: 'NEGATIVE',
      statusLabel: 'Biên Đang Co Hẹp',
      score: 3,
      metricText: `${mPrev1 ?? '—'}% → ${mCurr ?? '—'}% (${bps1 ?? '—'} bps)`,
      detail: `${marginLabel} tiếp tục chịu áp lực thu hẹp trong kỳ ${curr.period}, chưa thấy điểm tạo đáy rõ ràng.`,
    };
  }
  signals.push(sig2);

  // ── 3. TÍN HIỆU 3: NGHIỆM THU DỰ ÁN & ĐIỂM UỐN CÔNG SUẤT (CIP -> FIXED ASSETS) ──
  const cipCurr = num(curr.constructionInProgress);
  const cipPrev1 = num(prev1.constructionInProgress);
  const cipPrev2 = num(prev2.constructionInProgress);
  const faCurr = num(curr.fixedAssets);
  const faPrev1 = num(prev1.fixedAssets);
  const assetsCurr = num(curr.totalAssets);

  const cipDelta1 = pctChange(cipCurr, cipPrev1);
  const faDelta1 = pctChange(faCurr, faPrev1);
  const cipRatioPct = assetsCurr > 0 ? round1((cipCurr / assetsCurr) * 100) : 0;

  const isCommissioning = cipDelta1 !== null && cipDelta1 <= -10 && faDelta1 !== null && faDelta1 >= 8;
  const isHeavyBuildup = cipRatioPct >= 12 && ((cipDelta1 !== null && cipDelta1 >= 10) || cipCurr > cipPrev2);

  let sig3;
  if (isCommissioning) {
    sig3 = {
      id: 'CAPEX_COMMISSIONING',
      icon: '🏭',
      title: 'Nghiệm Thu Dự Án & Điểm Uốn Công Suất',
      status: 'STRONG',
      statusLabel: 'Đưa Vào Vận Hành',
      score: 25,
      metricText: `XDCB ${cipDelta1}% · TSCĐ +${faDelta1}%`,
      detail: `Xây dựng dở dang giảm ${cipDelta1}% trong khi Tài sản cố định bật tăng +${faDelta1}% — dấu hiệu dự án lớn vừa nghiệm thu đi vào chạy thương mại!`,
    };
  } else if (isHeavyBuildup) {
    sig3 = {
      id: 'CAPEX_COMMISSIONING',
      icon: '🏗️',
      title: 'Nghiệm Thu Dự Án & Điểm Uốn Công Suất',
      status: 'WATCH',
      statusLabel: 'Tích Lũy Dự Án Lớn',
      score: 16,
      metricText: `XDCB = ${cipRatioPct}% Tổng TS (${cipCurr.toLocaleString()} tỷ)`,
      detail: `Đang dồn vốn mạnh vào XDCB dở dang (${cipRatioPct}% tổng tài sản). Chờ thời điểm kết chuyển sang TSCĐ để kích hoạt sóng doanh thu mới.`,
    };
  } else {
    sig3 = {
      id: 'CAPEX_COMMISSIONING',
      icon: '🧱',
      title: 'Nghiệm Thu Dự Án & Điểm Uốn Công Suất',
      status: 'NEUTRAL',
      statusLabel: 'Công Suất Ổn Định',
      score: 10,
      metricText: cipCurr > 0 ? `XDCB: ${cipCurr.toLocaleString()} tỷ (${cipRatioPct}% TS)` : 'Không có dự án lớn',
      detail: 'Tài sản cố định và XDCB dở dang vận hành bình thường, không có đột biến mở rộng nhà máy mới.',
    };
  }
  signals.push(sig3);

  // ── 4. TÍN HIỆU 4: XẢ TỒN KHO THÀNH CÔNG (PHI NGÂN HÀNG) / MỞ RỘNG QUY MÔ (NGÂN HÀNG) ──
  const invCurr = num(curr.inventory);
  const invPrev1 = num(prev1.inventory);

  let sig4;
  if (!isBank && invPrev1 > 20) {
    const invDelta = pctChange(invCurr, invPrev1);
    const invToRevCurr = revCurr > 0 ? round1((invCurr / revCurr) * 100) : null;
    const invToRevPrev = revPrev1 > 0 ? round1((invPrev1 / revPrev1) * 100) : null;
    const ratioDrop = (invToRevCurr !== null && invToRevPrev !== null) ? round1(invToRevCurr - invToRevPrev) : null;

    if (invDelta !== null && invDelta <= -5 && revG1 !== null && revG1 >= 5) {
      sig4 = {
        id: 'INVENTORY_CLEARING',
        icon: '📦',
        title: 'Xả Tồn Kho & Hấp Thụ Cầu Thực',
        status: 'STRONG',
        statusLabel: 'Xả Hàng Thành Công',
        score: 25,
        metricText: `Tồn kho ${invDelta}% · Doanh thu +${revG1}%`,
        detail: `Hàng tồn kho giảm ${invDelta}% đồng thời Doanh thu tăng +${revG1}% — cầu thị trường đang hấp thụ mạnh, giải phóng vốn lưu động.`,
      };
    } else if (ratioDrop !== null && ratioDrop <= -5) {
      sig4 = {
        id: 'INVENTORY_CLEARING',
        icon: '🔄',
        title: 'Xả Tồn Kho & Hấp Thụ Cầu Thực',
        status: 'WATCH',
        statusLabel: 'Xoay Vòng Nhanh Hơn',
        score: 15,
        metricText: `Tồn kho/DT: ${invToRevPrev}% → ${invToRevCurr}%`,
        detail: `Tỷ lệ Hàng tồn kho trên Doanh thu giảm ${Math.abs(ratioDrop)} điểm %, cho thấy tốc độ tiêu thụ đang được cải thiện.`,
      };
    } else if (invDelta !== null && invDelta >= 20 && (revG1 === null || revG1 < 5)) {
      sig4 = {
        id: 'INVENTORY_CLEARING',
        icon: '🚨',
        title: 'Xả Tồn Kho & Hấp Thụ Cầu Thực',
        status: 'NEGATIVE',
        statusLabel: 'Tồn Kho Phình To',
        score: 3,
        metricText: `Tồn kho +${invDelta}% · DT ${revG1 ?? '—'}%`,
        detail: `Hàng tồn kho tăng +${invDelta}% trong khi doanh thu chưa tăng tương xứng — cần kiểm tra nguy cơ ứ đọng hàng.`,
      };
    } else {
      sig4 = {
        id: 'INVENTORY_CLEARING',
        icon: '📦',
        title: 'Xả Tồn Kho & Hấp Thụ Cầu Thực',
        status: 'NEUTRAL',
        statusLabel: 'Tồn Kho Cân Bằng',
        score: 11,
        metricText: `Tồn kho: ${invCurr.toLocaleString()} tỷ (${invDelta !== null ? `${invDelta >= 0 ? '+' : ''}${invDelta}%` : '—'})`,
        detail: 'Mức tồn kho biến động đồng pha với doanh số bán hàng.',
      };
    }
  } else {
    // Dành cho Ngân hàng / Dịch vụ không có hàng tồn kho: đo tốc độ mở rộng Tài sản & Vốn chủ
    const assetsPrev1 = num(prev1.totalAssets);
    const assetDelta = pctChange(assetsCurr, assetsPrev1);
    const eqDelta = pctChange(num(curr.equity), num(prev1.equity));

    if (assetDelta !== null && assetDelta >= 5 && niG1 !== null && niG1 >= 5) {
      sig4 = {
        id: 'BALANCE_SHEET_EXPANSION',
        icon: '🏦',
        title: 'Mở Rộng Quy Mô Tài Sản & Tín Dụng',
        status: 'STRONG',
        statusLabel: 'Mở Rộng Chất Lượng',
        score: 22,
        metricText: `Tổng TS +${assetDelta}% · VCSH ${eqDelta !== null ? `+${eqDelta}%` : '—'}`,
        detail: `Quy mô tài sản (+${assetDelta}%) và lợi nhuận (+${niG1}%) cùng tăng tốc trong kỳ ${curr.period}.`,
      };
    } else {
      sig4 = {
        id: 'BALANCE_SHEET_EXPANSION',
        icon: '🏦',
        title: 'Mở Rộng Quy Mô Tài Sản & Tín Dụng',
        status: 'NEUTRAL',
        statusLabel: 'Quy Mô Ổn Định',
        score: 12,
        metricText: `Tổng TS: ${assetsCurr.toLocaleString()} tỷ (${assetDelta !== null ? `${assetDelta >= 0 ? '+' : ''}${assetDelta}%` : '—'})`,
        detail: 'Quy mô bảng cân đối tăng trưởng đều, chưa có bước nhảy tín dụng đột biến.',
      };
    }
  }
  signals.push(sig4);

  // ── 5. TỔNG HỢP ĐIỂM ĐIỂM UỐN (0-100) & GIAI ĐOẠN CHU KỲ ──
  const totalScore = Math.min(100, signals.reduce((s, item) => s + item.score, 0));
  const strongCount = signals.filter(s => s.status === 'STRONG').length;

  let stage;
  if (totalScore >= 70 || strongCount >= 2) {
    stage = {
      code: 'CONFIRMED_INFLECTION',
      label: 'Điểm Uốn Bứt Phá',
      color: 'emerald',
      summary: `Hội tụ ${strongCount} tín hiệu điểm uốn mạnh (${totalScore}/100 điểm) trong kỳ ${curr.period} — doanh nghiệp đang bước vào pha cải thiện chu kỳ rõ rệt.`,
    };
  } else if (totalScore >= 50) {
    stage = {
      code: 'EARLY_INFLECTION',
      label: 'Hình Thành Điểm Uốn Sớm',
      color: 'indigo',
      summary: `Đạt ${totalScore}/100 điểm — đã xuất hiện các tín hiệu tạo đáy và tích lũy động lực mới, nên đưa vào diện theo dõi sát.`,
    };
  } else if (totalScore >= 32) {
    stage = {
      code: 'CONSOLIDATION',
      label: 'Ổn Định / Tích Lũy Đi Ngang',
      color: 'blue',
      summary: `Đạt ${totalScore}/100 điểm — hoạt động kinh doanh vận động đều đặn, chưa xuất hiện đột biến chu kỳ lớn.`,
    };
  } else {
    stage = {
      code: 'NO_BOTTOM_YET',
      label: 'Chưa Tạo Đáy Chu Kỳ',
      color: 'rose',
      summary: `Chỉ đạt ${totalScore}/100 điểm — các chỉ báo tăng trưởng và biên lợi nhuận vẫn đang chịu áp lực.`,
    };
  }

  // Chuỗi 4-6 kỳ gần nhất để vẽ mini trajectory
  const timeline = recent.map(r => ({
    period: r.period,
    revenue: num(r.revenue),
    netIncome: getNI(r),
    marginPct: calcMargin(r),
  }));

  return {
    hasData: true,
    seriesMode: useQuarterly ? 'quarterly' : 'yearly',
    latestPeriod: curr.period,
    isBank,
    totalScore,
    strongCount,
    stage,
    signals,
    timeline,
  };
}
