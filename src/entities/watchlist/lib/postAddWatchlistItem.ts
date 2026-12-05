import { ANALYSIS_LOCALE_HEADER, splitLocalePath } from '@/shared/i18n/locales';
import type { AddWatchlistResult, RawWatchlistInput } from '../model';

/** 관심종목 담기 경로. 서버 쪽은 `src/app/api/watchlist/items/route.ts`. */
export const WATCHLIST_ADD_PATH = '/api/watchlist/items';

/**
 * 관심종목 한 건을 담는다. Server Action이 아니라 `keepalive` fetch로 보낸다 — 종목 화면은 열릴 때
 * 여러 Server Action을 보내고 Next는 그것을 한 줄로 보내므로, 그 뒤에 선 담기는 주소창 이동·탭 닫기에
 * 버려진다. `keepalive`면 페이지를 떠나도 요청이 끝까지 간다.
 * 응답을 받지 못했거나 JSON이 아니면 던진다(호출부의 변이가 낙관적 행을 되돌린다).
 */
export async function postAddWatchlistItem(
    input: RawWatchlistInput
): Promise<AddWatchlistResult> {
    const response = await fetch(WATCHLIST_ADD_PATH, {
        method: 'POST',
        keepalive: true,
        credentials: 'same-origin',
        headers: {
            'Content-Type': 'application/json',
            // `/api/*`는 로케일 미들웨어 밖이라 결과 문구의 로케일을 헤더로 알린다.
            [ANALYSIS_LOCALE_HEADER]: splitLocalePath(window.location.pathname)
                .locale,
        },
        body: JSON.stringify(input),
    });
    if (!response.ok) {
        throw new Error(`watchlist add failed: ${response.status}`);
    }
    return (await response.json()) as AddWatchlistResult;
}
