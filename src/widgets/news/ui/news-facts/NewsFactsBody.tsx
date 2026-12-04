/**
 * 사실 요약의 본문 문단들 — 기사 수, 최신 게시 시각, 분석 수, 감성 분포, 헤드라인, 면책 문구.
 */
import { useTranslations } from 'next-intl';
import type { AssetClass } from '@/shared/config/marketProfile/types';
import { useResolvedLocale } from '@/shared/i18n/useResolvedLocale';
import { formatNewsPublishedAt } from '@/shared/lib/timeFormat';
import type { NewsDisplayItem } from '@/shared/lib/types';
import {
    countAnalyzed,
    getHeadlineItems,
    getLatestPublishedAt,
    getSentimentCounts,
} from '../../utils/newsFacts';
import { HeadlineList } from './HeadlineList';

interface NewsFactsBodyProps {
    assetClass: AssetClass;
    items: readonly NewsDisplayItem[];
}

/** `items`가 비어 있지 않을 때만 쓴다(빈 경우는 상위가 안내 문구를 낸다). */
export function NewsFactsBody({ assetClass, items }: NewsFactsBodyProps) {
    const t = useTranslations('widgets.news');
    const locale = useResolvedLocale();
    const latestPublishedAt = getLatestPublishedAt(items);
    const analyzedCount = countAnalyzed(items);
    const sentimentCounts = getSentimentCounts(items);

    return (
        <div className="mt-3 space-y-3 text-sm leading-relaxed text-secondary-300">
            {/* 기사 수·AI가 읽은 수·분위기를 한 문장으로 말한다. 크롤러가 읽는 사실이라 서버 HTML에 그대로
                남긴다. 종목 이름은 바로 위 제목이 이미 말한다. */}
            <p>
                {analyzedCount > 0
                    ? t('NewsFactsSummary.countWithSentiment', {
                          v0: items.length,
                          v1: analyzedCount,
                          v2: sentimentCounts.bullish,
                          v3: sentimentCounts.neutral,
                          v4: sentimentCounts.bearish,
                      })
                    : t('NewsFactsSummary.countOnly', { v0: items.length })}
            </p>
            {latestPublishedAt ? (
                <p>
                    {t('NewsFactsSummary.d54f8a', {
                        v0: formatNewsPublishedAt(latestPublishedAt, locale),
                    })}
                </p>
            ) : null}
            <HeadlineList
                heading={t('NewsFactsSummary.fc9900')}
                headlines={getHeadlineItems(items, locale)}
            />
            <p>
                {assetClass === 'crypto'
                    ? t('NewsFactsSummary.5a1c5f')
                    : t('NewsFactsSummary.c154a3')}
            </p>
        </div>
    );
}
