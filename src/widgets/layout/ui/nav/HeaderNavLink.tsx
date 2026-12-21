import { cn } from '@/shared/lib/cn';
import { LocaleLink } from '@/shared/ui/LocaleLink';

interface HeaderNavLinkProps {
    readonly href: string;
    readonly label: string;
    readonly active: boolean;
}

/**
 * 데스크톱 헤더의 1단 링크 하나(시장, 신호 종목, 가이드). 현재 위치는 아래 선과 `aria-current`로 알린다.
 *
 * 전 페이지 헤더에 실리는 전역 앵커라 `prefetch`를 끈다 — 진입 페이지마다 다른 `_rsc` 해시가 CDN 캐시를
 * 파편화시킨다. 영어 라벨은 폭이 모자라면 링크 안에서 줄바꿈돼 56px 행 밖으로 삐져나가므로 `whitespace-nowrap`이다.
 */
export function HeaderNavLink({ href, label, active }: HeaderNavLinkProps) {
    return (
        <LocaleLink
            href={href}
            prefetch={false}
            aria-current={active ? 'page' : undefined}
            className={cn(
                '-mb-px flex min-h-11 touch-manipulation items-center border-b-2 px-2 text-sm font-semibold whitespace-nowrap transition-colors focus-visible:rounded focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none',
                active
                    ? 'border-primary-500 text-secondary-100'
                    : 'border-transparent text-secondary-400 hover:text-secondary-100'
            )}
        >
            {label}
        </LocaleLink>
    );
}
