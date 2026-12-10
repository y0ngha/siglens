import { getTranslations } from 'next-intl/server';
import type { TrackRecordModel } from '@/entities/market-expectations/lib/displayModel';
import { DEFAULT_LOCALE } from '@/shared/i18n/locales';
import { ChevronDownIcon } from '@/shared/ui/StrokeIcons';

interface TrackRecordFoldProps {
    readonly record: TrackRecordModel;
}

/**
 * 지난 발표에서 시장이 본 구간이 얼마나 맞았는지 접어 둔 요약. 세는 것은 core(`summarizeExpectationTrack`)가 하고
 * 여기는 문장으로 옮기기만 한다. 반응을 잰 기록이 없으면 두 번째 문장은 쓰지 않는다.
 */
export async function TrackRecordFold({ record }: TrackRecordFoldProps) {
    const t = await getTranslations({
        locale: DEFAULT_LOCALE,
        namespace: 'widgets.market-expectations',
    });
    return (
        <details className="group mt-8 border-t border-secondary-700 pt-4">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded text-sm font-medium text-secondary-100 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none [&::-webkit-details-marker]:hidden">
                <span>{t('track.heading')}</span>
                <ChevronDownIcon className="size-4 shrink-0 text-secondary-400 transition-transform group-open:rotate-180" />
            </summary>
            <p className="mt-2 text-sm text-secondary-200">
                {t('track.within', {
                    total: record.total,
                    within: record.withinExpected,
                })}
            </p>
            {record.outsideReactionMeasured > 0 && (
                <p className="mt-1 text-sm text-secondary-200">
                    {t('track.outside', {
                        measured: record.outsideReactionMeasured,
                        big: record.outsideWithBigReaction,
                    })}
                </p>
            )}
            <p className="mt-1 text-xs text-secondary-400">{t('track.note')}</p>
        </details>
    );
}
