'use client';

import { useTranslations } from 'next-intl';
import { BUTTON_OUTLINE } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';

interface GuestAuthLinksProps {
    /** `/login`·`/signup` href 뒤에 붙는 쿼리(`?next=…`). 없으면 빈 문자열. */
    readonly authQuery: string;
}

/**
 * 비로그인 방문자의 로그인/회원가입 CTA.
 *
 * 전역 헤더라 비로그인 방문자의 모든 페이지뷰에 렌더되며, `prefetch`는 끈다 —
 * 진입 페이지마다 다른 `_rsc` 해시가 CDN 캐시를 파편화시켜 미스만 쌓인다.
 * 회원 추정(`<html data-auth-hint="member">`)이면 첫 페인트부터 CSS가 감싼 게스트 묶음을 숨긴다
 * (`HeaderUserMenu`의 `data-header-guest-cta`).
 */
export function GuestAuthLinks({ authQuery }: GuestAuthLinksProps) {
    const t = useTranslations('widgets.layout');
    return (
        <nav
            aria-label={t('HeaderUserMenu.ce7156')}
            className="flex items-center gap-2"
        >
            <Link
                href={`/login${authQuery}`}
                prefetch={false}
                className="hidden min-h-11 items-center rounded px-3 text-sm font-medium text-secondary-200 transition-colors hover:text-secondary-50 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none sm:inline-flex"
            >
                {t('HeaderUserMenu.e225a6')}
            </Link>
            {/* 모바일에서는 숨긴다 — 좁은 한 줄에 검색·관심·설정·햄버거가 이미 서 있다.
                그 폭의 진입점은 드로어 바닥의 같은 CTA가 맡는다.
                테두리 모양이다(채움 아님). 헤더는 모든 화면에 있어 여기를 채우면 그 화면의 주 행동(검색, 분석 보기)
                대신 가입이 가장 눈에 띄는 버튼이 된다. 채움 가입 버튼은 회원 전용 기능을 막는 안내에서만 쓴다. */}
            <Link
                href={`/signup${authQuery}`}
                prefetch={false}
                className={cn(
                    BUTTON_OUTLINE,
                    'hidden min-h-11 px-3 text-sm sm:inline-flex'
                )}
            >
                {t('HeaderUserMenu.ecb4cc')}
            </Link>
        </nav>
    );
}
