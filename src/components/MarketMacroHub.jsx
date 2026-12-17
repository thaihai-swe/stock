import { Suspense, lazy, useEffect, useState } from 'react';
import { fetchMacroIndicators, fetchValuationMacro, triggerValuationSync } from '../utils/api.js';
import { useToast } from '../context/ToastContext.jsx';
import LoadingState from './common/LoadingState.jsx';

const MarketIndexLiveChart = lazy(() => import('./macro/MarketIndexLiveChart.jsx'));
const MacroValuationWindowCard = lazy(() => import('./macro/MacroValuationWindowCard.jsx'));
const MarketValuationHistoryChart = lazy(() => import('./macro/MarketValuationHistoryChart.jsx'));
const StyleValuationComparison = lazy(() => import('./macro/StyleValuationComparison.jsx'));
const SectorValuationHeatmap = lazy(() => import('./macro/SectorValuationHeatmap.jsx'));
const MacroRegimeRadarSection = lazy(() => import('./macro/MacroRegimeRadarSection.jsx'));
const SbvOmoInterbankRadarCard = lazy(() => import('./macro/SbvOmoInterbankRadarCard.jsx'));
const MacroYieldCurveStressBox = lazy(() => import('./macro/MacroYieldCurveStressBox.jsx'));
const YieldCurveMonitorCard = lazy(() => import('./macro/YieldCurveMonitorCard.jsx'));
const MacroAllocationGoldSection = lazy(() => import('./macro/MacroAllocationGoldSection.jsx'));
const MacroTradingEconomicsTable = lazy(() => import('./macro/MacroTradingEconomicsTable.jsx'));

const SUB_TABS = [
  { id: 'vnindex', label: 'VN-Index & Định Giá', shortLabel: 'VN-Index', icon: '🏛️' },
  { id: 'sectors', label: '10 Nhóm Ngành GICS', shortLabel: 'Ngành GICS', icon: '🧭' },
  { id: 'macro_regime', label: 'Chu Kỳ Vĩ Mô & Thanh Khoản', shortLabel: 'Vĩ Mô & SBV', icon: '🌐' },
  { id: 'assets_te', label: 'Đa Tài Sản & 95 Chỉ Số', shortLabel: 'Đa Tài Sản', icon: '🪙' },
];

export default function MarketMacroHub({ refreshKey, initialSubTab = 'vnindex' }) {
  const { showToast } = useToast();
  const [macroData, setMacroData] = useState(null);
  const [indicatorsData, setIndicatorsData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [activeTab, setActiveTab] = useState(initialSubTab || 'vnindex');
  const [valuationWindow, setValuationWindow] = useState('ten_year');
  const [vnindexView, setVnindexView] = useState('chart_val'); // 'chart_val' | 'styles'

  useEffect(() => {
    if (initialSubTab && SUB_TABS.some(t => t.id === initialSubTab)) {
      setActiveTab(initialSubTab);
    }
  }, [initialSubTab]);

  const loadAllData = async () => {
    setLoading(true);
    try {
      const [m, ind] = await Promise.all([
        fetchValuationMacro().catch(() => null),
        fetchMacroIndicators().catch(() => null),
      ]);
      setMacroData(m);
      const validIndicators = (ind && ind.categories && Object.keys(ind.categories).length > 0)
        ? ind
        : (m?.tradingEconomics || null);
      setIndicatorsData(validIndicators);
    } catch (err) {
      console.error('Lỗi nạp dữ liệu thị trường & vĩ mô:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAllData();
  }, [refreshKey]);

  const handleSync = async () => {
    setSyncing(true);
    try {
      const res = await triggerValuationSync();
      await loadAllData();
      showToast(res?.message || '✅ Đồng bộ dữ liệu Thị Trường & Vĩ Mô thành công!', 'info');
    } catch (e) {
      showToast('❌ ' + e.message, 'error');
    } finally {
      setSyncing(false);
    }
  };

  if (loading && !macroData) {
    return (
      <LoadingState
        message="Đang nạp toàn cảnh Thị Trường & Kinh Tế Vĩ Mô..."
        subMessage="Đồng bộ VN-Index, 10 ngành GICS, chu kỳ 5 pha, lợi suất TPCP và 95 chỉ số vĩ mô"
        minHeight="min-h-[400px]"
      />
    );
  }

  const market = macroData?.marketIndex || {};
  const styleIndices = macroData?.styleIndices || [];
  const macro = macroData?.macro || {};
  const regime = macroData?.regime || {};
  const risk = macroData?.riskAssessment || {};
  const leading = macroData?.leadingSignals || {};
  const assetAlloc = macroData?.assetAllocation || {};
  const goldAdv = macroData?.goldAdvisor || {};
  const macroClock = macroData?.macroClock || {};
  const yieldCurve = macroData?.yieldCurveAnalysis || {};
  const scenarioMatrix = macroData?.scenarioMatrix || {};
  const tailRisks = macroData?.tailRisks || [];
  const hasActiveTailRisk = macroData?.hasActiveTailRisk || false;
  const leadLag = macroData?.leadLagDivergence || {};
  const confidence = macroData?.confidence || {};

  const updatedAtLabel = macroData?._meta?.updatedAt
    ? new Date(macroData._meta.updatedAt).toLocaleDateString('vi-VN')
    : 'Mới nhất';

  return (
    <div className="max-w-7xl mx-auto space-y-5 pb-12">
      {/* 1. HEADER GỌN NHẸ & DẢI TÓM TẮT 4 CHỈ SỐ CHÍNH */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 overflow-hidden shadow-2xs">
        <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-indigo-600 text-white">
                THỊ TRƯỜNG &amp; VĨ MÔ
              </span>
              <span className="text-xs text-slate-400 dark:text-slate-500">
                Cập nhật: {updatedAtLabel}
              </span>
            </div>
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 mt-1">
              Toàn Cảnh VN-Index, 10 Ngành GICS &amp; Chu Kỳ Kinh Tế Vĩ Mô
            </h1>
          </div>

          <button
            type="button"
            onClick={handleSync}
            disabled={syncing}
            className="self-start sm:self-auto flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition shadow-xs cursor-pointer disabled:opacity-50 shrink-0"
          >
            <span className={syncing ? 'animate-spin' : ''}>🔄</span>
            <span>{syncing ? 'Đang đồng bộ (~20s)...' : 'Đồng Bộ Dữ Liệu'}</span>
          </button>
        </div>

        {/* Dải 4 chỉ số tóm tắt thống nhất Thị trường + Vĩ mô */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 sm:divide-x divide-slate-100 dark:divide-slate-800 text-xs">
          <div className="p-3.5 sm:p-4">
            <div className="text-slate-500 dark:text-slate-400">Định giá VN-Index</div>
            <div className="text-base sm:text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
              P/E {market.currentPE ? `${Number(market.currentPE).toFixed(1)}x` : '—'}
              <span className="text-xs font-normal text-slate-400 ml-1.5">
                P/B {market.currentPB ? `${Number(market.currentPB).toFixed(2)}x` : '—'}
              </span>
            </div>
          </div>

          <div className="p-3.5 sm:p-4">
            <div className="text-slate-500 dark:text-slate-400">Pha Chu Kỳ Vĩ Mô</div>
            <div className="text-base sm:text-lg font-bold text-indigo-600 dark:text-indigo-400 mt-0.5 truncate">
              {regime.phase || 'Đang cập nhật'}
            </div>
          </div>

          <div className="p-3.5 sm:p-4">
            <div className="text-slate-500 dark:text-slate-400">Rủi Ro Vĩ Mô (4 Tầng)</div>
            <div className="text-base sm:text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
              {risk.totalScore != null ? `${risk.totalScore}/100` : '—'}
              <span className="text-xs font-semibold text-slate-400 ml-1.5">
                {risk.bucket || regime.bucket || ''}
              </span>
            </div>
          </div>

          <div className="p-3.5 sm:p-4">
            <div className="text-slate-500 dark:text-slate-400">Khuyến Nghị Tỷ Trọng CP</div>
            <div className="text-base sm:text-lg font-bold tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5">
              {assetAlloc.fourAssets?.equity != null ? `${assetAlloc.fourAssets.equity}% Cổ phiếu` : '—'}
              <span className="text-xs font-normal text-slate-400 ml-1.5">
                {assetAlloc.fourAssets?.cash != null ? `· ${assetAlloc.fourAssets.cash}% Tiền` : ''}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 2. THANH ĐIỀU HƯỚNG 4 SUB-TAB SẠCH SẼ */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
        {SUB_TABS.map(tab => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap border ${
                isActive
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200/80 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-700'
              }`}
            >
              <span>{tab.icon}</span>
              <span className="sm:hidden">{tab.shortLabel}</span>
              <span className="hidden sm:inline">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* 3. NỘI DUNG TỪNG SUB-TAB */}
      <Suspense fallback={<LoadingState message="Đang tải mô-đun..." minHeight="min-h-[300px]" />}>
        {activeTab === 'vnindex' && (
          <div className="space-y-5">
            <div className="inline-flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs">
              <button
                type="button"
                onClick={() => setVnindexView('chart_val')}
                className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer transition-all ${
                  vnindexView === 'chart_val'
                    ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Chỉ Số &amp; Nhiệt Kế Định Giá 25 Năm
              </button>
              <button
                type="button"
                onClick={() => setVnindexView('styles')}
                className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer transition-all ${
                  vnindexView === 'styles'
                    ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                So Sánh 4 Phân Khúc Vốn Hóa (Styles)
              </button>
            </div>

            {vnindexView === 'chart_val' ? (
              <div className="space-y-6">
                <MarketIndexLiveChart />
                <MacroValuationWindowCard
                  market={market}
                  valuationWindow={valuationWindow}
                  onValuationWindowChange={setValuationWindow}
                  assetAlloc={assetAlloc}
                />
                <MarketValuationHistoryChart />
              </div>
            ) : (
              <StyleValuationComparison
                styleIndices={styleIndices}
                vnindexPE={market.currentPE || null}
                vnindexPB={market.currentPB || null}
                aiStyleRotation={macroData?.aiStyleRotation}
              />
            )}
          </div>
        )}

        {activeTab === 'sectors' && (
          <SectorValuationHeatmap
            dualMatrix={macroData?.dualMatrix}
            sectorValuations={macroData?.sectorValuations}
            sectorRotation={macroData?.sectorRotation}
            vnindexPE={market.currentPE || null}
            regime={regime}
            sectorTransmission={macroData?.sectorTransmission}
          />
        )}

        {activeTab === 'macro_regime' && (
          <div className="space-y-6">
            <MacroRegimeRadarSection
              macroData={macroData}
              regime={regime}
              macroClock={macroClock}
              risk={risk}
              leading={leading}
              leadLag={leadLag}
              confidence={confidence}
            />
            <SbvOmoInterbankRadarCard macroData={macroData} />
            <MacroYieldCurveStressBox yieldCurve={yieldCurve} macro={macro} />
            <YieldCurveMonitorCard data={macroData} />
          </div>
        )}

        {activeTab === 'assets_te' && (
          <div className="space-y-6">
            <MacroAllocationGoldSection
              macroData={macroData}
              assetAlloc={assetAlloc}
              goldAdv={goldAdv}
              macro={macro}
              risk={risk}
              regime={regime}
              scenarioMatrix={scenarioMatrix}
              tailRisks={tailRisks}
              hasActiveTailRisk={hasActiveTailRisk}
              market={market}
            />
            <MacroTradingEconomicsTable indicatorsData={indicatorsData} />
          </div>
        )}
      </Suspense>
    </div>
  );
}
