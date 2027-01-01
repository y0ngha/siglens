'use client';

import { useTranslations } from 'next-intl';
import type { TabKey } from '@/shared/config/marketProfile/types';
import { BUTTON_CHIP, BUTTON_CHIP_SELECTED } from '@/shared/lib/buttonStyles';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';
import { useSymbolRailLabels } from '../hooks/useSymbolRailLabels';
import { useSymbolTabLabels } from '../hooks/useSymbolTabLabels';
import { railEntryOf } from '../utils/symbolTabsConfig';

interface SymbolTabGroupChipsProps {
    /** 티커. 안에서 대문자로 바꾼다. */
    symbol: string;
    /** 이 페이지의 탭. 그 칩이 `aria-current` 글자가 된다. */
    current: TabKey;
    /** 이 종목에서 보이는 탭(`symbolTabKeys`) — 탭 줄과 같은 목록이어야 칩과 줄이 같은 구성원을 말한다. */
    tabKeys: readonly TabKey[];
}

/**
 * 탭 줄의 묶음 칸(기업·수급) 안에서 구성원 페이지를 오가는 칩 줄. 페이지 제목 바로 아래에 둔다.
 *
 * 구성원이 하나뿐인 묶음(한국 종목의 수급, 미국 ETF의 기업)이면 아무것도 그리지 않는다 — 고를 것이 없는 칩 하나는
 * 누를 이유가 없는 컨트롤이다. 지금 페이지 칩은 링크가 아닌 `<span aria-current="page">`다(`TabLinks`와 같은 이유:
 * 자기 자신으로 가는 링크는 죽은 앵커다). 다른 칩은 탭 링크와 같이 `prefetch={false}`다.
 *
 * 수급 칸 안의 수급 칩은 "투자자 수급"이다. 칸 이름도 "수급"이라 같은 글자면 칩이 칸 전체를 가리키는 것처럼 읽힌다.
 */
export function SymbolTabGroupChips({
    symbol,
    current,
    tabKeys,
}: SymbolTabGroupChipsProps) {
    const t = useTranslations('shared.symbolTab');
    const tabLabels = useSymbolTabLabels();
    // 펀드의 기업 칸은 구성원이 펀더멘털 하나라 아래에서 아무것도 그리지 않는다. 칩 줄에 기업 칸이 나오면 늘 회사다.
    const railLabels = useSymbolRailLabels('stock');

    const entry = railEntryOf(tabKeys, current);
    if (entry === undefined || entry.tabs.length < 2) return null;

    const upper = symbol.toUpperCase();
    const flowsChipLabel = t('flowsChip');

    return (
        <nav
            aria-label={railLabels[entry.key]}
            className="flex flex-wrap items-center gap-2"
        >
            {entry.tabs.map(tab => {
                const label =
                    tab.key === 'flows' ? flowsChipLabel : tabLabels[tab.key];
                return tab.key === current ? (
                    <span
                        key={tab.key}
                        aria-current="page"
                        className={BUTTON_CHIP_SELECTED}
                    >
                        {label}
                    </span>
                ) : (
                    <Link
                        key={tab.key}
                        href={tab.hrefBuilder(upper)}
                        prefetch={false}
                        className={BUTTON_CHIP}
                    >
                        {label}
                    </Link>
                );
            })}
        </nav>
    );
}
