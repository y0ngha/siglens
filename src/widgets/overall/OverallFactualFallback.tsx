import { useTranslations } from 'next-intl';
import type { InstrumentKind } from '@/entities/ticker/lib/fundKind';
import { type MarketProfileId } from '@/shared/config/marketProfile/types';
import { cn } from '@/shared/lib/cn';
import { SURFACE_CARD } from '@/shared/lib/surfaceStyles';
import type { NewsDisplayItem } from '@/shared/lib/types';
import { HEADING_SECTION } from '@/shared/lib/typographyStyles';
import { useFactualAxesText } from './hooks/useFactualAxesText';

export interface OverallFactualFallbackProps {
    displayName: string;
    marketProfile: MarketProfileId;
    /** 페이지가 정한 상품 종류. 펀드면 펀더멘털 축을 적지 않는다. 모르면 `undefined`. */
    instrumentKind: InstrumentKind | undefined;
    newsItems: readonly NewsDisplayItem[];
}

/**
 * `overall/page.tsx`의 Suspense fallback으로 렌더되는 SSR HTML이다. `OverallContent`가
 * client 컴포넌트라 JS 없이 접근하는 크롤러에게는 이 fallback이 사실상 최종 콘텐츠다.
 * 축 문구는 `marketProfile`의 실제 탭 구성과 상품 종류를 따라 존재하지 않는 분석을 약속하지 않는다.
 */
export function OverallFactualFallback({
    displayName,
    marketProfile,
    instrumentKind,
    newsItems,
}: OverallFactualFallbackProps) {
    const t = useTranslations('widgets.overall');
    const axesText = useFactualAxesText(marketProfile, instrumentKind);
    const headingId = 'overall-factual-fallback-heading';
    const analyzedNewsCount = newsItems.filter(
        item => item.sentiment !== null
    ).length;

    return (
        <section
            aria-labelledby={headingId}
            className={cn(SURFACE_CARD, 'p-5')}
        >
            <h2 id={headingId} className={HEADING_SECTION}>
                {displayName} {t('OverallFactualFallback.87d0df')}
            </h2>
            <div className="mt-3 space-y-3 text-sm leading-relaxed text-secondary-300">
                <p>
                    {/* `displayName`이 이미 `(AAPL)`을 품고 있어 괄호를 따로 덧붙이지 않는다. */}
                    {t('OverallFactualFallback.ab960a', {
                        v0: displayName,
                        v1: axesText,
                    })}
                </p>
                {newsItems.length > 0 ? (
                    <p>
                        {t('OverallFactualFallback.278a07', {
                            v0: newsItems.length,
                            v1: analyzedNewsCount,
                        })}
                    </p>
                ) : (
                    <p>{t('OverallFactualFallback.3a92a1')}</p>
                )}
                <p>{t('OverallFactualFallback.ea75f6')}</p>
            </div>
        </section>
    );
}
