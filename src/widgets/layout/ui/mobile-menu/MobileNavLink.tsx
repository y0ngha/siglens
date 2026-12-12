import { cn } from '@/shared/lib/cn';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';

interface MobileNavLinkProps {
    readonly href: string;
    readonly label: string;
    readonly active: boolean;
    /** 다른 오리진 링크 — 새 탭의 일반 앵커에 "밖으로 나감" 표시(↗)가 붙는다. */
    readonly external?: boolean;
    /** 새 탭으로 열린다는 스크린리더용 안내("(새 탭)"). `external`일 때만 쓰며 ↗는 장식이라 이름에 안 잡힌다. */
    readonly newTabLabel?: string;
    readonly onNavigate: () => void;
}

/**
 * 드로어의 링크 한 줄. 지역과 그 하위 목적지가 같은 컴포넌트를 쓴다(들여쓰기만 다름).
 *
 * 한글 메뉴 라벨이라 0.12em 자간을 걷어내고, 탭 타깃이기도 해 14px로 올린다. `prefetch`는
 * 끈다 — 진입 페이지마다 다른 `_rsc` 해시가 CDN 캐시를 파편화시킨다.
 */
export function MobileNavLink({
    href,
    label,
    active,
    external = false,
    newTabLabel,
    onNavigate,
}: MobileNavLinkProps) {
    const className = cn(
        'focus-visible:ring-primary-500 flex min-h-11 w-full touch-manipulation items-center px-4 py-2 text-sm font-semibold transition-colors focus-visible:ring-2 focus-visible:outline-none',
        active
            ? 'text-secondary-100 border-primary-500 border-l-2'
            : 'border-l-2 border-transparent text-secondary-400 hover:text-secondary-100'
    );
    if (external) {
        return (
            <a
                href={href}
                target="_blank"
                rel="noopener"
                onClick={onNavigate}
                className={className}
            >
                {label}
                <span aria-hidden="true" className="ml-1">
                    ↗
                </span>
                {/* 공백을 두어 이름이 "라벨 (새 탭)"으로 띄어 읽히게 한다. */}
                {newTabLabel !== undefined && (
                    <span className="sr-only"> {newTabLabel}</span>
                )}
            </a>
        );
    }
    return (
        <Link
            href={href}
            prefetch={false}
            aria-current={active ? 'page' : undefined}
            onClick={onNavigate}
            className={className}
        >
            {label}
        </Link>
    );
}
