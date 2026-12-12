import {
    MARKET_ARTICLE_MARKET_VALUES,
    type MarketArticleMarketValue,
} from '@/shared/db/constants';
import { cn } from '@/shared/lib/cn';
import { TabLinks } from '@/shared/ui/TabLinks';

interface MarketTabsProps {
    /** 지금 화면의 시장. 이 탭이 `aria-current` 글자가 된다. */
    readonly active: MarketArticleMarketValue;
    /** 시장별 목적지. 탭은 클라이언트 상태가 아니라 주소라서 공유·크롤이 된다. */
    readonly hrefs: Readonly<Record<MarketArticleMarketValue, string>>;
    /** 호출부가 화면 언어로 푼 문구. 이 컴포넌트는 번역을 읽지 않는다(글 목록 영역이 `lang="ko"`라 호출부가 같은 언어로 맞춘다). */
    readonly labels: {
        readonly nav: string;
        readonly us: string;
        readonly kr: string;
    };
    readonly className?: string;
}

/**
 * 시황·이슈 허브 상단의 시장 전환 탭(미국 | 한국). 기본은 미국이다.
 *
 * `RegionTabs`와 같은 모양(`TabLinks`)이지만 지역 목록이 내비 설정(`assetClassNav`)이 아니라 호출부가 준 주소다 — 허브마다 미국·한국
 * 주소가 다르고(`/market/daily/us`, `/market/issues`) 암호화폐 탭이 없다. 활성 탭은 링크가 아닌 `<span aria-current="page">`라
 * 크롤러가 두 시장 모두 앵커로 본다.
 */
export function MarketTabs({
    active,
    hrefs,
    labels,
    className,
}: MarketTabsProps) {
    return (
        <TabLinks
            ariaLabel={labels.nav}
            className={cn('w-fit', className)}
            items={MARKET_ARTICLE_MARKET_VALUES.map(market => ({
                key: market,
                href: hrefs[market],
                label: labels[market],
                current: market === active,
            }))}
        />
    );
}
