'use client';

import type {
    MarketBriefingResponse,
    MarketSectorData,
} from '@y0ngha/siglens-core';
import { useTranslations } from 'next-intl';
/**
 * 시장 요약 패널 — 지수·섹터 그룹 카드와 AI 브리핑, 데이터 조회 실패 안내를 조립한다.
 */
import { useState, type ReactNode } from 'react';
import type { ClientDashboardScope } from '@/shared/config/dashboardScope';
import { useIsClosedSessionDate } from '@/shared/hooks/useIsClosedSessionDate';
import { cn } from '@/shared/lib/cn';
import { firstSentence } from '@/shared/lib/firstSentence';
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
    /**
     * 마감 뒤 구간에 AI 브리핑 자리에 대신 놓을 그 세션의 마감 글 카드. 서버가 만든 노드를 받고, 놓을지는
     * **클라이언트 시계**로 정한다 — 이 페이지는 ISR이라 서버 판정은 마감·개장 경계에 굳는다. 서버 렌더·하이드레이션은
     * 브리핑을 그리고 마운트 뒤 맞춘다.
     */
    closeArticle?: {
        /**
         * 글 슬러그와 같은 세션 날짜(ET `YYYY-MM-DD`). `null`이면 자리를 바꾸지 않고 늘 브리핑 아래에 둔다 — 한국 화면은
         * 마감 구간 판정이 미국 장 시계라 쓰지 않는다.
         */
        sessionDate: string | null;
        /** 서버가 한 번만 만든 카드 노드. 장중에는 브리핑 아래, 마감 구간에는 브리핑 자리에 놓인다. */
        card: ReactNode;
        /**
         * 페이지가 재생성될 때(서버)의 "마감 구간인가". 서버 렌더·하이드레이션이 이 값으로 그려 하이드레이션이
         * 일치하고, 캐시가 경계를 넘긴 경우에만 마운트 뒤 한 번 바뀐다.
         */
        initialClosed: boolean;
    };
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
    closeArticle,
}: MarketSummaryPanelProps) {
    const t = useTranslations('widgets.dashboard');
    const [noticeDismissed, setNoticeDismissed] = useState(false);
    const { isPending, isTotalFailure, sectorMap, indices, hasMissingQuotes } =
        useMarketSummary(scope.id);
    const closedWithArticle = useIsClosedSessionDate(
        closeArticle?.sessionDate ?? '',
        closeArticle?.initialClosed
    );
    const showArticleInPlace = closeArticle !== undefined && closedWithArticle;
    // 글 카드가 브리핑 자리에 올라와 있으면 결과를 볼 사람이 없다 — LLM 요청을 보내지 않는다.
    const { input: briefing } = useMarketBriefing(scope.id, peekSeed, {
        enabled: !showArticleInPlace,
    });
    const headingKey = panelHeadingKey(scope.id);
    // 브리핑의 "상승 섹터·하락 섹터" 줄이 실제 등락과 어긋나지 않게 섹터 카드와 같은 시세를 넘긴다.
    // 조회에 실패한 섹터(가격 0, 등락률 0)는 넣지 않는다 — 보합으로 읽히면 라벨이 "덜 오른·덜 내린"으로 바뀐다.
    const sectorChanges = sectorChangesOf(sectorMap.values());
    const heading = headingKey ? t(headingKey) : scope.marketLabel;

    // 오늘 시장을 한 문장으로 먼저 말한다 — 서버가 읽어 온 저장된 브리핑의 첫 문장이다. 스트림으로 늦게 온 결과로는
    // 바꾸거나 새로 넣지 않는다(숫자 카드를 읽는 중에 화면이 밀린다). 없는 날은 자리도 없다.
    const lead = firstSentence(peekSeed?.summary ?? '');

    if (isPending) return <MarketSummaryPanelSkeleton scope={scope} />;

    const showNotice = !noticeDismissed && (isTotalFailure || hasMissingQuotes);
    const dismissNotice = () => setNoticeDismissed(true);

    if (isTotalFailure) {
        // 페이지 위 구역 칩(지수·브리핑)이 가리키는 앵커는 어느 분기에서도 남긴다 — 빈 자리라도 칩이 죽은
        // 링크가 되지 않게 한다. 장 마감 글 카드는 시세와 상관없으므로 시세가 전부 실패해도 브리핑 자리에 둔다.
        if (!showNotice) {
            return (
                <div id={MARKET_SECTION_IDS.indices} className="scroll-mt-20">
                    <div
                        id={MARKET_SECTION_IDS.briefing}
                        className="scroll-mt-20"
                    >
                        {closeArticle?.card}
                    </div>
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
                <div id={MARKET_SECTION_IDS.briefing} className="scroll-mt-20">
                    {closeArticle !== undefined && (
                        <div className="mt-6">{closeArticle.card}</div>
                    )}
                </div>
            </section>
        );
    }

    return (
        <section
            id={MARKET_SECTION_IDS.indices}
            aria-label={heading}
            className="page-container scroll-mt-20 py-10"
        >
            {lead !== '' && (
                <p
                    data-market-lead=""
                    className="mb-6 text-lg leading-7 font-semibold text-pretty break-keep text-secondary-50"
                >
                    {lead}
                </p>
            )}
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
                    {showArticleInPlace ? (
                        closeArticle.card
                    ) : (
                        <>
                            {/* 구역 칩 "브리핑"이 닿는 자리라 제목을 둔다 — 칩으로 내려온 사람이 무엇에 닿았는지 알 수 있게. */}
                            <h3 className={cn('mb-3', HEADING_SUBSECTION)}>
                                {t('MarketSummaryPanel.briefingHeading')}
                            </h3>
                            <BriefingRegion
                                input={briefing}
                                scope={scope}
                                sectorChanges={sectorChanges}
                            />
                            {/* 장중에도 글로 가는 입구는 둔다. 같은 노드를 한 곳에서만 그려 id가 겹치지 않는다. */}
                            {closeArticle !== undefined && (
                                <div className="mt-6">{closeArticle.card}</div>
                            )}
                        </>
                    )}
                </div>
            </div>
        </section>
    );
}
