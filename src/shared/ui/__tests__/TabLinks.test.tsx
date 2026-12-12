import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TabLinks, type TabLinkItem } from '../TabLinks';

const ITEMS: readonly TabLinkItem[] = [
    { key: 'a', href: '/a', label: '가', current: true },
    { key: 'b', href: '/b', label: '나', emphasized: true },
    { key: 'c', href: '/c', label: '다' },
];

describe('TabLinks', () => {
    it('현재 탭은 aria-current 글자이고 나머지는 링크다', () => {
        render(<TabLinks ariaLabel="구분" items={ITEMS} />);

        const current = screen.getByText('가');
        expect(current.tagName).toBe('SPAN');
        expect(current).toHaveAttribute('aria-current', 'page');
        expect(screen.queryByRole('link', { name: '가' })).toBeNull();
        expect(screen.getByRole('link', { name: '나' })).toHaveAttribute(
            'href',
            '/b'
        );
        expect(screen.getByRole('link', { name: '다' })).not.toHaveAttribute(
            'aria-current'
        );
    });

    it('항목 순서대로 그리고 내비 라벨과 className을 단다', () => {
        render(<TabLinks ariaLabel="구분" items={ITEMS} className="mt-6" />);

        const nav = screen.getByRole('navigation', { name: '구분' });
        expect(nav).toHaveClass('mt-6');
        expect([...nav.children].map(el => el.textContent)).toEqual([
            '가',
            '나',
            '다',
        ]);
    });

    it('강조된 링크는 진한 글자색, 아닌 링크는 흐린 글자색이다', () => {
        render(<TabLinks ariaLabel="구분" items={ITEMS} />);

        expect(screen.getByRole('link', { name: '나' })).toHaveClass(
            'bg-secondary-700/60',
            'text-secondary-100'
        );
        const plain = screen.getByRole('link', { name: '다' });
        expect(plain).toHaveClass('text-secondary-400');
        expect(plain).not.toHaveClass('bg-secondary-700/60');
    });

    it('모든 탭은 44px 터치 대상이고 현재 탭은 채워 그린다', () => {
        render(<TabLinks ariaLabel="구분" items={ITEMS} />);

        for (const name of ['가', '나', '다']) {
            expect(screen.getByText(name)).toHaveClass('min-h-11');
        }
        expect(screen.getByText('가')).toHaveClass('bg-secondary-700');
    });
});
