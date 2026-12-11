import { loadAdjacentArticlesStatic } from '@/entities/market-article/api/marketArticleStaticCache';
import type {
    MarketArticleAdjacent,
    MarketArticleScope,
} from '@/entities/market-article/model';

/**
 * 글 페이지의 "이전·다음 시황" 링크가 쓸 이웃 글. 같은 시장·같은 종류의 색인 대상 글이다(`scope`가 가른다).
 *
 * 링크는 보강이라 **못 읽어도 던지지 않고 `undefined`다**: 링크 구역만 빠지고 글은 그대로 나가며, 페이지의 재생성 주기도 낮추지
 * 않는다(`src/app/CLAUDE.md#AP-1`의 선택적 보강). 이웃이 하나도 없으면 `{ previous: null, next: null }`라 뷰가 아무것도 그리지 않는다.
 */
export async function resolveAdjacent(
    scope: MarketArticleScope,
    sessionDate: string
): Promise<MarketArticleAdjacent | undefined> {
    const load = await loadAdjacentArticlesStatic(scope, sessionDate);
    return load.status === 'found' ? load.value : undefined;
}
