import { fireEvent, render, screen } from '@testing-library/react';
import { WatchlistCoachMark } from '@/features/watchlist/ui/WatchlistCoachMark';

function renderInAnchor(onDismiss = vi.fn()) {
    render(
        <div className="relative inline-block" data-testid="anchor">
            <WatchlistCoachMark id="coach" onDismiss={onDismiss} />
        </div>
    );
    return { onDismiss };
}

describe('WatchlistCoachMark', () => {
    it('마운트하면 앵커 기준으로 자리를 잡고(data-side) 그때부터 보인다', () => {
        renderInAnchor();

        const bubble = screen.getByRole('tooltip');
        expect(bubble).toHaveAttribute('data-side');
        expect(bubble.className).toContain('invisible');
        expect(bubble.className).toContain('data-side:visible');
        expect(bubble.style.getPropertyValue('--coach-width')).not.toBe('');
    });

    // 보이는 아이콘은 그대로 두고 누르는 영역만 44×44로 넓힌다.
    it('닫기 버튼의 누르는 영역은 44×44(size-11)다', () => {
        renderInAnchor();

        const close = screen.getByRole('button', { name: '안내 닫기' });
        expect(close.className).toContain('size-11');
        expect(close.className).not.toContain('size-6');
    });

    // 어느 자리에 놓여도 밑의 컨트롤(탭 줄 등)을 막지 않는다 — 본문은 누름을 통과시키고 닫기만 받는다.
    it('본문은 누름을 통과시키고 닫기 버튼만 누름을 받는다', () => {
        renderInAnchor();

        expect(screen.getByRole('tooltip').className).toContain(
            'pointer-events-none'
        );
        expect(
            screen.getByRole('button', { name: '안내 닫기' }).className
        ).toContain('pointer-events-auto');
    });

    it('닫기 버튼을 누르면 onDismiss를 부른다', () => {
        const { onDismiss } = renderInAnchor();

        fireEvent.click(screen.getByRole('button', { name: '안내 닫기' }));

        expect(onDismiss).toHaveBeenCalledTimes(1);
    });

    // 자리 계산의 높이 상수(coachMarkPlacement.ts)가 이 클래스들과 같은 값이다. 클래스를 바꾸면
    // 상수도 함께 바꿔야 타임프레임 줄을 덮지 않는다는 기하 테스트가 의미를 갖는다.
    it('세로 치수 클래스(text-xs leading-relaxed, py-2, border)를 쓴다', () => {
        renderInAnchor();

        const classes = (
            screen.getByRole('tooltip').getAttribute('class') ?? ''
        ).split(' ');
        expect(classes).toEqual(
            expect.arrayContaining([
                'text-xs',
                'leading-relaxed',
                'py-2',
                'border',
            ])
        );
    });
});
