import type {
    InvestorFlowsScorecard,
    InvestorFlowsSnapshot,
} from '@y0ngha/siglens-core';
/**
 * 한국 종목 수급 탭 본문 조립.
 */
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import type {
    InvestorFlowsPipelineReadiness,
    KrDisclosureCompany,
} from '@/entities/investor-flows/model';
import { KrAsOfNotice } from './sections/KrAsOfNotice';
import { KrInsiderSection } from './sections/KrInsiderSection';
import { KrMajorHoldersSection } from './sections/KrMajorHoldersSection';
import { KrTradingPlansSection } from './sections/KrTradingPlansSection';
import { ScorecardCard } from './sections/ScorecardCard';
import {
    buildKrCollectingView,
    KR_SCORECARD_AXES,
} from './utils/krDisclosures';

interface KrInvestorFlowsContentProps {
    /** 점수 카드 바로 아래에 놓는 AI 해석. */
    readonly interpretation: ReactNode;
    readonly snapshot: InvestorFlowsSnapshot;
    readonly scorecard: InvestorFlowsScorecard;
    /** 수집 파이프라인 준비 상태 — 한국은 `dart` 갈래만 본다(13F·FINRA 수집 중이 여기 뜨지 않는다). */
    readonly readiness: InvestorFlowsPipelineReadiness;
    /** DART 회사 매핑. 우선주면 보통주와 같은 공시라는 안내를 낸다. */
    readonly krCompany: KrDisclosureCompany | null;
}

/**
 * 한국 종목 수급 탭 본문(서버 렌더): 점수 카드(대량보유·임원 두 축) → 기준 시점·출처 → 대량보유(5%) → 임원·주요주주 → 거래계획.
 * AI 해석(`interpretation`)은 점수 카드 바로 아래다. 미국 전용 원천(13F·FINRA·SEC)은 한국에 없어 그 섹션을 그리지
 * 않고, 점수 카드가 "제공하지 않음"을 밝힌다. 순수 렌더라 데이터 fetch는 페이지가 한다.
 */
export function KrInvestorFlowsContent({
    interpretation,
    snapshot,
    scorecard,
    readiness,
    krCompany,
}: KrInvestorFlowsContentProps) {
    const t = useTranslations('widgets.investor-flows');
    const kr = snapshot.kr ?? {
        majorHolders: [],
        insiders: [],
        tradingPlans: [],
    };
    const { collecting, collectingAxes } = buildKrCollectingView(
        readiness,
        snapshot
    );
    return (
        <>
            <ScorecardCard
                scorecard={scorecard}
                axes={KR_SCORECARD_AXES}
                collectingAxes={collectingAxes}
                note={t('kr.scorecardNote')}
            />
            {interpretation}
            <KrAsOfNotice
                freshness={scorecard.freshness}
                snapshotAsOf={snapshot.asOf}
                collecting={collecting}
                commonShareCorpName={
                    krCompany?.viaCommonShare === true
                        ? krCompany.corpName
                        : null
                }
            />
            <KrMajorHoldersSection
                reports={kr.majorHolders}
                collecting={collecting}
            />
            <KrInsiderSection reports={kr.insiders} collecting={collecting} />
            <KrTradingPlansSection
                plans={kr.tradingPlans}
                collecting={collecting}
            />
        </>
    );
}
