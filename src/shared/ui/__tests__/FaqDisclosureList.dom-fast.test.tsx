import { render, screen } from '@testing-library/react';
import { buildFaqJsonLd } from '@/shared/lib/seo';
import { FaqDisclosureList } from '@/shared/ui/FaqDisclosureList';

const ITEMS = [
    { question: '무엇을 볼 수 있나요?', answer: '차트와 지표를 봅니다.' },
    {
        question: '어디서 보나요?',
        answer: 'SIGLENS의 /market 페이지에서 PER/PBR을 봅니다. 예: /NVDA/overall.',
    },
];

describe('FaqDisclosureList', () => {
    it('문항마다 details/summary이고 앞쪽 defaultOpenCount개만 열려 있다', () => {
        const { container } = render(
            <FaqDisclosureList
                items={ITEMS}
                labelledBy="faq-heading"
                defaultOpenCount={1}
            />
        );

        expect(
            [...container.querySelectorAll('details')].map(d => d.open)
        ).toEqual([true, false]);
        expect(
            [...container.querySelectorAll('summary')].map(
                summary => summary.textContent
            )
        ).toEqual(ITEMS.map(item => item.question));
    });

    it('기본은 모두 닫혀 있고 답변은 문서에 남는다(서버 HTML)', () => {
        const { container } = render(
            <FaqDisclosureList items={ITEMS} labelledBy="faq-heading" />
        );

        expect(
            [...container.querySelectorAll('details')].some(d => d.open)
        ).toBe(false);
        ITEMS.forEach(({ answer }) =>
            expect(screen.getByText(answer)).toBeInTheDocument()
        );
    });

    it('구조화데이터 항목 수와 summary 수가 같다', () => {
        const { container } = render(
            <FaqDisclosureList items={ITEMS} labelledBy="faq-heading" />
        );

        const entities = buildFaqJsonLd(ITEMS).mainEntity as unknown[];
        expect(container.querySelectorAll('summary')).toHaveLength(
            entities.length
        );
    });

    it('linkifyPaths를 켜면 답변 속 사이트 경로만 링크이고 글자는 원문 그대로다', () => {
        const { container } = render(
            <FaqDisclosureList
                items={ITEMS}
                labelledBy="faq-heading"
                linkifyPaths
            />
        );

        const links = [...container.querySelectorAll('a')];
        expect(links.map(link => link.getAttribute('href'))).toEqual([
            '/market',
            '/NVDA/overall',
        ]);
        expect(
            [...container.querySelectorAll('details p')].map(p => p.textContent)
        ).toEqual(ITEMS.map(item => item.answer));
    });

    it('켜지 않으면 같은 답변도 링크 없이 글자로만 그린다', () => {
        const { container } = render(
            <FaqDisclosureList items={ITEMS} labelledBy="faq-heading" />
        );

        expect(container.querySelector('a')).toBeNull();
    });
});
