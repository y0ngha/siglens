import { isKrDisclosureCollecting } from '@/entities/investor-flows/lib/investorFlowsReadiness';
import type { InvestorFlowsScorecardResult } from '@/entities/investor-flows/server/getInvestorFlowsScorecard';
import { AdSlot } from '@/features/ad-slot/ui/AdSlot';
import { InvestorFlowsContent } from '@/widgets/investor-flows/InvestorFlowsContent';
import { InvestorFlowsEmpty } from '@/widgets/investor-flows/InvestorFlowsEmpty';
import { InvestorFlowsSummary } from '@/widgets/investor-flows/InvestorFlowsSummary';
import { KrInvestorFlowsContent } from '@/widgets/investor-flows/KrInvestorFlowsContent';

interface FlowsTabBodyProps {
    /** degrade가 아닌 수급 조회 결과(`getInvestorFlowsScorecard`). */
    readonly flows: InvestorFlowsScorecardResult;
    /** 대문자 티커. */
    readonly symbol: string;
    /** 한국 상장 종목 — DART 지분공시 레이아웃을 쓴다. */
    readonly krListing: boolean;
}

/**
 * 수급 탭 본문 — 데이터 없음(빈 상태) / 한국 레이아웃 / 미국 레이아웃 중 하나. 데이터가 없는 종목은
 * AI를 부르지 않는다.
 *
 * 두 시장 모두 점수 카드 → AI 해석 한 문장(근거는 접어 둔다) → 기준 시점·출처 → 표 순이다. 수급 탭에 온 사람이 먼저
 * 알고 싶은 것은 점수이고, AI 해석은 그 점수의 뜻이다. 점수는 서버가 그려 바로 보이고, 늦게 오는 해석은 그 아래에서 자란다.
 *
 * 광고는 점수 카드 다음, AI 해석 앞이다. AI 해석은 상태(대기, 진행, 결과, 오류)에 따라 높이가 바뀌어, 그 아래에 두면
 * 해석의 버튼을 누르려던 손가락 밑으로 광고가 밀려든다. 데이터가 없는 화면에는 넣지 않는다.
 *
 * 한국은 DART 백필 상태만 본다 — 13F·FINRA가 수집 중이어도 "수집 중"이 뜨지 않는다.
 */
export function FlowsTabBody({ flows, symbol, krListing }: FlowsTabBodyProps) {
    const {
        snapshot,
        scorecard,
        finraEnabled,
        regShoEnabled,
        readiness,
        krCompany,
    } = flows;
    if (snapshot === null || scorecard === null) {
        return krListing ? (
            <InvestorFlowsEmpty
                market="kr"
                collecting={isKrDisclosureCollecting(readiness, null)}
            />
        ) : (
            <InvestorFlowsEmpty
                collecting={readiness.institutional === 'collecting'}
                shortCollecting={
                    finraEnabled && readiness.short === 'collecting'
                }
            />
        );
    }
    const interpretation = (
        <>
            <AdSlot placement="symbol-content" />
            <InvestorFlowsSummary symbol={symbol} />
        </>
    );
    if (krListing) {
        return (
            <KrInvestorFlowsContent
                interpretation={interpretation}
                snapshot={snapshot}
                scorecard={scorecard}
                readiness={readiness}
                krCompany={krCompany}
            />
        );
    }
    return (
        <InvestorFlowsContent
            interpretation={interpretation}
            snapshot={snapshot}
            scorecard={scorecard}
            finraEnabled={finraEnabled}
            regShoEnabled={regShoEnabled}
            readiness={readiness}
        />
    );
}
