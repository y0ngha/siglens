'use client';

import { useTranslations } from 'next-intl';
import { aiAskUrl } from '@/shared/config/aiHost';
import { localePath } from '@/shared/i18n/locales';
import { useResolvedLocale } from '@/shared/i18n/useResolvedLocale';
import { LINK_ACTION } from '@/shared/lib/buttonStyles';

interface AskAiAboutQueryLinkProps {
    /** 찾지 못한 검색어. 앞뒤 공백은 여기서 뗀다. */
    query: string;
}

/**
 * 검색 결과가 없을 때의 나갈 길(UX.md#UX-4). 친 말을 그대로 질문으로 바꿔 시그렌즈 AI에게 보낸다 — 이름을 잘못 알았거나
 * 목록에 없는 종목도 AI가 무엇인지 알려 줄 수 있다. 새 탭이라 검색하던 화면은 그대로 남는다.
 *
 * `rel`에 `noreferrer`를 넣지 않는다. 도착한 화면은 이 사이트에서 왔을 때만 질문을 바로 보낸다(`aiAskUrl`).
 */
export function AskAiAboutQueryLink({ query }: AskAiAboutQueryLinkProps) {
    const t = useTranslations('features.ticker-search');
    const tUi = useTranslations('shared.ui');
    const locale = useResolvedLocale();
    return (
        <a
            href={aiAskUrl(
                localePath(locale, '/'),
                t('search.askAiQuestion', { query: query.trim() }),
                { sendOnArrival: true }
            )}
            target="_blank"
            rel="nofollow noopener"
            className={LINK_ACTION}
        >
            {t('search.askAi')}
            <span className="sr-only"> {tUi('AskSiglensAiLink.newTab')}</span>
            <span aria-hidden="true">→</span>
        </a>
    );
}
