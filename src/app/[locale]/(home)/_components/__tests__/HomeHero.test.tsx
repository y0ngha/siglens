vi.mock('@/widgets/home/HeroIllustration', () => ({
    HeroIllustration: () => <div data-testid="hero-illustration" />,
}));
vi.mock('@/features/ticker-search/ui/SymbolSearchPanel', () => ({
    SymbolSearchPanel: () => <input aria-label="종목 검색" />,
}));

import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { HomeHero } from '@/app/[locale]/(home)/_components/HomeHero';
import type { Locale } from '@/shared/i18n/locales';

const COPY = {
    headline: '종목을 넣으면 가격대를 정리해요',
    intro: '지표 13개로 분석합니다.',
    popularLabel: '인기',
    popularAll: '모두 보기',
};

const POPULAR = [
    { symbol: 'AAPL', name: '애플 칩' },
    { symbol: '005930.KS', name: '삼성 칩' },
];

function renderHero(
    locale: Locale = 'ko',
    popular: typeof POPULAR = POPULAR,
    hasCardsBelow = false
) {
    return render(
        <HomeHero
            locale={locale}
            copy={COPY}
            popular={popular}
            hasCardsBelow={hasCardsBelow}
        />
    );
}

describe('HomeHero', () => {
    it('H1은 헤드라인과 로케일 브랜드명을 함께 담는다', () => {
        renderHero('ko');

        expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
            '종목을 넣으면 가격대를 정리해요 시그렌즈(SIGLENS)'
        );
    });

    it('회원에게 감출 블록(소개 문장)만 표시를 달고 제목, 검색, 인기 종목 칩은 그대로 둔다', () => {
        renderHero();

        const marked = document.querySelectorAll('[data-home-hero-guest-only]');
        expect(marked).toHaveLength(1);
        expect(screen.getByText('지표 13개로 분석합니다.')).toHaveAttribute(
            'data-home-hero-guest-only'
        );
        expect(
            screen
                .getByRole('link', { name: '애플 칩' })
                .closest('[data-home-hero-guest-only]')
        ).toBeNull();
        expect(
            screen
                .getByRole('heading', { level: 1 })
                .closest('[data-home-hero-guest-only]')
        ).toBeNull();
        expect(
            screen
                .getByRole('textbox', { name: '종목 검색' })
                .closest('[data-home-hero-guest-only]')
        ).toBeNull();
    });

    it('일러스트 래퍼는 lg 이상에서만 보인다', () => {
        renderHero();

        const wrapper = screen.getByTestId('hero-illustration').parentElement;
        expect(wrapper).toHaveClass('hidden', 'lg:block');
    });

    it('건너뛰기 대상 #search가 포커스를 받을 수 있고 검색 패널을 담는다', () => {
        const { container } = renderHero();

        const target = container.querySelector('#search');
        expect(target).toHaveAttribute('tabindex', '-1');
        expect(target).toContainElement(
            screen.getByRole('textbox', { name: '종목 검색' })
        );
    });

    it('헤더 검색을 감추는 표식(data-home-hero-search)을 검색 영역 하나에만 단다', () => {
        const { container } = renderHero();

        const marked = container.querySelectorAll('[data-home-hero-search]');
        expect(marked).toHaveLength(1);
        expect(marked[0]).toHaveAttribute('id', 'search');
    });

    it('인기 종목 칩은 종목 화면으로, 끝의 링크는 인기 종목 화면으로 간다', () => {
        renderHero();

        expect(screen.getByRole('link', { name: '애플 칩' })).toHaveAttribute(
            'href',
            '/AAPL'
        );
        expect(screen.getByRole('link', { name: '삼성 칩' })).toHaveAttribute(
            'href',
            '/005930.KS'
        );
        expect(screen.getByRole('link', { name: /모두 보기/ })).toHaveAttribute(
            'href',
            '/symbols'
        );
        expect(screen.getByText('인기')).toBeInTheDocument();
    });

    it('인기 종목이 없으면 칩 줄(이름표와 전체 보기)을 그리지 않는다', () => {
        renderHero('ko', []);

        expect(screen.queryByText('인기')).toBeNull();
        expect(screen.queryByRole('link', { name: /모두 보기/ })).toBeNull();
    });

    it('종목 카드가 아래에 서면 모바일에서 칩과 소개를 감추되 DOM에는 남긴다', () => {
        renderHero('ko', POPULAR, true);

        expect(
            screen.getByRole('link', { name: '애플 칩' }).parentElement
        ).toHaveClass('max-sm:hidden');
        expect(screen.getByText('지표 13개로 분석합니다.')).toHaveClass(
            'max-sm:hidden'
        );
    });

    it('종목 카드가 없으면 모바일에도 칩과 소개를 보인다', () => {
        renderHero();

        expect(
            screen.getByRole('link', { name: '애플 칩' }).parentElement
        ).not.toHaveClass('max-sm:hidden');
        expect(screen.getByText('지표 13개로 분석합니다.')).not.toHaveClass(
            'max-sm:hidden'
        );
    });

    it('시그렌즈 AI 안내 줄을 그리지 않는다(헤더의 AI에게 묻기가 입구다)', () => {
        const { container } = renderHero();

        const links = [...container.querySelectorAll('a')].map(a =>
            a.getAttribute('href')
        );
        expect(links).toEqual(['/AAPL', '/005930.KS', '/symbols']);
    });

    it('검색이 H1 바로 다음이고 인기 종목 칩, 소개 문장이 그 뒤에 온다', () => {
        renderHero();

        const h1 = screen.getByRole('heading', { level: 1 });
        const search = screen.getByRole('textbox', { name: '종목 검색' });
        const chip = screen.getByRole('link', { name: '애플 칩' });
        const intro = screen.getByText('지표 13개로 분석합니다.');
        const follows = (a: Node, b: Node): boolean =>
            Boolean(
                a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING
            );

        expect(follows(h1, search)).toBe(true);
        expect(follows(search, chip)).toBe(true);
        expect(follows(chip, intro)).toBe(true);
    });

    it('DOM 순서는 H1, 검색, 일러스트다(모바일에서 그림이 먼저 오지 않는다)', () => {
        renderHero();

        const h1 = screen.getByRole('heading', { level: 1 });
        const search = screen.getByRole('textbox', { name: '종목 검색' });
        const illustration = screen.getByTestId('hero-illustration');
        const follows = (a: Node, b: Node): boolean =>
            Boolean(
                a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING
            );

        expect(follows(h1, search)).toBe(true);
        expect(follows(search, illustration)).toBe(true);
    });
});
