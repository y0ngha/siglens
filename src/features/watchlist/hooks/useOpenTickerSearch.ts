'use client';

import { use, useCallback } from 'react';
import { BELOW_XL_MEDIA_QUERY } from '@/shared/config/viewport';
import {
    HEADER_SEARCH_INPUT_ID,
    SearchOverlayTriggerContext,
} from '@/shared/model/SearchOverlayTriggerContext';

/**
 * 페이지 안의 "종목 검색" 버튼이 부르는 함수. 헤더 검색과 같은 경계(`xl`)로 나눈다 — 그 아래는
 * 헤더에 입력이 없고 아이콘 트리거만 있으므로 전체화면 오버레이를 열고, 그 이상은 헤더의
 * 인라인 검색 입력에 포커스를 보낸다. 오버레이 프로바이더가 없는 트리(테스트 등)에서는 입력
 * 포커스만 시도한다.
 */
export function useOpenTickerSearch(): () => void {
    const overlay = use(SearchOverlayTriggerContext);
    return useCallback(() => {
        if (overlay && window.matchMedia(BELOW_XL_MEDIA_QUERY).matches) {
            overlay.open();
            return;
        }
        document.getElementById(HEADER_SEARCH_INPUT_ID)?.focus();
    }, [overlay]);
}

/**
 * 관심종목 화면의 "종목 담기"가 부르는 함수. 검색 오버레이를 담기 모드로 연다 — 행을 누르면 이동하지 않고
 * 관심종목에 넣고 빼며, 오버레이는 "완료"를 누를 때까지 남는다. 헤더 인라인 검색에는 담기 모드가 없으므로
 * 데스크톱에서도 오버레이를 연다. 프로바이더가 없는 트리에서는 일반 검색처럼 헤더 입력에 포커스를 보낸다.
 */
export function useOpenWatchlistAdd(): () => void {
    const overlay = use(SearchOverlayTriggerContext);
    return useCallback(() => {
        if (overlay) {
            overlay.openWatchlistAdd();
            return;
        }
        document.getElementById(HEADER_SEARCH_INPUT_ID)?.focus();
    }, [overlay]);
}
