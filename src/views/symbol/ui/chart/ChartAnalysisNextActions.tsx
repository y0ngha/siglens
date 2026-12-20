'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { BUTTON_OUTLINE, BUTTON_PRIMARY } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { trackPathClick } from '@/shared/lib/funnel/usageEvents';
import { FunnelPathArea } from '@/shared/ui/FunnelPathArea';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';
import { useChartSignupCtaShown } from './chartSignupCtaContext';

interface ChartAnalysisNextActionsProps {
    /** 종합 탭 경로(`/AAPL/overall`). 종합 탭이 없는 자산이면 `null` — 채움 링크를 그리지 않는다. */
    overallHref: string | null;
    /** 테두리 링크 "시그렌즈 AI에게 물어보기"(`AskAiInlineLink`). */
    askAiLink: ReactNode;
}

/**
 * 차트 분석을 다 읽은 뒤의 다음 행동 — "종합 분석 보기"(위쪽 카드에 채움 가입 버튼이 있으면 테두리, 없으면 채움)와
 * 테두리 "시그렌즈 AI에게 물어보기".
 *
 * 차트 분석을 끝까지 본 사람이 이어서 기대하는 것은 뉴스·수급까지 합친 결론이라 종합 탭이 주 행동이다.
 * 시그렌즈 AI는 새 탭으로 나가는 보조 행동이라 테두리로 둔다. "다시 분석하기"는 이 아래 글자 버튼이다
 * (`AnalysisPanel`의 `endActions` 자리).
 *
 * 두 링크 모두 `min-h-11`이라 나타나도 아래 내용이 밀리지 않는다.
 */
export function ChartAnalysisNextActions({
    overallHref,
    askAiLink,
}: ChartAnalysisNextActionsProps) {
    const t = useTranslations('views.symbol');
    // 위쪽 카드가 잠금 안내와 채움 가입 버튼을 보이는 동안에는 테두리다. 비회원이라도 오늘의 무료 공개로 가격이
    // 열린 결과면 카드에 가입 버튼이 없으므로 채움으로 남는다.
    const primary = !useChartSignupCtaShown();
    return (
        <div data-chart-next-actions className="flex flex-col gap-2">
            {overallHref !== null && (
                <Link
                    href={overallHref}
                    // 화면에 들어오기만 해도 종합 탭 RSC 페이로드(수 MB, 엣지 캐시 밖)를 받지 않게 한다 —
                    // 탭 레일(`SymbolTabs`)과 같은 이유다.
                    prefetch={false}
                    onClick={event => trackPathClick('chart_overall', event)}
                    className={cn(
                        primary ? BUTTON_PRIMARY : BUTTON_OUTLINE,
                        'min-h-11 w-full px-4 text-sm'
                    )}
                >
                    {t('SymbolPageClient.overallCta')}
                </Link>
            )}
            {/* 슬롯으로 받은 링크라 `onClick`을 달 수 없어 감싸서 센다. 떠 있는 버튼과 같은 `symbol_ai`다. */}
            <FunnelPathArea path="symbol_ai">{askAiLink}</FunnelPathArea>
        </div>
    );
}
