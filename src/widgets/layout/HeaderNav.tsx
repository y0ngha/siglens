'use client';

import { useTranslations } from 'next-intl';
import { useAppPathname } from '@/shared/i18n/useAppPathname';
import { useHeaderNavLinks } from './hooks/useHeaderNavLinks';
import { HeaderNavLink } from './ui/nav/HeaderNavLink';

/**
 * 주 내비 클라이언트 섬(시장, 신호 종목, 가이드). 둘러싼 `Header`가 RSC로 남도록 경로 구독을 여기로 가둔다.
 *
 * 링크 href는 로케일 접두사가 없는 `/market` 형태인데 `usePathname()`은 `/en/market`을 그대로 준다. 떼지 않으면
 * 활성 판정이 비-ko 사용자에게 통째로 실패하므로 `useAppPathname`(순수 헬퍼)을 쓴다 — next-intl의 navigation은
 * 모듈 로드 시점에 `next/navigation`의 `redirect`를 읽어 부분 mock을 쓰는 기존 테스트가 import에서 깨진다.
 */
export function HeaderNav() {
    const t = useTranslations('widgets.layout');
    const pathname = useAppPathname();
    const links = useHeaderNavLinks(pathname);
    return (
        <nav aria-label={t('HeaderNav.5281d7')} className="flex gap-1 xl:gap-2">
            {links.map(link => (
                <HeaderNavLink
                    key={link.key}
                    href={link.href}
                    label={link.label}
                    active={link.active}
                />
            ))}
        </nav>
    );
}
