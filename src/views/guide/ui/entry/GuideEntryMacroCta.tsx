import { LINK_ACTION } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { SURFACE_CARD } from '@/shared/lib/surfaceStyles';
import { HEADING_SECTION } from '@/shared/lib/typographyStyles';
import { LocaleLink } from '@/shared/ui/LocaleLink';

const CTA_HEADING_ID = 'guide-cta-heading';

interface GuideEntryMacroCtaProps {
    readonly heading: string;
    readonly body: string;
    readonly expectationsLabel: string;
    readonly economyLabel: string;
}

/**
 * 시장 용어 해설(`macro`) 항목의 출구. 읽은 용어가 다음에 어떤 발표와 시장 기대로 이어지는지 보는 화면으로 보낸다.
 * 종목 검색 패널(`GuideEntryCta`)은 차트 가이드의 출구라 여기서는 쓰지 않는다. 읽는 글의 끝이라 채움 버튼 없이
 * 글자 링크만 둔다(`UX.md#UX-2`). 제목 id는 `GuideEntryCta`와 같아 한 페이지에 둘 중 하나만 놓는다.
 */
export function GuideEntryMacroCta({
    heading,
    body,
    expectationsLabel,
    economyLabel,
}: GuideEntryMacroCtaProps) {
    return (
        <section
            aria-labelledby={CTA_HEADING_ID}
            className={cn(SURFACE_CARD, 'mt-14 p-6')}
        >
            <h2 id={CTA_HEADING_ID} className={HEADING_SECTION}>
                {heading}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-secondary-400">
                {body}
            </p>
            <p className="mt-3 flex flex-wrap gap-x-6">
                <LocaleLink
                    href="/market/expectations"
                    prefetch={false}
                    className={LINK_ACTION}
                >
                    {expectationsLabel} <span aria-hidden="true">→</span>
                </LocaleLink>
                <LocaleLink
                    href="/economy"
                    prefetch={false}
                    className={LINK_ACTION}
                >
                    {economyLabel} <span aria-hidden="true">→</span>
                </LocaleLink>
            </p>
        </section>
    );
}
