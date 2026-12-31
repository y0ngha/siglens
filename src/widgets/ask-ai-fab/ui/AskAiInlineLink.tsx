import { useTranslations } from 'next-intl';
import { aiAskUrl } from '@/shared/config/aiHost';
import { BUTTON_OUTLINE } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { AiSparkIcon } from '@/shared/ui/AiSparkIcon';
import { askAiSubject } from '../utils/askAiPrefill';

interface AskAiInlineLinkProps {
    /** 질문에 끼울 종목 표시명. */
    name: string;
    /** 이름 뒤 괄호에 싣는 티커(`askAiSubject`). */
    ticker: string;
    /** `aiAskUrl`에 넘길 로케일 접두 경로(`localePath(locale, '/')`). */
    localePrefix: string;
    /**
     * 보고 있는 봉 주기의 표시 라벨(`timeframeLabel`, 예: "1일"). 주면 질문이 그 차트를 묻는 문장
     * ("애플 1일 차트에서 지금 추세와 지지선, 저항선 알려줘")이 되고, 없으면 종목 전체를 묻는 기본 문장이다.
     */
    timeframeLabel?: string;
}

/**
 * 고정 높이(`min-h-11`)라 나타나도 아래 내용이 밀리지 않는다. 폭은 부모를 채운다.
 */
const INLINE_LINK_CLASS_NAME = cn(
    BUTTON_OUTLINE,
    'inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none'
);

/**
 * 차트 탭의 "AI에게 묻기" 링크. AI 분석 영역 맨 아래("종합 분석 보기" 다음)에 본문과 같이 흐르고, 모바일 액션 바
 * (`ChartMobileActionBar`)도 같은 링크를 쓴다.
 *
 * 떠 있는 `AskAiFab`과 같은 문구·같은 `ai.siglens.io/?q=…&ask=1` 대상이다. 누를 때만 열리므로 도착한 AI
 * 화면이 질문을 바로 보낸다(`aiAskUrl`의 `sendOnArrival`). 이 링크가 있는 화면에서는 `globals.css`가 떠 있는
 * 버튼을 숨긴다(`[data-ask-ai-inline]`). 떠 있는 버튼이 액션 바와 분석 본문을 가리지 않게 하려는 것이다.
 *
 * 상호작용 상태가 없는 순수 링크라 `'use client'` 지시어를 두지 않는다. 접근성 이름은 보이는
 * 라벨 + 숨긴 "(새 탭)" 안내로 만든다(`AskAiFab`과 같은 이유).
 */
export function AskAiInlineLink({
    name,
    ticker,
    localePrefix,
    timeframeLabel,
}: AskAiInlineLinkProps) {
    const t = useTranslations('widgets.ask-ai-fab');
    const subject = askAiSubject(name, ticker, values =>
        t('nameWithTicker', values)
    );
    const question =
        timeframeLabel === undefined
            ? t('question', { name: subject })
            : t('chartQuestion', {
                  name: subject,
                  timeframe: timeframeLabel,
              });

    return (
        <a
            href={aiAskUrl(localePrefix, question, { sendOnArrival: true })}
            target="_blank"
            // nofollow: 종목마다 질문이 다른 `ai.siglens.io/?q=…` URL로 크롤 예산이 새지 않게 한다.
            rel="nofollow noopener"
            data-ask-ai-inline
            className={INLINE_LINK_CLASS_NAME}
        >
            <AiSparkIcon />
            <span>{t('label')}</span>
            {/* 공백을 두어 이름이 "…묻기 (새 탭)"으로 띄어 읽히게 한다. */}
            <span className="sr-only"> {t('newTab')}</span>
        </a>
    );
}
