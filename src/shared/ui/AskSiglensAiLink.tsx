import { useTranslations } from 'next-intl';
import { aiAskUrl } from '@/shared/config/aiHost';
import { BUTTON_OUTLINE } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';

interface AskSiglensAiLinkProps {
    /** 입력창에 미리 채울 질문(자동 전송되지 않는다 — `aiAskUrl` 계약). */
    readonly question: string;
    /** `aiAskUrl`에 넘길 로케일 접두 경로(`localePath(locale, '/')`). */
    readonly localePrefix: string;
}

const LINK_CLASS_NAME = cn(
    BUTTON_OUTLINE,
    'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none'
);

/**
 * 콘텐츠 화면 아래의 "시그렌즈 AI에게 물어보기" 테두리 버튼(시장 글, 시장 기대). 이 화면들의 한 가지는 읽는 것이고
 * AI는 다른 서비스(`ai.siglens.io`)로 나가는 보조 출구라 채움이 아니다(`UX.md#UX-1`, `UX-2`). 질문은 화면의 내용에 맞춰
 * 미리 채워진다.
 *
 * 질문마다 다른 `?q=` 주소가 날짜 수만큼 생기므로 `nofollow`로 크롤 예산이 새지 않게 한다(`AskAiFabLink`와 같다).
 */
export function AskSiglensAiLink({
    question,
    localePrefix,
}: AskSiglensAiLinkProps) {
    const t = useTranslations('shared.ui');
    return (
        <a
            href={aiAskUrl(localePrefix, question)}
            target="_blank"
            rel="nofollow noopener"
            className={LINK_CLASS_NAME}
        >
            <span>{t('AskSiglensAiLink.label')}</span>
            {/* 공백을 두어 이름이 "…물어보기 (새 탭)"으로 띄어 읽히게 한다. */}
            <span className="sr-only"> {t('AskSiglensAiLink.newTab')}</span>
        </a>
    );
}
