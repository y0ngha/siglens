import { cn } from '@/shared/lib/cn';
import type { FaqItem } from '@/shared/lib/seo';
import { SURFACE_CARD } from '@/shared/lib/surfaceStyles';
import { HEADING_SECTION } from '@/shared/lib/typographyStyles';
import { FaqDisclosureList } from '@/shared/ui/FaqDisclosureList';

// 한 페이지에 FAQ 섹션은 하나뿐이라 id는 상수로 충분하다.
const FAQ_HEADING_ID = 'faq-heading';

interface FaqSectionProps {
    /** 섹션 h2. */
    heading: string;
    items: readonly FaqItem[];
    /** 문항을 접는다(`FaqDisclosureList`). 답변은 닫혀 있어도 서버 HTML에 있다. 문답이 긴 화면만 켠다. */
    collapsible?: boolean;
}

/**
 * FAQ의 가시 표면.
 *
 * **허브(`/economy*`·`/fear-greed*`)는 같은 배열을 `buildFaqJsonLd`에도 넘긴다** —
 * 구글은 마크업에 대응하는 질문·답변이 페이지에 실제로 보일 것을 요구하고, 두 벌로
 * 두면 한쪽만 고쳐져 리치 결과 자격을 잃는다. 홈은 접힌 줄 안에 문항 목록(`FaqDisclosureList`)만 두고
 * 같은 규칙을 따른다.
 *
 * **종목 탭에는 FAQ를 두지 않는다**(2026-10-01).
 * 2026-09-17에 FAQPage 마크업을 먼저 뺐고(FAQ 리치 결과는 2023-08부터 정부·보건
 * 등 권위 사이트 한정), 남은 화면 문답도 종목명만 바뀌는 템플릿이라 종목 페이지끼리의
 * 공통 문장 비율을 끌어올리던 주범이어서 걷어냈다. 종목 탭에 다시 넣지 않는다 — 지표
 * 일반 설명은 허브나 `/about`이 맡는다. 테스트 가드는 `expectFaqSingleSource`(허브)다.
 *
 * 마크업(`dl`/`dt`/`dd`)과 클래스는 `/economy/kr`·`/fear-greed`가 이미 쓰던 것을
 * 그대로 옮겼다. 카드 테두리는 `/[symbol]/overall`의 안내 섹션과 동일하다.
 */
export function FaqSection({
    heading,
    items,
    collapsible = false,
}: FaqSectionProps) {
    if (collapsible) {
        return (
            <section
                aria-labelledby={FAQ_HEADING_ID}
                className={cn(SURFACE_CARD, 'p-5')}
            >
                <h2 id={FAQ_HEADING_ID} className={HEADING_SECTION}>
                    {heading}
                </h2>
                <FaqDisclosureList
                    items={items}
                    labelledBy={FAQ_HEADING_ID}
                    className="mt-3"
                />
            </section>
        );
    }

    return (
        <section
            aria-labelledby={FAQ_HEADING_ID}
            className={cn(SURFACE_CARD, 'space-y-3 p-5')}
        >
            <h2 id={FAQ_HEADING_ID} className={HEADING_SECTION}>
                {heading}
            </h2>
            <dl className="space-y-4 text-sm leading-relaxed text-secondary-400">
                {items.map(({ question, answer }) => (
                    <div key={question}>
                        <dt className="font-medium text-secondary-300">
                            {question}
                        </dt>
                        <dd className="mt-1">{answer}</dd>
                    </div>
                ))}
            </dl>
        </section>
    );
}
