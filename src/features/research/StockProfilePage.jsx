import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  BarChart3,
  ChevronDown,
  ChevronUp,
  Newspaper,
  Plus,
  Search,
  ShieldCheck,
  Target,
} from 'lucide-react';
import { Badge, Card, EmptyState, Metric, Tabs } from '../../shared/ui/index.js';
import { TabSkeleton } from '../../components/common/SkeletonLoader.jsx';
import { fetchStockFinancials, fetchValuationStocks } from '../../utils/api.js';
import { formatVND } from '../../utils/format.js';

// Core high-signal cards
const ValuationSevenZonesCard = lazy(() => import('../../components/valuation/ValuationSevenZonesCard.jsx'));
const ValuationModelsAndTrapsCard = lazy(() => import('../../components/valuation/ValuationModelsAndTrapsCard.jsx'));
const SelfValuationPercentileGauge = lazy(() => import('../../components/valuation/SelfValuationPercentileGauge.jsx'));
const HistoricalValuationBandV2Card = lazy(() => import('../../components/valuation/HistoricalValuationBandV2Card.jsx'));
const StockRiskMetricsV2Card = lazy(() => import('../../components/valuation/StockRiskMetricsV2Card.jsx'));
const PriceVsFairValueDriftCard = lazy(() => import('../../components/valuation/PriceVsFairValueDriftCard.jsx'));
const QuarterlyEarningsDeltaCard = lazy(() => import('../../components/valuation/QuarterlyEarningsDeltaCard.jsx'));
const BusinessInflectionCard = lazy(() => import('../../components/valuation/BusinessInflectionCard.jsx'));
const FinancialStatementsView = lazy(() => import('../../components/valuation/FinancialStatementsView.jsx'));
const CoreEarningsAndOwnerEarningsCard = lazy(() => import('../../components/valuation/CoreEarningsAndOwnerEarningsCard.jsx'));
const FinancialHealthCard = lazy(() => import('../../components/valuation/FinancialHealthCard.jsx'));
const DividendSustainabilityCard = lazy(() => import('../../components/valuation/DividendSustainabilityCard.jsx'));
const IndustrySpecificV2Card = lazy(() => import('../../components/valuation/IndustrySpecificV2Card.jsx'));
const ClassicPhilosophiesV2Card = lazy(() => import('../../components/valuation/ClassicPhilosophiesV2Card.jsx'));
const AiExecutiveSummaryCard = lazy(() => import('../../components/valuation/AiExecutiveSummaryCard.jsx'));
const NewsSentimentCard = lazy(() => import('../../components/valuation/NewsSentimentCard.jsx'));
const ShareholdersAndEventsView = lazy(() => import('../../components/valuation/ShareholdersAndEventsView.jsx'));

// Advanced progressive-disclosure cards
const DcfValuationCard = lazy(() => import('../../components/valuation/DcfValuationCard.jsx'));
const InteractiveValuationSandboxCard = lazy(() => import('../../components/valuation/InteractiveValuationSandboxCard.jsx'));
const FinancialRatiosView = lazy(() => import('../../components/valuation/FinancialRatiosView.jsx'));
const ExtendedDupontCard = lazy(() => import('../../components/valuation/ExtendedDupontCard.jsx'));
const ForensicAccountingCard = lazy(() => import('../../components/valuation/ForensicAccountingCard.jsx'));
const OrderFlowDynamicsCard = lazy(() => import('../../components/valuation/OrderFlowDynamicsCard.jsx'));

function AdvancedDrawer({ label, isOpen, onToggle, children }) {
  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 overflow-hidden">
      <button
        type="button"
        onClick={onToggle}
        className="w-full px-5 py-3.5 flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
      >
        <span>{label}</span>
        {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
      </button>
      {isOpen && (
        <div className="p-4 sm:p-5 border-t border-slate-100 dark:border-slate-800 space-y-5">
          {children}
        </div>
      )}
    </div>
  );
}

export default function StockProfilePage({
  initialSymbol = '',
  portfolio = [],
  watchlist = [],
  onOpenBuy,
}) {
  const defaultSym = initialSymbol || portfolio[0]?.symbol || 'HPG';
  const [symbol, setSymbol] = useState(defaultSym.toUpperCase());
  const [searchInput, setSearchInput] = useState(defaultSym.toUpperCase());
  const [section, setSection] = useState('valuation'); // 'valuation' | 'financials' | 'quality' | 'insights'
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [finPeriod, setFinPeriod] = useState('quarterly');
  const [finTab, setFinTab] = useState('income');

  useEffect(() => {
    if (initialSymbol) {
      const sym = initialSymbol.toUpperCase();
      setSymbol(sym);
      setSearchInput(sym);
    }
  }, [initialSymbol]);

  const { data: stocksRes } = useQuery({
    queryKey: ['app', 'valuationStocks'],
    queryFn: () => fetchValuationStocks(),
    staleTime: 60 * 1000,
  });

  const { data: financials, isLoading: loadingFin } = useQuery({
    queryKey: ['app', 'financials', symbol],
    queryFn: () => fetchStockFinancials(symbol),
    enabled: Boolean(symbol),
    staleTime: 2 * 60 * 1000,
    retry: false,
  });

  const stocksMap = useMemo(() => {
    const raw = stocksRes?.data && typeof stocksRes.data === 'object' ? stocksRes.data : stocksRes;
    return raw || {};
  }, [stocksRes]);

  const currentStock = stocksMap[symbol] || {};
  const val = currentStock.valuation || financials?.valuationMultiples || {};
  const closePrice = Number(currentStock.close || val.close || val.currentPrice || 0);
  const fairValue = Number(val.consensusFairValue || 0);
  const mos = val.marginOfSafety !== undefined && val.marginOfSafety !== null ? Number(val.marginOfSafety) : null;
  const pe = val.pe ?? financials?.financialRatios?.valuation?.pe ?? null;
  const pb = val.pb ?? financials?.financialRatios?.valuation?.pb ?? null;
  const roe = currentStock.profitability?.roe ?? financials?.financialRatios?.profitability?.roe ?? null;

  const quickSymbols = useMemo(() => {
    return Array.from(
      new Set([
        ...portfolio.map(p => p.symbol),
        ...watchlist.map(w => w.symbol),
        'FPT',
        'HPG',
        'ACB',
      ].filter(Boolean))
    ).slice(0, 8);
  }, [portfolio, watchlist]);

  const handleSearch = (e) => {
    e.preventDefault();
    const cleaned = searchInput.trim().toUpperCase();
    if (cleaned) {
      setSymbol(cleaned);
      setShowAdvanced(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* 1. THANH TRA CỨU & CHIPS NHANH */}
      <div className="bg-[#FFFEFB] dark:bg-[#141E1A] rounded-xl border border-[#E4DDD0] dark:border-[#23332C] p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <form onSubmit={handleSearch} className="flex items-center gap-2 w-full sm:flex-1 sm:max-w-md">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-[#5C6860] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={searchInput}
                onChange={e => setSearchInput(e.target.value.toUpperCase())}
                placeholder="Nhập mã CP (VD: FPT, HPG, ACB...)"
                className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#F8F6F1] dark:bg-[#18241F] border border-[#E4DDD0] dark:border-[#23332C] text-xs sm:text-sm font-bold uppercase focus:outline-none focus:ring-2 focus:ring-emerald-700/40"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#0F3D2E] hover:bg-[#195944] text-[#F8F6F1] text-xs font-bold cursor-pointer shrink-0"
            >
              Tra cứu
            </button>
          </form>

          {onOpenBuy && (
            <button
              type="button"
              onClick={() => onOpenBuy(symbol)}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#B45309] hover:bg-[#92400E] text-[#FFFDF7] text-xs font-bold cursor-pointer w-full sm:w-auto"
            >
              <Plus className="w-4 h-4" />
              <span>Mua {symbol}</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-[11px] font-semibold text-slate-400 mr-1">Nhanh:</span>
          {quickSymbols.map(s => (
            <button
              key={s}
              type="button"
              onClick={() => {
                setSymbol(s);
                setSearchInput(s);
                setShowAdvanced(false);
              }}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                s === symbol
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {/* 2. THANH TÓM TẮT HỒ SƠ MÃ (4 METRICS CỐT LÕI) */}
      <div className="space-y-3">
        <div className="flex items-center gap-2 flex-wrap">
          <h2 className="text-xl font-black text-slate-900 dark:text-white">{symbol}</h2>
          {currentStock.name && (
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {currentStock.name}
            </span>
          )}
          {currentStock.sector && <Badge tone="neutral">{currentStock.sector}</Badge>}
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Metric
            label="Thị Giá"
            value={closePrice > 0 ? formatVND(closePrice) : '—'}
            delta={currentStock.change !== undefined ? `${currentStock.change >= 0 ? '+' : ''}${currentStock.change}%` : null}
            deltaTone={(currentStock.change || 0) >= 0 ? 'positive' : 'negative'}
            subtext={currentStock.exchange || 'HOSE / HNX'}
          />
          <Metric
            label="Giá Trị Nội Tại (10 Mô Hình)"
            value={fairValue > 0 ? formatVND(fairValue) : '—'}
            delta={mos !== null ? `MoS ${mos >= 0 ? '+' : ''}${mos}%` : null}
            deltaTone={mos !== null ? (mos >= 15 ? 'positive' : mos < 0 ? 'negative' : 'info') : 'neutral'}
            subtext="Hội tụ sau lọc ngoại lai"
          />
          <Metric
            label="Định Giá P/E · P/B"
            value={`${pe ? `${Number(pe).toFixed(1)}x` : '—'} · ${pb ? `${Number(pb).toFixed(2)}x` : '—'}`}
            subtext="Bội số thị trường hiện tại"
          />
          <Metric
            label="Hiệu Quả Sinh Lời (ROE)"
            value={roe ? `${Number(roe).toFixed(1)}%` : '—'}
            deltaTone={Number(roe) >= 15 ? 'positive' : 'neutral'}
            subtext={financials?._meta?.status === 'AUDITED_REAL_DATA' ? 'BCTC kiểm toán thật' : 'Dữ liệu thị trường'}
          />
        </div>
      </div>

      {/* 3. ĐIỀU HƯỚNG 4 PHẦN GỌN SẠCH */}
      <Tabs
        activeId={section}
        onChange={(id) => {
          setSection(id);
          setShowAdvanced(false);
        }}
        items={[
          { id: 'valuation', label: 'Định Giá', icon: Target },
          { id: 'financials', label: 'BCTC & Tăng Trưởng', icon: BarChart3 },
          { id: 'quality', label: 'Chất Lượng & Tiền Thật', icon: ShieldCheck },
          { id: 'insights', label: 'AI & Tin Tức', icon: Newspaper },
        ]}
      />

      {/* 4. NỘI DUNG TỪNG PHẦN (PROGRESSIVE DISCLOSURE) */}
      {loadingFin ? (
        <TabSkeleton />
      ) : (
        <Suspense fallback={<TabSkeleton />}>
          {/* PHẦN 1: ĐỊNH GIÁ */}
          {section === 'valuation' && (
            <div className="space-y-5">
              {(val.sevenPriceZones || val.threeLayerDecision) && (
                <ValuationSevenZonesCard
                  sevenPriceZones={val.sevenPriceZones}
                  threeLayerDecision={val.threeLayerDecision}
                  currentPrice={closePrice}
                  symbol={symbol}
                />
              )}

              <ValuationModelsAndTrapsCard
                valuation={val}
                currentPrice={closePrice}
                symbol={symbol}
              />

              <SelfValuationPercentileGauge
                financials={financials}
                historicalBands={val.historicalBands || financials?.valuationMultiples?.historicalBands}
                currentPrice={closePrice}
                symbol={symbol}
                eps={val.eps || currentStock.eps}
                bvps={val.bvps || currentStock.bvps}
              />

              <HistoricalValuationBandV2Card
                historicalBands={val.historicalBands || financials?.valuationMultiples?.historicalBands}
                currentPrice={closePrice}
                symbol={symbol}
                eps={val.eps || currentStock.eps}
                bvps={val.bvps || currentStock.bvps}
              />

              <Card title="Biểu Đồ Biến Động Giá Trị Nội Tại (Price vs Fair Value Drift)">
                <PriceVsFairValueDriftCard
                  financials={financials}
                  historicalBands={val.historicalBands}
                  currentPrice={closePrice}
                  consensusFairValue={fairValue}
                  symbol={symbol}
                />
              </Card>

              <AdvancedDrawer
                label="Phân tích định giá nâng cao (Mô hình DCF 3 kịch bản & Interactive Sandbox)"
                isOpen={showAdvanced}
                onToggle={() => setShowAdvanced(p => !p)}
              >
                {financials?.dcfAnalysis && (
                  <DcfValuationCard dcfAnalysis={financials.dcfAnalysis} currentPrice={closePrice} symbol={symbol} />
                )}
                <InteractiveValuationSandboxCard
                  currentStock={currentStock}
                  valuation={val}
                  financials={financials}
                  currentPrice={closePrice}
                  symbol={symbol}
                />
              </AdvancedDrawer>
            </div>
          )}

          {/* PHẦN 2: BCTC & TĂNG TRƯỞNG */}
          {section === 'financials' && (
            financials ? (
              <div className="space-y-5">
                <Card title="Soi Biến Động BCTC 30 Giây (YoY / QoQ)">
                  <QuarterlyEarningsDeltaCard financials={financials} symbol={symbol} />
                </Card>

                <Card title='Bộ Quét "Điểm Uốn Kinh Doanh" (4 Tín Hiệu Chu Kỳ)'>
                  <BusinessInflectionCard financials={financials} symbol={symbol} />
                </Card>

                <Card title="3 Báo Cáo Tài Chính Chuẩn VAS TT200">
                  <FinancialStatementsView
                    financials={financials}
                    financialPeriod={finPeriod}
                    setFinancialPeriod={setFinPeriod}
                    financialTab={finTab}
                    setFinancialTab={setFinTab}
                    selectedSymbol={symbol}
                  />
                </Card>

                <AdvancedDrawer
                  label="Phân tích chuyên sâu (54 Tỷ số tài chính & Extended DuPont)"
                  isOpen={showAdvanced}
                  onToggle={() => setShowAdvanced(p => !p)}
                >
                  {financials.financialRatios && <FinancialRatiosView financialRatios={financials.financialRatios} />}
                  {financials.extendedDupont && <ExtendedDupontCard extendedDupont={financials.extendedDupont} />}
                </AdvancedDrawer>
              </div>
            ) : (
              <Card>
                <EmptyState
                  icon={BarChart3}
                  title={`Chưa có BCTC chi tiết cho ${symbol}`}
                  description="Mã này đã được ghi nhận vào hàng đợi đồng bộ dữ liệu EOD."
                />
              </Card>
            )
          )}

          {/* PHẦN 3: CHẤT LƯỢNG & TIỀN THẬT */}
          {section === 'quality' && (
            financials ? (
              <div className="space-y-5">
                <Card title="Phân Rã Lợi Nhuận (Core vs One-Off) & Buffett Owner Earnings">
                  <CoreEarningsAndOwnerEarningsCard
                    financials={financials}
                    stockItem={currentStock}
                    symbol={symbol}
                  />
                </Card>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  {financials.healthScore && (
                    <FinancialHealthCard healthScore={financials.healthScore} earlyWarning={financials.earlyWarning} />
                  )}
                  {(val.dividendSustainability || financials?.dividendSustainability) && (
                    <DividendSustainabilityCard
                      dividendSustainability={val.dividendSustainability || financials?.dividendSustainability}
                      symbol={symbol}
                    />
                  )}
                </div>

                {financials.industrySpecific && (
                  <IndustrySpecificV2Card industrySpecific={financials.industrySpecific} />
                )}

                {(financials.riskMetrics || currentStock.riskMetrics) && (
                  <StockRiskMetricsV2Card
                    riskMetrics={financials.riskMetrics || currentStock.riskMetrics}
                    symbol={symbol}
                  />
                )}

                <ClassicPhilosophiesV2Card
                  currentStock={currentStock}
                  financials={financials}
                  valuation={val}
                  symbol={symbol}
                />

                <AdvancedDrawer
                  label="Pháp y BCTC nâng cao (Beneish M-Score & Magic Formula)"
                  isOpen={showAdvanced}
                  onToggle={() => setShowAdvanced(p => !p)}
                >
                  <ForensicAccountingCard financials={financials} stockItem={currentStock} />
                </AdvancedDrawer>
              </div>
            ) : (
              <Card>
                <EmptyState icon={ShieldCheck} title={`Chưa có dữ liệu chất lượng BCTC cho ${symbol}`} />
              </Card>
            )
          )}

          {/* PHẦN 4: AI & TIN TỨC */}
          {section === 'insights' && (
            <div className="space-y-5">
              {(financials || currentStock.symbol) && (
                <AiExecutiveSummaryCard
                  financials={financials}
                  currentStock={currentStock}
                  symbol={symbol}
                />
              )}

              {financials?.newsDigest && (
                <NewsSentimentCard newsDigest={financials.newsDigest} symbol={symbol} />
              )}

              {financials && (
                <ShareholdersAndEventsView
                  financials={financials}
                  selectedSymbol={symbol}
                />
              )}

              <AdvancedDrawer
                label="Dòng lệnh Cá mập (Order Flow & CVD)"
                isOpen={showAdvanced}
                onToggle={() => setShowAdvanced(p => !p)}
              >
                <OrderFlowDynamicsCard
                  orderFlow={financials?.orderFlow}
                  financials={financials}
                  symbol={symbol}
                  currentPrice={closePrice}
                />
              </AdvancedDrawer>
            </div>
          )}
        </Suspense>
      )}
    </div>
  );
}
