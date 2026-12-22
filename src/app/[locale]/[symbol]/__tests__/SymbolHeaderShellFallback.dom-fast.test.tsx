import { render, screen } from '@testing-library/react';
import { SYMBOL_HEADER_PADDING } from '@/views/symbol/ui/header/headerStyles';
import { SymbolHeaderShellFallback } from '../SymbolHeaderShellFallback';

vi.mock('@/views/symbol/SymbolTabsSkeleton', () => ({
    SymbolTabsSkeleton: () => <div data-testid="tabs-skeleton" />,
}));

const launched = vi.hoisted(() => ({ value: false }));
vi.mock(
    '@/entities/mail-alert/lib/mailAlertConstants',
    async importOriginal => ({
        ...(await importOriginal<
            typeof import('@/entities/mail-alert/lib/mailAlertConstants')
        >()),
        isMailAlertLaunched: () => launched.value,
    })
);

describe('SymbolHeaderShellFallback', () => {
    beforeEach(() => {
        launched.value = false;
    });

    // 폴백은 실제 헤더(SymbolLayoutHeader)와 행 구조·폭이 같아야 전환 시 튀지 않는다.
    // 실제 헤더가 모바일에서 브레드크럼을 감추므로 폴백도 같이 감춘다.
    it('홈 마디(ko 시그렌즈) 라벨과 슬래시를 모바일에서 감추고 sm 이상에서만 보인다', () => {
        const { container } = render(<SymbolHeaderShellFallback />);

        const label = container.querySelector('header span.font-mono');
        expect(label?.textContent).toBe('시그렌즈');
        expect(label?.className).toContain('hidden');
        expect(label?.className).toContain('sm:inline');

        const slash = Array.from(container.querySelectorAll('span')).find(
            node => node.textContent === '/'
        );
        expect(slash?.className).toContain('hidden');
        expect(slash?.className).toContain('sm:inline');
    });

    it('위아래 여백이 실제 헤더와 같다', () => {
        const { container } = render(<SymbolHeaderShellFallback />);

        expect(container.querySelector('header')).toHaveClass(
            ...SYMBOL_HEADER_PADDING.split(' ')
        );
    });

    it('탭 스켈레톤을 포함한다', () => {
        render(<SymbolHeaderShellFallback />);

        expect(screen.getByTestId('tabs-skeleton')).toBeInTheDocument();
    });

    /** 보이는 칸(sm 미만, sm 이상)을 클래스로 가른다 — jsdom은 CSS를 적용하지 않는다. */
    const slotsAt = (container: HTMLElement) => {
        const slots = Array.from(
            container.querySelectorAll<HTMLElement>('span.size-11'),
            slot => slot.className.split(/\s+/)
        );
        return {
            mobile: slots.filter(c => !c.includes('hidden')).length,
            desktop: slots.filter(c => !c.includes('sm:hidden')).length,
        };
    };

    it('모바일은 ☆·더보기 2칸, sm 이상은 ☆·공유·설정 3칸 — 실제 헤더와 같은 size-11', () => {
        const { container } = render(<SymbolHeaderShellFallback />);
        expect(slotsAt(container)).toEqual({ mobile: 2, desktop: 3 });
    });

    it('공개 후에는 알림 버튼 자리가 양쪽에 하나 더 있다(같은 size-11 — 로케일과 무관한 폭)', () => {
        launched.value = true;
        const { container } = render(<SymbolHeaderShellFallback />);

        expect(slotsAt(container)).toEqual({ mobile: 3, desktop: 4 });
    });

    it('모바일 이름 블록은 두 줄(이름 / 티커·칩)이고 sm 이상에서 한 줄로 풀린다', () => {
        const { container } = render(<SymbolHeaderShellFallback />);
        const nameBlock = container.querySelector('header .flex-col');
        expect(nameBlock?.className).toContain('sm:flex-row');
        // 둘째 줄 래퍼는 sm 이상에서 contents로 풀려 칩이 이름 옆에 붙는다.
        expect(nameBlock?.lastElementChild?.className).toContain('sm:contents');
    });
});
