import { cn } from '@/shared/lib/cn';
import { SURFACE_CARD } from '@/shared/lib/surfaceStyles';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';

export interface TabLinkItem {
    readonly key: string;
    readonly href: string;
    readonly label: string;
    /** 현재 페이지. 링크 대신 `aria-current="page"` 글자가 된다. */
    readonly current?: boolean;
    /** 현재 페이지는 아니지만 지금 보는 묶음에 속한다(링크로 남되 비활성 탭보다 진하게). */
    readonly emphasized?: boolean;
}

interface TabLinksProps {
    readonly ariaLabel: string;
    readonly items: readonly TabLinkItem[];
    readonly className?: string;
}

const BASE_CLASS =
    'flex min-h-11 touch-manipulation items-center rounded-lg px-3 text-sm font-semibold transition-colors';

/**
 * 페이지 상단 전환 탭의 모양 한 곳. `RegionTabs`(지역)와 `MarketTabs`(시황·이슈의 시장)가 목록과 목적지만 다르고 모양은 같아서,
 * 스타일이 두 군데로 갈라지지 않게 여기서 그린다.
 *
 * 서버 컴포넌트이고 번역을 읽지 않는다(문구는 호출부가 푼다). 현재 탭은 링크가 아닌 `<span aria-current="page">`다 — 자기
 * 자신으로 가는 링크는 죽은 앵커이고 내부 링크 그래프에 자기 참조를 만든다. 비활성 탭은 `prefetch={false}`다: 탭은 여러 화면 상단에
 * 렌더되어 prefetch를 켜면 같은 목적지에 진입 페이지마다 다른 `_rsc` 키가 쌓여 CDN 캐시가 파편화된다. 터치 대상은 44px다.
 */
export function TabLinks({ ariaLabel, items, className }: TabLinksProps) {
    return (
        <nav
            aria-label={ariaLabel}
            className={cn(
                SURFACE_CARD,
                'flex flex-wrap items-center gap-1 p-1',
                className
            )}
        >
            {items.map(item =>
                item.current === true ? (
                    <span
                        key={item.key}
                        aria-current="page"
                        className={cn(
                            BASE_CLASS,
                            'bg-secondary-700 text-secondary-100'
                        )}
                    >
                        {item.label}
                    </span>
                ) : (
                    <Link
                        key={item.key}
                        href={item.href}
                        prefetch={false}
                        className={cn(
                            BASE_CLASS,
                            'hover:bg-secondary-700/40 hover:text-secondary-100 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none',
                            item.emphasized === true
                                ? 'bg-secondary-700/60 text-secondary-100'
                                : 'text-secondary-400'
                        )}
                    >
                        {item.label}
                    </Link>
                )
            )}
        </nav>
    );
}
