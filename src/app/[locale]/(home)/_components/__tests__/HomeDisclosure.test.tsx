import { render, screen } from '@testing-library/react';
import { HomeDisclosure } from '../HomeDisclosure';

function renderRow() {
    return render(
        <HomeDisclosure
            id="popular"
            headingId="row-heading"
            heading="인기 종목"
        >
            <a href="#aapl">애플</a>
        </HomeDisclosure>
    );
}

describe('HomeDisclosure', () => {
    it('닫힌 details이고 안쪽 링크는 문서에 그대로 있다', () => {
        const { container } = renderRow();

        const row = container.querySelector('details');
        expect(row).toHaveProperty('open', false);
        expect(row).toHaveAttribute('id', 'popular');
        expect(container.querySelector('a[href="#aapl"]')).not.toBeNull();
    });

    it('줄 전체가 44px 넘는 요약이고 제목은 id를 가진 h2다', () => {
        const { container } = renderRow();

        expect(container.querySelector('summary')).toHaveClass('min-h-14');
        expect(
            screen.getByRole('heading', { level: 2, name: '인기 종목' })
        ).toHaveAttribute('id', 'row-heading');
    });
});
