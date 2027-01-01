import type { ScoreMetric } from '@y0ngha/siglens-core';
/**
 * 축 카드의 핵심 지표 한 줄 — 라벨과 단위별로 포맷한 값.
 */
import { useTranslations } from 'next-intl';
import { useResolvedLocale } from '@/shared/i18n/useResolvedLocale';
import { InfoTooltip } from '@/shared/ui/InfoTooltip';
import { AccrualRatioTooltip } from '../../financialsTooltips';
import { formatMetricValue } from '../../utils/metricFormat';
import type { StatementCurrency } from '../../utils/statementCurrency';

interface MetricRowProps {
    metric: ScoreMetric;
    currency: StatementCurrency;
}

/**
 * 지표 라벨은 core 지표의 고정 id(`ScoreMetric.id`)로 카탈로그를 찾는다 — core의 `labelKo`는 한국어 표시용이다.
 * `tMetric(...)`은 이 파일에서 직접 불러야 extract.mjs의 동적 키 탐지가 `widgets.financials.metricLabel`을 이
 * 라우트의 클라이언트 번들에 싣는다.
 *
 * ⓘ 도움말은 `accrualRatio` 줄에만 붙인다 — 적자 기업에서 값이 `-`로 비는 이유를 여기서 설명한다.
 */
export function MetricRow({ metric, currency }: MetricRowProps) {
    const locale = useResolvedLocale();
    const tMetric = useTranslations('widgets.financials.metricLabel');
    const label = tMetric(metric.id);
    return (
        <div className="flex items-baseline justify-between gap-2 border-b border-secondary-700 py-1.5 last:border-b-0">
            <span className="text-xs text-secondary-300">
                {label}
                {metric.id === 'accrualRatio' && (
                    <InfoTooltip>{AccrualRatioTooltip}</InfoTooltip>
                )}
            </span>
            <span className="font-mono text-xs font-medium tabular-nums">
                {formatMetricValue(metric.value, metric.unit, currency, locale)}
            </span>
        </div>
    );
}
