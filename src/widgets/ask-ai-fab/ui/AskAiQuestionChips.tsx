import { useTranslations } from 'next-intl';
import { aiAskUrl } from '@/shared/config/aiHost';
import { BUTTON_CHIP } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { askAiSubject } from '../utils/askAiPrefill';

interface AskAiQuestionChipsProps {
    /** 질문에 끼울 종목 표시명. */
    name: string;
    /** 이름 뒤 괄호에 싣는 티커(`askAiSubject`). */
    ticker: string;
    /** `aiAskUrl`에 넘길 로케일 접두 경로(`localePath(locale, '/')`). */
    localePrefix: string;
}

/**
 * 칩은 한 줄에 하나씩 폭을 채운다. 질문이 길어 줄이 바뀌므로 높이는 `min-h-11`이고 글자는 접는다(`BUTTON_CHIP`의
 * `whitespace-nowrap`·`h-9`를 덮는다). 누를 높이는 `TOUCH_TARGET_44`가 44px로 지킨다.
 */
const CHIP_CLASS_NAME = cn(
    BUTTON_CHIP,
    'h-auto min-h-11 w-full justify-start py-2 text-left whitespace-normal'
);

/**
 * 종목 화면 분석 끝의 질문 칩 세 개. 누르면 시그렌즈 AI가 새 탭에서 열려 그 질문을 바로 보낸다(`aiAskUrl`의
 * `sendOnArrival` — AI 쪽이 메인 사이트에서 방금 누른 이동일 때만 보낸다). 사고팔기를 묻는 질문은 넣지 않는다.
 * 클릭 집계는 감싸는 쪽이 한다(`FunnelPathArea path="chip_ai"`).
 *
 * 링크는 종목마다 질문이 다른 `ai.siglens.io/?q=…`이라 `nofollow`다(크롤 예산이 새지 않게, `AskAiInlineLink`와 같다).
 * 상호작용 상태가 없는 순수 링크라 `'use client'`를 두지 않는다.
 */
export function AskAiQuestionChips({
    name,
    ticker,
    localePrefix,
}: AskAiQuestionChipsProps) {
    const t = useTranslations('widgets.ask-ai-fab');
    const subject = askAiSubject(name, ticker, values =>
        t('nameWithTicker', values)
    );
    const questions = [
        t('chipSupportBreak', { name: subject }),
        t('chipNews', { name: subject }),
        t('chipPeers', { name: subject }),
    ];
    return (
        <div
            role="group"
            aria-label={t('chipGroupLabel')}
            data-ask-ai-chips
            className="flex flex-col gap-2"
        >
            <p aria-hidden className="text-xs text-secondary-400">
                {t('chipGroupLabel')}
            </p>
            {questions.map(question => (
                <a
                    key={question}
                    href={aiAskUrl(localePrefix, question, {
                        sendOnArrival: true,
                    })}
                    target="_blank"
                    rel="nofollow noopener"
                    className={CHIP_CLASS_NAME}
                >
                    {question}
                    <span className="sr-only"> {t('newTab')}</span>
                </a>
            ))}
        </div>
    );
}
