import { HeaderSearch } from '@/features/ticker-search/ui/HeaderSearch';
import { WatchlistQuickButton } from '@/features/watchlist/ui/WatchlistQuickButton';
import { cn } from '@/shared/lib/cn';
import { AiNavLink } from './AiNavLink';
import { HeaderMobileMenu } from './HeaderMobileMenu';
import { HeaderNav } from './HeaderNav';
import { HeaderUserMenu } from './HeaderUserMenu';
import { LogoLockup } from './LogoLockup';
import type { HeaderUserMenuUser } from './types';
import { HeaderShell } from './ui/header/HeaderShell';

interface HeaderProps {
    /** 서버에서 조회한 현재 사용자(`app/layout.tsx`). 비로그인이면 `null`. */
    readonly currentUser: HeaderUserMenuUser | null;
    /**
     * `true`면 사용자 메뉴 자리에 스켈레톤을 그린다. Suspense fallback용이다.
     *   - 바깥 fallback: 항상 `true`(힌트 쿠키를 아직 읽기 전)
     *   - 안쪽 fallback: 힌트 쿠키가 활성 세션을 가리킬 때만 `true`
     */
    readonly loadingUserMenu?: boolean;
    /**
     * 사용자 메뉴와 모바일 드로어의 `/login`·`/signup` href로 전달되는 SSO handoff 쿼리.
     * ai 호스트에서 렌더될 때만 설정되어, 방문자가 로그인 뒤 그곳으로 돌아오게 한다.
     * `undefined`면 인증 href는 그대로다(메인 호스트).
     */
    readonly authNext?: string;
    /**
     * `lg` 미만에서 헤더를 화면 밖으로 밀어낸다(아래로 스크롤하는 동안, 메인·ai 호스트).
     * 데스크톱은 자리가 있어 항상 고정한다.
     */
    readonly hiddenOnMobile?: boolean;
}

/*
 * 헤더 한 줄의 순서와 폭 예산.
 *
 * 순서: 로고, 검색, 그리고 오른쪽 묶음(데스크톱 내비 시장·신호 종목·가이드, AI에게 묻기, 내 종목, 계정 영역,
 * 모바일 햄버거). 검색은 `flex-1 min-w-0`이라 남는 폭을 받고, 폭이 모자라면 검색이 먼저 줄어든다. 오른쪽
 * 묶음은 줄지 않는다(`shrink-0`).
 *
 * `ml-auto`는 오른쪽 묶음에 둔다. 홈에서는 히어로 검색이 주인공이라 헤더 검색을 통째로 숨기는데
 * (`globals.css`의 `body:has([data-home-hero-search]) [data-header-search]`), 그때도 묶음이 로고 쪽으로
 * 무너지지 않고 오른쪽 끝에 남는다.
 *
 * `lg` 미만 한 줄: 좌우 패딩(32) + 로고(아이콘만) + 입력창 모양의 검색 버튼 + AI(40, 메인 호스트) + 내 종목(40) + 계정 영역 +
 * 햄버거(44)와 그 사이 갭. 비회원의 계정 영역은 비어 있다 — 언어·테마·로그인·회원가입은 드로어에 있다. 회원은
 * 아바타(40) 하나다(메뉴 안에 언어·테마 두 줄). 320px에서 검색 버튼은 메인 호스트 비회원 약 92px이다
 * (AI 아이콘 링크가 40px+갭 8px을 가져간다). 회원은 아바타가 더 서서 360px 미만에서 AI 아이콘을 접는다(`max-[359px]:hidden`,
 * 약 100px 유지). 92·100은 계산한 추정치다 — 실제 폭은 `header-mobile-nav.spec.ts`(비회원)와
 * `header-mobile-ai-authed.spec.ts`(회원)가 `HEADER_SEARCH_MIN_WIDTH_PX`(80px) 이상인지로 지킨다. 다시 재려면 그 스펙의 폭에서 검색 버튼 boundingBox를 본다.
 * 헤더에 아이콘을 더하면 이 예산을 다시 잰다(`e2e/specs/header-mobile-nav.spec.ts`의 폭별 테스트가 먼저 깨진다).
 */
/**
 * 사이트 헤더 조립. 해석된 현재 사용자를 prop으로 받는 프레젠테이션 셸이다 — 레이어 규칙상 여기서
 * 인프라에 직접 접근하지 않는다. 훅이 없어 서버 컴포넌트로 남는다.
 */
export function Header({
    currentUser,
    loadingUserMenu,
    authNext,
    hiddenOnMobile = false,
}: HeaderProps) {
    // ai 호스트(`authNext`가 있을 때)는 로고 락업의 "AI" 워드마크가 지금 제품을 가리키므로 "AI에게 묻기"를 또
    // 두지 않는다. 종목 검색도 두지 않는다 — 거기 온 사람은 물어보러 왔고, 검색 결과는 메인 호스트로 떠나는
    // 길이라 입력창이 둘로 보인다. 관심종목도 두지 않는다 — 비회원 관심종목은 출처별 localStorage라 ai.siglens.io에서는 비어
    // 보이고, 목록 행·"전체 보기"가 모두 메인 호스트로 나가는 전체 이동이 된다.
    const onMainHost = authNext === undefined;
    return (
        <HeaderShell hiddenOnMobile={hiddenOnMobile}>
            <LogoLockup />
            {/* 모바일은 입력창 모양의 트리거 + 전체화면 오버레이, 데스크톱은 인라인 자동완성. */}
            {onMainHost && <HeaderSearch />}
            <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-4">
                {/*
                    데스크톱 내비. Suspense로 감싸지 않는다 — 같은 내비 마크업을 전 페이지
                    HTML에 fallback + 숨김 청크로 두 번 싣기만 한다(`navPanelIdUniqueness.test.tsx`).

                    브레이크포인트가 `lg`(1024px)인 것은 의도다. 헤더는 고정 한 줄이고 로고·검색·
                    인증 메뉴가 같은 줄을 나눠 쓰는데, `md`(768px)에 두면 한글 라벨이 글자 단위로
                    줄바꿈돼 링크 높이가 56px 행 위아래로 삐져나온다. `HeaderMobileMenu`의 `lg:hidden`과
                    **반드시 같은 값**이어야 한다 — 어긋나면 둘 다 보이거나 둘 다 사라진다.
                */}
                <div className="hidden shrink-0 lg:flex">
                    <HeaderNav />
                </div>
                {onMainHost && (
                    <AiNavLink
                        variant="ask"
                        className="hidden lg:inline-flex"
                    />
                )}
                {/* 모바일(`lg` 미만)은 "AI에게 묻기" 테두리 버튼이 없어 아이콘 링크가 한 번에 AI로 데려간다. */}
                {onMainHost && (
                    <AiNavLink
                        variant="icon"
                        // 회원은 아바타(40)가 한 줄에 더 서서 360px 미만(320)에서 검색 버튼이 아이콘 상자로 줄어든다.
                        // 그 폭에서만 AI 아이콘을 접는다(e2e의 320/360 폭이 같은 결정을 잰다. 드로어에 "AI에게 묻기"가 있다). 비회원은 전 폭에서 유지.
                        className={cn(
                            'lg:hidden',
                            currentUser !== null && 'max-[359px]:hidden'
                        )}
                    />
                )}
                {/* 내 종목 상시 진입점(관심 | 최근 본 미리보기, 전체는 `/watchlist`). */}
                {onMainHost && <WatchlistQuickButton />}
                {/* 인증 영역의 폭은 `globals.css`의 `[data-header-auth-slot]`이 첫 페인트 전부터 잡는다
                    (`lg` 이상 게스트 文A·◐ 버튼+CTA, 언어별 / 회원 추정 2.5rem). 하이드레이션 때
                    게스트↔아바타 교체로 헤더가 밀리지 않게 한다. 내용은 오른쪽에 붙인다. 언어·테마는
                    이 영역 안에 산다 — 회원은 아바타 메뉴, 비회원은 `lg` 이상 文A·◐ 버튼(`HeaderUserMenu`),
                    그 아래는 드로어. */}
                <div
                    data-header-auth-slot=""
                    className="flex shrink-0 justify-end"
                >
                    <HeaderUserMenu
                        currentUser={currentUser}
                        loading={loadingUserMenu}
                        authNext={authNext}
                    />
                </div>
                <HeaderMobileMenu
                    showAuthCta={currentUser === null && !loadingUserMenu}
                    authNext={authNext}
                />
            </div>
        </HeaderShell>
    );
}
