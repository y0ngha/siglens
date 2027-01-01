'use client';

import type { EarlySessionEnd } from '@y0ngha/siglens-core';
import { useTranslations } from 'next-intl';
import { ANALYSIS_NOTICE_LINE } from './analysisNoticeLineStyles';

interface IntradayCoverageLineProps {
    /** 차트 봉과 함께 온 판정. 없거나 `null`이면 그리지 않는다(일봉, 마감까지 닿는 봉, 코인). */
    reading: EarlySessionEnd | null | undefined;
}

/**
 * 분봉이 정규장 마감 전에 끝나는 종목에서 분봉이 몇 시까지의 거래를 담는지 알리는 한 줄.
 *
 * 봉이 어디서 끝나는지만 말하고 까닭은 말하지 않는다. 그 시각에 끝나지 않은 세션이 섞여 있으면 "대부분"이라고 하고, 세션마다
 * 마감 시각이 다르면 마감 시각을 적지 않는다. 늘 놓이는 정보라 `InstrumentNoticeLine`처럼 닫기 버튼과 알림 역할이 없다.
 */
export function IntradayCoverageLine({ reading }: IntradayCoverageLineProps) {
    const t = useTranslations('widgets.analysis.intradayCoverage');
    if (!reading) return null;
    const {
        lastBarEndTime: end,
        closeTime: close,
        closesDiffer,
        sessions,
        finishedSessions,
    } = reading;
    const every = closesDiffer
        ? t('everyCloseVaries', { end })
        : t('every', { end, close });
    const most = closesDiffer
        ? t('mostCloseVaries', { end })
        : t('most', { end, close });
    return (
        <p data-intraday-coverage={end} className={ANALYSIS_NOTICE_LINE}>
            {sessions < finishedSessions ? most : every}
        </p>
    );
}
