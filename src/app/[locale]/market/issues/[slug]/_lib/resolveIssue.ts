import {
    loadIssuePageStatic,
    type IssuePageData,
} from '@/entities/market-issue/api/marketIssueStaticCache';
import { notFoundShortLived } from '@/shared/cache/notFoundShortLived';

export type ResolvedIssue =
    | { readonly kind: 'found'; readonly data: IssuePageData }
    /** 읽지 못했다(DB 오류·마이그레이션 전·오프라인 빌드). 404가 아니다 — 이슈가 있을 수 있다. */
    | { readonly kind: 'degraded' };

/**
 * 경로의 슬러그로 공개 이슈를 찾는다. `generateMetadata`와 페이지가 **같은 판정**을 보도록 한 곳에 둔다.
 *
 * - 후보(`candidate`), 브리프가 검증되지 않은 이슈, 없는 슬러그, 모양이 틀린 슬러그는 모두 `notFound()`다. 빈 화면 200은
 *   없다(spec §14-2). 모양이 틀린 슬러그는 DB를 읽지 않는다. 404는 `notFoundShortLived`로 던져 발행 전에 열린 슬러그가
 *   발행 뒤에도 엣지에 남지 않게 한다.
 * - 읽기 실패는 `degraded`다 — 일시적인 DB 오류가 재생성 주기 동안 404로 굳지 않게 한다.
 *
 * 읽기는 `react.cache`로 감싼 정적 캐시라 한 요청 안에서 두 번 불러도 DB를 한 번만 친다.
 */
export async function resolveIssue(slug: string): Promise<ResolvedIssue> {
    const load = await loadIssuePageStatic(slug);
    if (load.status === 'missing') return notFoundShortLived();
    if (load.status === 'degraded') return { kind: 'degraded' };
    return { kind: 'found', data: load.value };
}
