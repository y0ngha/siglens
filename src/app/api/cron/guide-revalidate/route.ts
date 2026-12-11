import { revalidateTag } from 'next/cache';
import { constants } from 'node:http2';
import { GUIDE_CACHE_TAG } from '@/entities/guide/api';
import { isAuthorizedCronRequest } from '@/shared/lib/auth/isAuthorizedCronRequest';

const { HTTP_STATUS_UNAUTHORIZED, HTTP_STATUS_OK } = constants;

export const dynamic = 'force-dynamic';

/**
 * 가이드 캐시 태그를 즉시(max) 무효화한다. **스케줄에 올리지 않는다** — 운영자 도구가 수동으로 부른다.
 *
 * 쓰는 곳: `scripts/explainer/generateAll.ts`가 운영 DB에 용어 해설을 쓴 뒤 새 글이 가이드 목록·항목 페이지에 보이게 한다
 * (스크립트는 Next 밖에서 돌아 `revalidateTag`를 직접 부를 수 없다). `Authorization: Bearer $CRON_SECRET`(`web-search-retention`과
 * 같은 게이트, `CRON_SECRET`이 비면 늘 거부). 멱등이라 여러 번 불러도 같다. 엣지(CDN) 퍼지는 이 호출과 별개다.
 */
export function PATCH(request: Request): Response {
    if (!isAuthorizedCronRequest(request)) {
        return new Response(null, { status: HTTP_STATUS_UNAUTHORIZED });
    }
    revalidateTag(GUIDE_CACHE_TAG, 'max');
    return Response.json(
        { revalidated: GUIDE_CACHE_TAG },
        { status: HTTP_STATUS_OK }
    );
}
