'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { ChartPriceAlert } from '@/features/mail-alert/ui/ChartPriceAlert';
import type { PriceAlertRecord } from '@/shared/db/types';
import { BUTTON_PRIMARY } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { trackPathClick } from '@/shared/lib/funnel/usageEvents';
import { FunnelPathArea } from '@/shared/ui/FunnelPathArea';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';
import { requestOverallAnalysis } from '@/widgets/overall/utils/overallAnalysisRequest';
import { useChartAlertLevels } from './ChartAlertLevelsContext';

interface ChartAnalysisNextActionsProps {
    /** 대문자 티커. 종합 탭이 저장된 분석이 없을 때 바로 시작할 종목이다. */
    symbol: string;
    /** 종합 탭 경로(`/AAPL/overall`). 종합 탭이 없는 자산이면 `null` — 채움 링크를 그리지 않는다. */
    overallHref: string | null;
    /** 테두리 링크 "AI에게 묻기"(`AskAiInlineLink`). */
    askAiLink: ReactNode;
    /**
     * "이 가격대 알림 받기"를 둘 종목과 시장. 알림을 걸 수 있는 시장(미국·한국 주식)이 아니거나 아직 모르면 `null` —
     * 버튼을 그리지 않는다(코인 포함).
     */
    alert: { symbol: string; market: PriceAlertRecord['market'] } | null;
    /** 분석 끝의 질문 칩 묶음(`AskAiQuestionChips`). 클릭은 `chip_ai`로 센다. */
    questionChips: ReactNode;
}

/**
 * 차트 분석을 다 읽은 뒤의 다음 행동 — 채움 "종합 분석 보기"와 테두리 "AI에게 묻기".
 * 위쪽 카드의 가입 링크는 사용자가 누르지 않았는데 나오는 안내라 테두리이고(`UX.md#UX-3`), 이 화면의 채움 버튼은
 * 늘 "종합 분석 보기" 하나다(`DESIGN.md#DS-20`).
 *
 * 차트 분석을 끝까지 본 사람이 이어서 기대하는 것은 뉴스·수급까지 합친 결론이라 종합 탭이 주 행동이다.
 * 시그렌즈 AI는 새 탭으로 나가는 보조 행동이라 테두리로 둔다. "다시 분석하기"는 이 아래 글자 버튼이다
 * (`AnalysisPanel`의 `endActions` 자리).
 *
 * 그 아래에 테두리 "이 가격대 알림 받기"(카드가 보이는 가격대가 있을 때만, 미국·한국 주식만), 맨 끝에 질문 칩 세 개가 온다.
 * 채움 버튼은 여전히 "종합 분석 보기" 하나다(`UX.md#UX-1`). 알림 패널은 버튼 바로 아래에서 열려 칩을 아래로 밀 뿐 위쪽은
 * 움직이지 않는다.
 *
 * 링크와 버튼 모두 `min-h-11`이라 나타나도 아래 내용이 밀리지 않는다.
 */
export function ChartAnalysisNextActions({
    symbol,
    overallHref,
    askAiLink,
    alert,
    questionChips,
}: ChartAnalysisNextActionsProps) {
    const t = useTranslations('views.symbol');
    // 카드가 가격으로 보여 주는 줄만 — 결과가 없거나 전부 가려져 있으면 비어 있고, 그때는 버튼도 없다.
    const alertLevels = useChartAlertLevels();
    return (
        <div data-chart-next-actions className="flex flex-col gap-2">
            {overallHref !== null && (
                <Link
                    href={overallHref}
                    // 화면에 들어오기만 해도 종합 탭 RSC 페이로드(수 MB, 엣지 캐시 밖)를 받지 않게 한다 —
                    // 탭 레일(`SymbolTabs`)과 같은 이유다.
                    prefetch={false}
                    onClick={event => {
                        trackPathClick('chart_overall', event);
                        // 이 버튼이 곧 분석 요청이다 — 종합 탭에서 시작 버튼을 한 번 더 누르게 하지 않는다.
                        // 새 탭·새 창으로 여는 클릭은 이 탭의 이동이 아니라 요청을 남기지 않는다.
                        if (event.metaKey || event.ctrlKey || event.shiftKey)
                            return;
                        requestOverallAnalysis(symbol);
                    }}
                    className={cn(
                        BUTTON_PRIMARY,
                        'min-h-11 w-full px-4 text-sm'
                    )}
                >
                    {t('SymbolPageClient.overallCta')}
                </Link>
            )}
            {/* 슬롯으로 받은 링크라 `onClick`을 달 수 없어 감싸서 센다. 떠 있는 버튼과 같은 `symbol_ai`다. */}
            <FunnelPathArea path="symbol_ai">{askAiLink}</FunnelPathArea>
            {alert !== null && (
                <ChartPriceAlert
                    symbol={alert.symbol}
                    market={alert.market}
                    levels={alertLevels}
                />
            )}
            {/* 맨 끝에 붙는다 — 알림 패널이 열려도 칩만 아래로 밀리고 위 내용은 움직이지 않는다. */}
            <FunnelPathArea path="chip_ai">{questionChips}</FunnelPathArea>
        </div>
    );
}
