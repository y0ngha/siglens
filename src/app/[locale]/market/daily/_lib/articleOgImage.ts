import {
    articleKeyMoves,
    type KeyMoveSnapshot,
} from '@/entities/market-article/lib/articleKeyMoves';
import { buildMarketOgImage } from '@/entities/og-image/server/buildMarketOgImage';
import { DEFAULT_LOCALE } from '@/shared/i18n/locales';
import { formatKoreanDate } from '@/shared/lib/legal';

/**
 * 시장 글 한 편의 공유 카드(1200×630): 세션 날짜, 제목, 표 스냅샷의 핵심 움직임 2~3개. 미국·한국, 마감·개장 전 네 라우트의
 * `opengraph-image`가 같은 모양을 쓴다. 제목과 숫자가 모두 저장된 글에서 오므로 카드와 페이지가 어긋나지 않는다.
 */
export async function renderArticleOgImage(article: {
    readonly sessionDate: string;
    readonly title: string;
    readonly data: KeyMoveSnapshot;
}) {
    return buildMarketOgImage({
        dateLabel: formatKoreanDate(
            new Date(article.sessionDate),
            DEFAULT_LOCALE
        ),
        title: article.title,
        moves: articleKeyMoves(article.data),
    });
}
