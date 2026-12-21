import { useTranslations } from 'next-intl';
import { isMarketIssuesKrEnabled } from '@/shared/api/marketIssuesEnabled';
import {
    MARKET_SECTION_REGIONS,
    marketSectionLinks,
    marketSectionRegionHref,
    type MarketSectionItemId,
    type NavRegionId,
} from '@/shared/config/assetClassNav';
import { cn } from '@/shared/lib/cn';
import { KeepCurrentTabInView } from '@/shared/ui/KeepCurrentTabInView';
import { TabLinks } from '@/shared/ui/TabLinks';

interface MarketSectionNavProps {
    /** 지금 화면의 항목. 이 항목이 켜지고, 지역 전환은 다른 지역의 같은 항목으로 간다. */
    readonly item: MarketSectionItemId;
    /**
     * 지금 화면의 지역. 없으면(세 지역을 모은 `/news`) 미국 줄을 보이고 지역 전환에는 켜진 지역이 없다.
     */
    readonly region?: NavRegionId;
    /**
     * 지금 화면의 주소. 이 주소와 **정확히 같은** 링크만 `aria-current` 글자가 된다. `/news/stock`처럼 항목 안의 하위 화면은
     * 그 항목이 켜진 링크로 남는다(자기 지역 허브로 가는 길을 잃지 않는다).
     */
    readonly currentPath: string;
    readonly className?: string;
}

/**
 * 시장 화면들(요약, 시황, 주요 이슈, 뉴스, 경제, 공포 탐욕, 시장 기대) 위에 놓이는 한 줄. 왼쪽은 그 지역의 항목, 오른쪽 끝은
 * 지역 전환(미국, 한국, 코인)이다. 지역은 주소가 기억한다: 줄의 모든 링크가 지금 지역을 따르므로 따로 저장하지 않는다.
 * 항목과 주소는 `assetClassNav`의 `marketSectionLinks`가 정한다(그 지역에 없는 항목은 빠진다).
 *
 * 서버 컴포넌트라 크롤러가 모든 앵커를 본다. 모양은 `TabLinks`다(현재 화면은 링크 대신 `aria-current` 글자, `prefetch={false}`).
 * 모바일에서는 지역 전환이 줄 위 한 줄에 서고, 항목 줄은 옆으로 밀리며 지금 화면 항목이 보이게 처음 한 번 밀린다
 * (`KeepCurrentTabInView`). 넓은 화면에서는 한 줄의 양 끝에 놓인다. DOM 순서는 넓은 화면의 순서(항목, 지역)다.
 */
export function MarketSectionNav({
    item,
    region,
    currentPath,
    className,
}: MarketSectionNavProps) {
    const t = useTranslations('shared.ui.MarketSectionNav');
    const krIssues = isMarketIssuesKrEnabled();
    const itemLabels: Record<MarketSectionItemId, string> = {
        summary: t('summary'),
        daily: t('daily'),
        issues: t('issues'),
        news: t('news'),
        economy: t('economy'),
        'fear-greed': t('fearGreed'),
        expectations: t('expectations'),
    };
    const regionLabels: Record<NavRegionId, string> = {
        us: t('regionUs'),
        kr: t('regionKr'),
        crypto: t('regionCrypto'),
    };

    return (
        <div
            className={cn(
                'flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4',
                className
            )}
        >
            <KeepCurrentTabInView>
                <TabLinks
                    ariaLabel={t('label')}
                    className="scroll-fade-x min-w-0 flex-nowrap overflow-x-auto overflow-y-hidden *:shrink-0"
                    items={marketSectionLinks(region ?? 'us', krIssues).map(
                        link => ({
                            key: link.id,
                            href: link.href,
                            label: itemLabels[link.id],
                            current: link.href === currentPath,
                            emphasized: link.id === item,
                        })
                    )}
                />
            </KeepCurrentTabInView>
            <TabLinks
                ariaLabel={t('regionLabel')}
                className="order-first w-fit shrink-0 flex-nowrap self-end sm:order-none sm:self-auto"
                items={MARKET_SECTION_REGIONS.map(target => {
                    const href = marketSectionRegionHref(
                        item,
                        target,
                        krIssues
                    );
                    return {
                        key: target,
                        href,
                        label: regionLabels[target],
                        current: href === currentPath,
                        emphasized: target === region,
                    };
                })}
            />
        </div>
    );
}
