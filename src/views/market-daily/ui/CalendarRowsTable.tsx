import type { CalendarImpact } from '@y0ngha/siglens-core';
import { getTranslations } from 'next-intl/server';
import type { CalendarRow } from '@/entities/market-article/model';
import { DEFAULT_LOCALE } from '@/shared/i18n/locales';
import { cn } from '@/shared/lib/cn';
import { formatKoreanDateTime } from '@/shared/lib/formatKoreanDateTime';
import { koreanizeWeekLabel } from '@/shared/lib/koreanWeekLabel';
import {
    isNewsSentiment,
    SENTIMENT_CLASS,
} from '@/shared/lib/sentimentDisplay';
import type { CalendarGridEvent } from '@/widgets/economy/model/calendarTypes';
import { displayEventLabel } from '@/widgets/economy/utils/calendarLabels';
import {
    calendarSentimentLabel,
    calendarSurprise,
    surpriseLabel,
} from '@/widgets/economy/utils/calendarSurprise';
import {
    buildValueParts,
    VALUE_PART_SEPARATOR,
} from '@/widgets/economy/utils/calendarValueParts';

interface CalendarRowsTableProps {
    readonly rows: readonly CalendarRow[];
    /**
     * `released`: 오늘 발표된 지표(실제값이 있다). `upcoming`: 다음 거래일 예정 지표 — 시각 열이 더해지고 시각은 한국 시간이다.
     */
    readonly variant: 'released' | 'upcoming';
}

const CELL = 'px-3 py-2.5 align-top';
const CHIP = 'inline-block rounded px-1.5 py-0.5 text-xs font-medium';

function impactOf(value: string): CalendarImpact | null {
    return value === 'High' || value === 'Medium' || value === 'Low'
        ? value
        : null;
}

/** 스냅샷 한 줄 → 경제 캘린더 표시 모델(`buildValueParts`의 입력). 값이 없으면 `NaN` 판정에 걸리도록 `null` 그대로 둔다. */
function toGridEvent(row: CalendarRow): CalendarGridEvent {
    return {
        date: row.date,
        event: row.event,
        impact: impactOf(row.impact) ?? 'Low',
        actual: row.actual,
        estimate: row.estimate,
        previous: row.previous,
        unit: row.unit ?? '',
    };
}

/**
 * 경제지표 표. 값 줄(예상, 이전, 실제)과 이름 해석, 중요도 이름은 경제 캘린더(`/economy`)와 **같은 함수**를 쓴다 —
 * 같은 지표가 두 화면에서 다른 문구로 보이지 않게 한다(`widgets/economy/utils`).
 *
 * 발표된 줄은 값 아래에 예상 대비 방향(상회·하회·부합)과, 분석이 있으면 강세·약세를 붙인다. 방향과 강세·약세는
 * 따로다 — 실업률처럼 낮게 나와야 좋은 지표가 있어서, 시장 쪽 해석은 AI 분석(`sentiment`)에만 맡긴다.
 *
 * 글 본문은 항상 한국어라 번역자는 기본 로케일로 고정한다. 한 줄이 비면 호출부가 이 표를 그리지 않는다.
 */
export async function CalendarRowsTable({
    rows,
    variant,
}: CalendarRowsTableProps) {
    const [t, tEconomy, tLabel] = await Promise.all([
        getTranslations({
            locale: DEFAULT_LOCALE,
            namespace: 'views.market-daily',
        }),
        getTranslations({
            locale: DEFAULT_LOCALE,
            namespace: 'widgets.economy',
        }),
        getTranslations({
            locale: DEFAULT_LOCALE,
            namespace: 'shared.enumLabel',
        }),
    ]);
    const impactLabel: Record<CalendarImpact, string> = {
        High: tLabel('riskLevel.high'),
        Medium: tLabel('riskLevel.medium'),
        Low: tLabel('riskLevel.low'),
    };
    // 저장된 한국어 이름이 있으면 그것을, 비어 있으면 원문 이벤트명을 그대로 보인다(`displayEventLabel`의 폴백).
    const eventLabels = Object.fromEntries(
        rows
            .filter(row => row.nameKo.trim() !== '')
            .map(row => [row.event, row.nameKo])
    );
    const upcoming = variant === 'upcoming';

    return (
        <div className="overflow-x-auto">
            <table className="w-full min-w-96 text-sm">
                <caption className="sr-only">
                    {upcoming ? t('upcomingCaption') : t('releasedCaption')}
                </caption>
                <thead>
                    <tr className="border-b border-secondary-700 text-xs text-secondary-400">
                        {upcoming && (
                            <th
                                scope="col"
                                className={cn(CELL, 'text-left font-medium')}
                            >
                                {t('colTime')}
                            </th>
                        )}
                        <th
                            scope="col"
                            className={cn(CELL, 'text-left font-medium')}
                        >
                            {t('colEvent')}
                        </th>
                        <th
                            scope="col"
                            className={cn(CELL, 'text-left font-medium')}
                        >
                            {t('colValues')}
                        </th>
                        <th
                            scope="col"
                            className={cn(CELL, 'text-left font-medium')}
                        >
                            {t('colImpact')}
                        </th>
                    </tr>
                </thead>
                <tbody>
                    {rows.map(row => {
                        const impact = impactOf(row.impact);
                        const valueParts = buildValueParts(
                            toGridEvent(row),
                            (key, values) => tEconomy(key, values),
                            DEFAULT_LOCALE
                        );
                        const surprise =
                            valueParts.length > 0
                                ? calendarSurprise(row.actual, row.estimate)
                                : null;
                        const sentiment = isNewsSentiment(row.sentiment)
                            ? row.sentiment
                            : null;
                        return (
                            <tr
                                key={`${row.date}-${row.event}`}
                                className="border-b border-secondary-700 last:border-b-0"
                            >
                                {upcoming && (
                                    <td
                                        className={cn(
                                            CELL,
                                            'text-secondary-300'
                                        )}
                                    >
                                        <time dateTime={row.date}>
                                            {formatKoreanDateTime(
                                                row.date,
                                                DEFAULT_LOCALE
                                            )}
                                        </time>
                                    </td>
                                )}
                                <th
                                    scope="row"
                                    className={cn(
                                        CELL,
                                        'text-left font-normal text-secondary-100'
                                    )}
                                >
                                    {koreanizeWeekLabel(
                                        displayEventLabel(
                                            row.event,
                                            eventLabels
                                        )
                                    )}
                                    {row.interpretationKo !== null &&
                                        row.interpretationKo.trim() !== '' && (
                                            <span className="mt-0.5 block text-xs text-secondary-400">
                                                {row.interpretationKo}
                                            </span>
                                        )}
                                </th>
                                <td className={cn(CELL, 'text-secondary-200')}>
                                    {valueParts.length === 0
                                        ? '-'
                                        : valueParts.join(VALUE_PART_SEPARATOR)}
                                    {(surprise !== null ||
                                        sentiment !== null) && (
                                        <span className="mt-1 flex flex-wrap gap-1">
                                            {surprise !== null && (
                                                <span
                                                    className={cn(
                                                        CHIP,
                                                        'bg-secondary-700 text-secondary-200'
                                                    )}
                                                >
                                                    {surpriseLabel(
                                                        surprise,
                                                        key => tEconomy(key)
                                                    )}
                                                </span>
                                            )}
                                            {sentiment !== null && (
                                                <span
                                                    className={cn(
                                                        CHIP,
                                                        SENTIMENT_CLASS[
                                                            sentiment
                                                        ]
                                                    )}
                                                >
                                                    {calendarSentimentLabel(
                                                        sentiment,
                                                        key => tEconomy(key)
                                                    )}
                                                </span>
                                            )}
                                        </span>
                                    )}
                                </td>
                                <td className={cn(CELL, 'text-secondary-200')}>
                                    {impact === null
                                        ? '-'
                                        : impactLabel[impact]}
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
}
