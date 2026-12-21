import { useTranslations } from 'next-intl';
import { TabLinks } from '@/shared/ui/TabLinks';

/** 내 종목 화면의 두 탭. 주소는 탭마다 그대로다(관심 `/watchlist`, 보유 `/portfolio`). */
export type MyStocksTab = 'watchlist' | 'holdings';

interface MyStocksHeaderProps {
    /** 지금 화면의 탭 — 링크 대신 `aria-current="page"` 글자가 된다. */
    readonly current: MyStocksTab;
    /** 제목 아래 한 줄 안내. 탭마다 다른 문구를 호출부(라우트)가 푼다. */
    readonly subtitle: string;
}

/**
 * `/watchlist`와 `/portfolio`가 함께 쓰는 머리: 제목 "내 종목", 탭(관심 | 보유), 탭 안내 한 줄.
 *
 * 두 화면이 각자 제목과 교차 링크("내 포트폴리오 보기", "관심종목 보기")를 갖고 있으면 한 주제가 두 화면으로
 * 나뉜 것처럼 읽힌다(UX.md#UX-6). 같은 머리를 두면 사용자는 한 화면의 두 탭으로 본다. 주소는 바꾸지 않는다.
 * 탭 모양은 `TabLinks`가 그리고(현재 탭은 링크가 아닌 글자, 나머지는 `prefetch={false}`), 서버 컴포넌트다.
 */
export function MyStocksHeader({ current, subtitle }: MyStocksHeaderProps) {
    const t = useTranslations('widgets.my-stocks');
    return (
        <header className="space-y-3">
            <h1 className="text-2xl font-semibold text-secondary-50">
                {t('title')}
            </h1>
            <TabLinks
                ariaLabel={t('tabsLabel')}
                className="w-fit"
                items={[
                    {
                        key: 'watchlist',
                        href: '/watchlist',
                        label: t('tabWatchlist'),
                        current: current === 'watchlist',
                    },
                    {
                        key: 'holdings',
                        href: '/portfolio',
                        label: t('tabHoldings'),
                        current: current === 'holdings',
                    },
                ]}
            />
            <p className="text-sm text-secondary-400">{subtitle}</p>
        </header>
    );
}
