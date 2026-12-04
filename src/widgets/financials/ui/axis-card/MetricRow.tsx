import type { ScoreMetric } from '@y0ngha/siglens-core';
/**
 * 축 카드의 핵심 지표 한 줄 — 라벨과 단위별로 포맷한 값.
 */
import { useTranslations } from 'next-intl';
import { useResolvedLocale } from '@/shared/i18n/useResolvedLocale';
import { formatMetricValue } from '../../utils/metricFormat';
import { metricLabelKey } from '../../utils/metricLabel';
import type { StatementCurrency } from '../../utils/statementCurrency';

interface MetricRowProps {
    metric: ScoreMetric;
    currency: StatementCurrency;
}

/**
 * 지표 라벨은 core의 한국어 `labelKo`를 키로 카탈로그를 찾는다(`metricLabelKey`) — core 지표에 안정 id가 없다.
 * 모르는 라벨이면 `labelKo`를 그대로 쓴다. `tMetric(...)`은 이 파일에서 직접 불러야 extract.mjs의 동적 키 탐지가
 * `widgets.financials.metricLabel`을 이 라우트의 클라이언트 번들에 싣는다.
 */
export function MetricRow({ metric, currency }: MetricRowProps) {
    const locale = useResolvedLocale();
    const tMetric = useTranslations('widgets.financials.metricLabel');
    const key = metricLabelKey(metric.labelKo);
    const label = key === null ? metric.labelKo : tMetric(key);
    return (
        <div className="flex items-baseline justify-between gap-2 border-b border-secondary-700 py-1.5 last:border-b-0">
            <span className="text-xs text-secondary-300">{label}</span>
            <span className="font-mono text-xs font-medium tabular-nums">
                {formatMetricValue(metric.value, metric.unit, currency, locale)}
            </span>
        </div>
    );
}
