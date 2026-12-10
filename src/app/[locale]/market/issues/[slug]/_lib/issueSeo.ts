import { getTranslations } from 'next-intl/server';
import {
    monthDayLabel,
    type IssueLabelTranslator,
} from '@/entities/market-issue/lib/issueReactionLabels';
import type { MarketIssueRecord } from '@/entities/market-issue/model';
import { DEFAULT_LOCALE } from '@/shared/i18n/locales';
import { buildArticleDescription } from '@/views/market-daily/lib/articleDescription';

export interface IssueSeo {
    readonly title: string;
    readonly description: string;
}

/**
 * 이슈 페이지의 제목과 메타 설명. 제목은 `{title}: 시장 반응과 경과 ({M월 D일} 기준)`이고 기준일은 마지막 기사의 한국
 * 날짜다. 설명은 요약을 문장 단위로 160자 안에 담는다(짧으면 고정 문구로 떨어진다).
 *
 * 메타데이터와 JSON-LD가 같은 문장을 쓰도록 한 함수다. 번역 키는 이 파일에서 리터럴로 부른다(`I18N.md#I18-18`).
 */
export async function buildIssueSeo(
    issue: Pick<MarketIssueRecord, 'titleKo' | 'summaryKo' | 'lastSeen'>
): Promise<IssueSeo> {
    const [t, tLabels] = await Promise.all([
        getTranslations({
            locale: DEFAULT_LOCALE,
            namespace: 'app.market.issues',
        }),
        getTranslations({
            locale: DEFAULT_LOCALE,
            namespace: 'entities.market-issue.labels',
        }),
    ]);
    return {
        title: t('title', {
            title: issue.titleKo,
            date: monthDayLabel(
                new Date(issue.lastSeen),
                tLabels as IssueLabelTranslator
            ),
        }),
        description: buildArticleDescription(
            issue.summaryKo,
            t('descriptionFallback')
        ),
    };
}
