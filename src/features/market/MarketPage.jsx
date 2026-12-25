import { Suspense, lazy, useEffect, useState } from 'react';
import { Activity, Globe } from 'lucide-react';
import { Tabs } from '../../shared/ui/index.js';
import { TabSkeleton } from '../../components/common/SkeletonLoader.jsx';

const MarketDashboard = lazy(() => import('../../components/MarketDashboard.jsx'));
const MacroDashboard = lazy(() => import('../../components/MacroDashboard.jsx'));

export default function MarketPage({ initialSubTab = 'equities', onSubTabChange }) {
  const [subTab, setSubTab] = useState(initialSubTab); // 'equities' | 'macro'

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  const handleChangeSub = (next) => {
    setSubTab(next);
    if (onSubTabChange) onSubTabChange(next);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Thị Trường &amp; Vĩ Mô
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Nhiệt kế định giá VN-Index 25 năm, luân chuyển 10 ngành GICS, chu kỳ vĩ mô 5 pha &amp; đường cong lợi suất
          </p>
        </div>
        <Tabs
          activeId={subTab}
          onChange={handleChangeSub}
          items={[
            { id: 'equities', label: 'VN-Index & Ngành', icon: Activity },
            { id: 'macro', label: 'Kinh Tế Vĩ Mô', icon: Globe },
          ]}
        />
      </div>

      <Suspense fallback={<TabSkeleton />}>
        {subTab === 'equities' ? <MarketDashboard /> : <MacroDashboard />}
      </Suspense>
    </div>
  );
}
