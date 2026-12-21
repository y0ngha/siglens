import { useTranslations } from 'next-intl';
import { aiAskUrl } from '@/shared/config/aiHost';
import { BUTTON_OUTLINE } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';

interface AskSiglensAiLinkProps {
    /**
     * AI에게 보낼 질문 1~3개. 칩은 누를 때만 열리므로 도착한 AI 화면이 그 질문을 바로 보낸다(`aiAskUrl`의
     * `sendOnArrival`). 질문마다 칩 하나다. 화면의 내용으로 만든
     * 문장이라야 하고, 3개를 넘는 질문은 그리지 않는다(고르는 일이 화면의 한 가지를 흐린다).
     */
    readonly questions: readonly string[];
    /** `aiAskUrl`에 넘길 로케일 접두 경로(`localePath(locale, '/')`). */
    readonly localePrefix: string;
}

/** 한 화면에 보이는 질문 수 상한. */
export const ASK_SIGLENS_AI_MAX_QUESTIONS = 3;

const LINK_CLASS_NAME = cn(
    BUTTON_OUTLINE,
    'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 py-2 text-left text-sm font-medium focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none'
);

/**
 * 콘텐츠 화면 아래의 "AI에게 묻기" 질문 칩(시장 글, 이슈, 시장 기대). 이 화면들의 한 가지는 읽는 것이고
 * AI는 다른 서비스(`ai.siglens.io`)로 나가는 보조 출구라 채움이 아니라 테두리다(`UX.md#UX-1`, `UX-2`). 질문은 화면의
 * 내용에 맞춰 미리 채워지고, 눌러서 고르는 칩이라 빈 입력창에서 시작하지 않는다.
 *
 * 질문마다 다른 `?q=` 주소가 날짜 수만큼 생기므로 `nofollow`로 크롤 예산이 새지 않게 한다(`AskAiFabLink`와 같다).
 * 질문이 없으면 아무것도 그리지 않는다.
 */
export function AskSiglensAiLink({
    questions,
    localePrefix,
}: AskSiglensAiLinkProps) {
    const t = useTranslations('shared.ui');
    const shown = [...new Set(questions)].slice(
        0,
        ASK_SIGLENS_AI_MAX_QUESTIONS
    );
    if (shown.length === 0) return null;
    return (
        <div>
            <p className="text-xs font-medium text-secondary-400">
                {t('AskSiglensAiLink.label')}
            </p>
            <ul className="mt-2 flex flex-wrap gap-2">
                {shown.map(question => (
                    <li key={question}>
                        <a
                            href={aiAskUrl(localePrefix, question, {
                                sendOnArrival: true,
                            })}
                            target="_blank"
                            rel="nofollow noopener"
                            className={LINK_CLASS_NAME}
                        >
                            <span>{question}</span>
                            {/* 공백을 두어 이름이 "…질문 (새 탭)"으로 띄어 읽히게 한다. */}
                            <span className="sr-only">
                                {' '}
                                {t('AskSiglensAiLink.newTab')}
                            </span>
                        </a>
                    </li>
                ))}
            </ul>
        </div>
    );
}
