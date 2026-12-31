'use client';

import type { InstrumentNotice } from '@y0ngha/siglens-core';
import { useTranslations } from 'next-intl';
import { cn } from '@/shared/lib/cn';
import { SURFACE_NESTED } from '@/shared/lib/surfaceStyles';

interface InstrumentNoticeLineProps {
    /** 분석 결과의 `instrumentNotice`, 없는 옛 결과면 페이지가 정한 값. `null`이면 그리지 않는다(주식·코인). */
    notice: InstrumentNotice | null;
}

/**
 * ETF와 레버리지·인버스 상품에서 차트 분석을 어떻게 읽을지 알리는 한 줄. 결론 카드 위에 늘 놓이는 정보라 닫기 버튼과
 * 알림 역할(`role`)이 없다.
 */
export function InstrumentNoticeLine({ notice }: InstrumentNoticeLineProps) {
    const t = useTranslations('widgets.analysis.instrumentNotice');
    if (notice === null) return null;
    return (
        <p
            data-instrument-notice={notice}
            className={cn(
                SURFACE_NESTED,
                'px-3 py-2 text-xs leading-relaxed text-secondary-300'
            )}
        >
            {notice === 'etf' ? t('etf') : t('leveraged')}
        </p>
    );
}
