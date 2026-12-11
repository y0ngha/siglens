import { getTranslations } from 'next-intl/server';
import { resolveIssue } from '@/app/[locale]/market/issues/[slug]/_lib/resolveIssue';
import { issueKeyMoves } from '@/entities/market-issue/lib/issueKeyMoves';
import { issuePublishedAt } from '@/entities/market-issue/lib/issuePublishedAt';
import type { IssueLabelTranslator } from '@/entities/market-issue/lib/issueReactionLabels';
import { buildMarketOgImage } from '@/entities/og-image/server/buildMarketOgImage';
import { degradedOgImageResponse } from '@/entities/og-image/server/degradedOgImageResponse';
import { DEFAULT_LOCALE } from '@/shared/i18n/locales';
import { formatKoreanDate } from '@/shared/lib/legal';
import { OG_IMAGE_HEIGHT, OG_IMAGE_WIDTH } from '@/shared/lib/og';

/**
 * 이슈의 공유 카드: 공개 날짜, 제목, 시장 반응 2~3개. 이슈는 기사가 이어지는 동안 갱신되지만 카드가 싣는 값(제목, 공개 날짜,
 * 첫 보도 뒤 1시간의 반응)은 브리프가 검증된 뒤 바뀌지 않는다. 읽기에 실패하면 던진다 — 대체 이미지가 재생성 주기 동안 굳지
 * 않게 한다. 후보·미검증·없는 슬러그는 404다.
 */
export const dynamic = 'force-static';
export const revalidate = 86400; // 24h

export const size = { width: OG_IMAGE_WIDTH, height: OG_IMAGE_HEIGHT };
export const contentType = 'image/png';
/** Next가 모듈 스코프 상수로 요구해 로케일별로 낼 수 없다. 본문은 한국어 전용이라 영어 한 줄만 둔다. */
export const alt = 'SIGLENS market issue';

interface Props {
    params: Promise<{ locale: string; slug: string }>;
}

export default async function Image({ params }: Props) {
    const { slug } = await params;
    const resolved = await resolveIssue(slug);
    if (resolved.kind === 'degraded') return degradedOgImageResponse();
    const { issue } = resolved.data;
    const tLabels = await getTranslations({
        locale: DEFAULT_LOCALE,
        namespace: 'entities.market-issue.labels',
    });
    return buildMarketOgImage({
        dateLabel: formatKoreanDate(
            new Date(issuePublishedAt(issue)),
            DEFAULT_LOCALE
        ),
        title: issue.titleKo,
        // 키 타입은 카탈로그에서 오고, 라벨 함수는 같은 키 집합을 좁은 시그니처로 받는다(`MarketIssuePage`와 같다).
        moves: issueKeyMoves(issue.reaction, tLabels as IssueLabelTranslator),
    });
}
