import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MarketTabs } from '../MarketTabs';

const HREFS = { us: '/market/daily/us', kr: '/market/daily/kr' } as const;
const LABELS = { nav: '시장 선택', us: '미국', kr: '한국' } as const;

describe('MarketTabs', () => {
    it('미국이 활성이면 미국은 aria-current 글자이고 한국은 링크다', () => {
        render(<MarketTabs active="us" hrefs={HREFS} labels={LABELS} />);

        const current = screen.getByText('미국');
        expect(current.tagName).toBe('SPAN');
        expect(current).toHaveAttribute('aria-current', 'page');
        expect(screen.queryByRole('link', { name: '미국' })).toBeNull();
        expect(screen.getByRole('link', { name: '한국' })).toHaveAttribute(
            'href',
            '/market/daily/kr'
        );
    });

    it('한국이 활성이면 한국은 글자이고 미국이 링크다', () => {
        render(<MarketTabs active="kr" hrefs={HREFS} labels={LABELS} />);

        expect(screen.getByText('한국')).toHaveAttribute(
            'aria-current',
            'page'
        );
        expect(screen.queryByRole('link', { name: '한국' })).toBeNull();
        expect(screen.getByRole('link', { name: '미국' })).toHaveAttribute(
            'href',
            '/market/daily/us'
        );
    });

    it('미국, 한국 순서로 그리고 내비 라벨을 단다', () => {
        render(<MarketTabs active="kr" hrefs={HREFS} labels={LABELS} />);

        const nav = screen.getByRole('navigation', { name: '시장 선택' });
        expect([...nav.children].map(el => el.textContent)).toEqual([
            '미국',
            '한국',
        ]);
    });

    it('탭은 44px 터치 대상이다', () => {
        render(<MarketTabs active="us" hrefs={HREFS} labels={LABELS} />);

        expect(screen.getByText('미국').className).toContain('min-h-11');
        expect(screen.getByRole('link', { name: '한국' }).className).toContain(
            'min-h-11'
        );
    });
});
