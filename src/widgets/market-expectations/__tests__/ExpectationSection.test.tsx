import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ExpectationSection } from '../ExpectationSection';

function renderSection(defaultOpen: boolean) {
    return render(
        <ExpectationSection
            id="market-expectations-rates"
            heading="연준 금리"
            asOfLabel="12월 10일 20시 00분 기준"
            defaultOpen={defaultOpen}
        >
            <p>본문 내용</p>
        </ExpectationSection>
    );
}

describe('ExpectationSection', () => {
    it('네이티브 details이고 제목(h2)은 summary 안에 있다', () => {
        const { container } = renderSection(true);

        const summary = container.querySelector('details > summary');
        expect(summary).not.toBeNull();
        expect(summary?.querySelector('h2')?.textContent).toBe('연준 금리');
        expect(summary?.textContent).toContain('12월 10일 20시 00분 기준');
    });

    it('제목은 summary 안의 div에 담긴다(phrasing 요소인 span이 h2를 감싸지 않는다)', () => {
        const { container } = renderSection(true);

        expect(container.querySelector('summary > div > h2')).not.toBeNull();
        expect(container.querySelector('summary span > h2')).toBeNull();
    });

    it('펼쳐 두는 구역은 open이다', () => {
        const { container } = renderSection(true);

        expect(container.querySelector('details')).toHaveAttribute('open');
    });

    it('접어 둔 구역도 본문은 HTML에 있다(검색엔진이 읽는다)', () => {
        const { container } = renderSection(false);

        expect(container.querySelector('details')).not.toHaveAttribute('open');
        expect(screen.getByText('본문 내용')).toBeInTheDocument();
    });

    it('구역 id를 details에 단다', () => {
        const { container } = renderSection(true);

        expect(container.querySelector('details')).toHaveAttribute(
            'id',
            'market-expectations-rates'
        );
    });
});
