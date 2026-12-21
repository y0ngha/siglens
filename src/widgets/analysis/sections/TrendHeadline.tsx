'use client';

import type { Trend } from '@y0ngha/siglens-core';
import { useTranslations } from 'next-intl';
import { cn } from '@/shared/lib/cn';
import type { ConclusionModel } from '../utils/conclusionModel';

/**
 * 추세 헤드라인("현재 추세 강세")만 담은 파일. "한눈에 보기" 카드(`AnalysisConclusionCard`)와 모바일 판정 띠
 * (`ConclusionStrip`)가 함께 쓰고, 다른 화면이 이 한 줄만 그릴 때도 카드 모듈 전체와 그 번역 키를 끌고 가지 않게
 * 따로 둔다 — 라우트의 클라이언트 키는 import 그래프가 정한다(`I18N.md#I18-5`). 이 파일이 읽는 키는
 * `widgets.analysis.conclusion`의 `trendHeadline`·`trendUnknown` 둘뿐이다.
 */

/** 헤드라인 색. 보합은 배지(`secondary-400`)보다 한 단계 밝은 `secondary-200`을 쓴다(큰 글자 헤드라인). */
const TREND_HEADLINE_COLOR: Record<Trend, string> = {
    bullish: 'text-ui-success-text',
    bearish: 'text-ui-danger-text',
    neutral: 'text-secondary-200',
};

interface TrendHeadlineProps {
    model: ConclusionModel | null;
    /** 번역된 추세 이름. 알 수 없는 추세면 `null`. */
    trendLabel: string | null;
}

/**
 * 추세 헤드라인. "현재 추세" 접두어는 좁으면 줄임표로 잘리지만 추세 값(강세·약세·보합)은
 * 줄지 않는다 — 값이 잘리면 헤드라인이 의미를 잃는다. 한 문장 키를 태그로 나눠(`t.rich`)
 * 로케일마다 어순을 카탈로그가 정한다.
 */
export function TrendHeadline({ model, trendLabel }: TrendHeadlineProps) {
    const t = useTranslations('widgets.analysis.conclusion');
    const trend = model?.trend ?? null;
    if (trend === null || trendLabel === null) {
        return (
            <span className="min-w-0 truncate text-secondary-300">
                {t('trendUnknown')}
            </span>
        );
    }
    return (
        <span className="flex min-w-0 items-center gap-1">
            {t.rich('trendHeadline', {
                v0: trendLabel,
                prefix: chunks => (
                    <span className="min-w-0 truncate text-secondary-300">
                        {chunks}
                    </span>
                ),
                value: chunks => (
                    <span
                        className={cn('shrink-0', TREND_HEADLINE_COLOR[trend])}
                    >
                        {chunks}
                    </span>
                ),
            })}
        </span>
    );
}
