'use client';

import { HEADER_SEARCH_INPUT_ID } from '@/shared/model/SearchOverlayTriggerContext';
import { useSearchOverlayTrigger } from '../model/SearchOverlayContext';
import { SearchTriggerButton } from './SearchTriggerButton';
import { TickerAutocomplete } from './TickerAutocomplete';

/**
 * 헤더의 검색 표면. 로고 바로 뒤에 서고, 어느 폭에서나 입력창 모양이다.
 *
 * - `lg` 이상: 인라인 자동완성(압축형 — 돋보기가 입력 안에 있고 별도 버튼이 없다).
 * - `lg` 미만: 입력창 모양의 버튼. 누르면 전체화면 오버레이가 열린다(키보드가 화면 절반을 먹어 앵커드
 *   드롭다운에 남는 세로가 없다).
 *
 * 경계는 데스크톱 내비·모바일 서랍과 같은 `lg`다. 1024~1279px에서도 입력창을 둔다 — 그 구간의 한 줄이
 * 모자라면 래퍼(`flex-1 min-w-0`)가 먼저 줄어들고 오른쪽 묶음(내비·AI·내 종목·계정)은 줄지 않는다.
 * "종목 검색" 버튼(`useOpenTickerSearch`)도 같은 경계(`BELOW_LG_MEDIA_QUERY`)로 오버레이와 입력 포커스를 가른다.
 *
 * 두 표면의 경계(`lg:hidden`/`lg:flex`)는 **같은 값**이어야 한다. 어긋나면 특정 폭 구간에서 검색 표면이 둘 다
 * 보이거나 둘 다 사라진다. 조건부 렌더가 아니라 **CSS로 감춘다** — `display:none`은 접근성 트리와 포커스
 * 순서에서 빠지므로 이중 탭스톱이 없고, 크롤러가 보는 마크업이 폭에 따라 달라지지 않는다.
 *
 * 래퍼의 `data-header-search`는 홈에서 이 표면을 통째로 숨기는 표식이다. 히어로 검색이 그 화면의 주인공이라
 * `globals.css`의 `body:has([data-home-hero-search])` 규칙이 감춘다(서버 HTML에 있어 ISR에서도 첫 페인트부터 맞다).
 * 오른쪽 묶음을 미는 `ml-auto`는 `Header`의 오른쪽 묶음이 가지므로, 여기가 사라져도 묶음은 오른쪽에 남는다.
 */
export function HeaderSearch() {
    // 오버레이 본체는 `SearchOverlayProvider`가 앱 전체에 하나만 호스팅한다.
    // 여기서 또 마운트하면 홈에서 히어로 트리거와 두 벌이 되어 히스토리가 깨진다.
    const overlay = useSearchOverlayTrigger();

    return (
        // `2xl` 이상에서는 남는 공백이 검색창 쪽에 몰리도록 상한만 넓힌다.
        <div
            data-header-search=""
            className="flex min-w-0 flex-1 lg:max-w-md 2xl:max-w-lg"
        >
            {overlay && (
                <SearchTriggerButton
                    onClick={overlay.open}
                    className="lg:hidden"
                />
            )}
            <div className="hidden w-full min-w-0 lg:flex">
                {/* 압축형(`compact`)이다 — 돋보기를 입력 안에 두고 "검색" 버튼을 없앤다. 버튼과
                    긴 예시를 함께 두면 좁은 데스크톱에서 입력이 몇 글자만 보였다.
                    `w-full`이 없으면 입력이 **내용 폭**(브라우저 기본 `size=20`,
                    ≈176px)에 머문다 — 래퍼의 `max-w-*`는 상한일 뿐 늘리지 못한다.
                    1440px에서도 176px이던 원인이 이것이다. */}
                <TickerAutocomplete
                    size="sm"
                    className="w-full"
                    inputId={HEADER_SEARCH_INPUT_ID}
                    showWatchlistStar
                    compact
                />
            </div>
        </div>
    );
}
