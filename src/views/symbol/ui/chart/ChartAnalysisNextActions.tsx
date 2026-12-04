import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { BUTTON_PRIMARY } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';

interface ChartAnalysisNextActionsProps {
    /** 종합 탭 경로(`/AAPL/overall`). 종합 탭이 없는 자산이면 `null` — 채움 링크를 그리지 않는다. */
    overallHref: string | null;
    /** 테두리 링크 "시그렌즈 AI에게 물어보기"(`AskAiInlineLink`). */
    askAiLink: ReactNode;
}

/**
 * 차트 분석을 다 읽은 뒤의 다음 행동 — 채움 "종합 분석 보기"와 테두리 "시그렌즈 AI에게 물어보기".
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
    return (
        <div data-chart-next-actions className="flex flex-col gap-2">
            {overallHref !== null && (
                <Link
                    href={overallHref}
                    // 화면에 들어오기만 해도 종합 탭 RSC 페이로드(수 MB, 엣지 캐시 밖)를 받지 않게 한다 —
                    // 탭 레일(`SymbolTabs`)과 같은 이유다.
                    prefetch={false}
                    className={cn(
                        BUTTON_PRIMARY,
                        'min-h-11 w-full px-4 text-sm'
                    )}
                >
                    {t('SymbolPageClient.overallCta')}
                </Link>
            )}
            {askAiLink}
        </div>
    );
}
