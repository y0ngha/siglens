'use client';

import { useTranslations } from 'next-intl';
import { useAppPathname } from '@/shared/i18n/useAppPathname';
import { AiNavLink } from './AiNavLink';
import { useAuthReturnQuery } from './hooks/useAuthReturnQuery';
import { useHeaderNavLinks } from './hooks/useHeaderNavLinks';
import { useMobileDrawer } from './hooks/useMobileDrawer';
import { MobileAuthCta } from './ui/mobile-menu/MobileAuthCta';
import { MobileDrawerPanel } from './ui/mobile-menu/MobileDrawerPanel';
import { MobileMenuTrigger } from './ui/mobile-menu/MobileMenuTrigger';
import { MobileNavLink } from './ui/mobile-menu/MobileNavLink';
import { PreferencesSection } from './ui/preferences/PreferencesSection';
import { isMyStocksPath } from './utils/navActiveState';

interface HeaderMobileMenuProps {
    /**
     * 비로그인일 때만 드로어에 인증 CTA와 언어·테마를 낸다. 로그인 상태에서는 헤더의 아바타 메뉴가 계정
     * 링크와 두 설정을 이미 갖고 있어 중복이다.
     */
    readonly showAuthCta?: boolean;
    /**
     * 인증 CTA의 `/login`·`/signup` href에 붙는 SSO handoff 쿼리
     * (예: `/api/auth/handoff?to=ai&next=%2F`). ai 호스트에서 드로어를 연 방문자가 로그인 뒤
     * 그곳으로 돌아오게 한다. 메인 호스트에서는 `undefined`이고, 그때는 지금 화면의 경로가 돌아올 곳이 된다
     * (`useAuthReturnQuery`).
     */
    readonly authNext?: string;
}

/**
 * 모바일 햄버거 + 드로어 내비 조립.
 *
 * 열림 상태와 부수 효과는 `useMobileDrawer`, 셸은 `MobileDrawerPanel`이 맡고 여기서는 드로어 안의 순서만
 * 정한다 — 시장, 신호 종목, 가이드, 내 종목(메인 호스트만), (비회원) 언어·테마, 그리고 바닥의 AI에게 묻기와 (비회원) 로그인·
 * 회원가입. 지역별 링크 묶음은 두지 않는다. 시장 구역 안의 이동은 시장 화면 위의 구역 줄이 맡는다.
 *
 * 비회원의 언어·테마가 여기 오는 이유: `lg` 미만 헤더 한 줄에는 로고, 검색, 내 종목, 메뉴만 선다. 회원은 아바타
 * 메뉴 안의 두 줄을 쓰므로 그리지 않는다. 설정 줄과 내비는 **한 스크롤 영역**이다. 스크롤 밖에 고정하면 그만큼
 * 내비가 보이는 높이가 줄어든다. 아래의 AI 진입·인증 CTA만 드로어 바닥에 고정한다.
 *
 * 래퍼의 `lg:hidden`은 `Header`의 데스크톱 내비 `hidden lg:flex`와 짝이다 — 한쪽만 바꾸면 두
 * 내비가 동시에 보이거나 둘 다 사라진다. `data-header-mobile-menu`는 `globals.css`가 읽는다 — 시그렌즈 AI의 대화 화면은 대화 목록
 * 서랍이 메뉴를 겸하므로 이 햄버거를 감춘다.
 */
export function HeaderMobileMenu({
    showAuthCta = false,
    authNext,
}: HeaderMobileMenuProps) {
    const t = useTranslations('widgets.layout');
    const authQuery = useAuthReturnQuery(authNext);
    const pathname = useAppPathname();
    const links = useHeaderNavLinks(pathname);
    const { isOpen, triggerRef, drawerRef, close, toggle } =
        useMobileDrawer(pathname);

    return (
        <div data-header-mobile-menu="" className="lg:hidden">
            <MobileMenuTrigger
                ref={triggerRef}
                isOpen={isOpen}
                onClick={toggle}
            />
            <MobileDrawerPanel
                drawerRef={drawerRef}
                isOpen={isOpen}
                onClose={close}
            >
                <div className="min-h-0 overflow-y-auto overscroll-contain">
                    <nav
                        aria-label={t('HeaderMobileMenu.076925')}
                        className="py-2"
                    >
                        {links.map(link => (
                            <MobileNavLink
                                key={link.key}
                                href={link.href}
                                label={link.label}
                                active={link.active}
                                onNavigate={close}
                            />
                        ))}
                        {/* ai 호스트(`authNext`가 있을 때)에는 두지 않는다 — `Header`의 내 종목 버튼과 같은 조건이다.
                            비회원 관심종목은 출처별 localStorage라 ai.siglens.io에서 연 내 종목은 비어 보인다. */}
                        {authNext === undefined && (
                            <MobileNavLink
                                href="/watchlist"
                                label={t('HeaderNav.myStocks')}
                                active={isMyStocksPath(pathname)}
                                onNavigate={close}
                            />
                        )}
                    </nav>

                    {/* 비회원 전용 — `lg` 미만 헤더 줄에서 뺀 文A·◐ 버튼의 자리. 회원 아바타 메뉴와 같은 두 줄이다.
                        설정이지 내비 항목이 아니라 <nav> 밖에 두되, 같은 스크롤 영역 안에 둔다. */}
                    {showAuthCta && (
                        <div className="border-t border-secondary-700 p-2">
                            {/* 드로어는 닫혀도 내용을 언마운트하지 않는다(슬라이드 애니메이션). 열림 상태로
                                키를 잡아, 다시 열면 두 줄이 접힌 채로 시작한다. */}
                            <PreferencesSection
                                key={isOpen ? 'open' : 'closed'}
                                onLocaleSelect={close}
                            />
                        </div>
                    )}
                </div>

                <div className="border-t border-secondary-700 p-3">
                    <AiNavLink className="w-full justify-center" />
                </div>

                {showAuthCta && (
                    <MobileAuthCta authQuery={authQuery} onNavigate={close} />
                )}
            </MobileDrawerPanel>
        </div>
    );
}
