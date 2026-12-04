'use client';

import type {
    MarketBriefingResponse,
    MarketSectorData,
} from '@y0ngha/siglens-core';
import { useTranslations } from 'next-intl';
/**
 * 시장 요약 패널 — 지수·섹터 그룹 카드와 AI 브리핑, 데이터 조회 실패 안내를 조립한다.
 */
import { useState } from 'react';
import type { ClientDashboardScope } from '@/shared/config/dashboardScope';
import { cn } from '@/shared/lib/cn';
import {
    HEADING_SECTION,
    HEADING_SUBSECTION,
} from '@/shared/lib/typographyStyles';
import { BriefingRegion } from './BriefingRegion';
import { useMarketBriefing } from './hooks/useMarketBriefing';
import { useMarketSummary } from './hooks/useMarketSummary';
import { MarketSummaryPanelSkeleton } from './MarketSummaryPanelSkeleton';
import { IndexGrid } from './ui/market-summary/IndexGrid';
import { MarketDataErrorNotice } from './ui/market-summary/MarketDataErrorNotice';
import { SectorGroupSection } from './ui/market-summary/SectorGroupSection';
import { sectorChangesOf } from './utils/briefingSectors';
import { panelHeadingKey } from './utils/marketLabelKeys';
import { MARKET_SECTION_IDS } from './utils/marketSectionIds';

interface MarketSummaryPanelProps {
    /** 어느 시장인가. 시세·브리핑 조회와 섹터 묶음, 섹션 제목이 전부 여기서 갈린다. */
    scope: ClientDashboardScope;
    peekSeed?: MarketBriefingResponse | null;
}

/**
 * 시세 조회가 끝나기 전에는 스켈레톤을, 요약이 아예 없으면 안내만(닫으면 빈 화면) 그린다.
 *
 * 라이브 영역(`aria-live="polite"`)은 지수·섹터 카드 갱신 낭독용으로 카드 그리드에만 둔다.
 * `role="alert"`(assertive)인 데이터 안내와 브리핑 영역(오류 카드 `role="alert"`, 로딩 카드
 * `role="status"`)을 그 안에 중첩하면 라이브리전이 경쟁하므로, 모두 polite 영역 밖에 렌더한다.
 */
export function MarketSummaryPanel({
    scope,
    peekSeed,
}: MarketSummaryPanelProps) {
    const t = useTranslations('widgets.dashboard');
    const [noticeDismissed, setNoticeDismissed] = useState(false);
    const { isPending, isTotalFailure, sectorMap, indices, hasMissingQuotes } =
        useMarketSummary(scope.id);
    const { input: briefing } = useMarketBriefing(scope.id, peekSeed);
    const headingKey = panelHeadingKey(scope.id);
    // 브리핑의 "상승 섹터·하락 섹터" 줄이 실제 등락과 어긋나지 않게 섹터 카드와 같은 시세를 넘긴다.
    // 조회에 실패한 섹터(가격 0, 등락률 0)는 넣지 않는다 — 보합으로 읽히면 라벨이 "덜 오른·덜 내린"으로 바뀐다.
    const sectorChanges = sectorChangesOf(sectorMap.values());
    const heading = headingKey ? t(headingKey) : scope.marketLabel;

    if (isPending) return <MarketSummaryPanelSkeleton scope={scope} />;

    const showNotice = !noticeDismissed && (isTotalFailure || hasMissingQuotes);
    const dismissNotice = () => setNoticeDismissed(true);

    if (isTotalFailure) {
        // 페이지 위 구역 칩(지수·브리핑)이 가리키는 앵커는 어느 분기에서도 남긴다 — 빈 자리라도 칩이 죽은
        // 링크가 되지 않게 한다.
        if (!showNotice) {
            return (
                <div id={MARKET_SECTION_IDS.indices} className="scroll-mt-20">
                    <span
                        id={MARKET_SECTION_IDS.briefing}
                        className="block scroll-mt-20"
                    />
                </div>
            );
        }
        return (
            <section
                id={MARKET_SECTION_IDS.indices}
                aria-label={heading}
                className="page-container scroll-mt-20 py-10"
            >
                <MarketDataErrorNotice
                    scopeId={scope.id}
                    variant="total"
                    onClose={dismissNotice}
                />
                <span
                    id={MARKET_SECTION_IDS.briefing}
                    className="block scroll-mt-20"
                />
            </section>
        );
    }

    return (
        <section
            id={MARKET_SECTION_IDS.indices}
            aria-label={heading}
            className="page-container scroll-mt-20 py-10"
        >
            <h2 className={cn('mb-6', HEADING_SECTION)}>{heading}</h2>
            {showNotice && (
                <MarketDataErrorNotice
                    scopeId={scope.id}
                    variant="partial"
                    onClose={dismissNotice}
                    className="mb-6"
                />
            )}
            <div className="flex flex-col gap-6">
                <div className="flex flex-col gap-6" aria-live="polite">
                    <IndexGrid indices={indices} scope={scope} />
                    {/* 섹터 ETF — 그룹별 내부 링크 포함 (SEO) */}
                    <div className="flex flex-col gap-3">
                        {scope.sectorGroups.map(group => (
                            <SectorGroupSection
                                key={group.label}
                                label={group.label}
                                sectors={group.symbols
                                    .map(symbol => sectorMap.get(symbol))
                                    .filter(
                                        (sector): sector is MarketSectorData =>
                                            sector !== undefined
                                    )}
                                scope={scope}
                            />
                        ))}
                    </div>
                </div>
                <div id={MARKET_SECTION_IDS.briefing} className="scroll-mt-20">
                    {/* 구역 칩 "브리핑"이 닿는 자리라 제목을 둔다 — 칩으로 내려온 사람이 무엇에 닿았는지 알 수 있게. */}
                    <h3 className={cn('mb-3', HEADING_SUBSECTION)}>
                        {t('MarketSummaryPanel.briefingHeading')}
                    </h3>
                    <BriefingRegion
                        input={briefing}
                        scope={scope}
                        sectorChanges={sectorChanges}
                    />
                </div>
            </div>
        </section>
    );
}
