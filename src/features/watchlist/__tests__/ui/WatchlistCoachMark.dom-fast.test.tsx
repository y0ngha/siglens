import { act, fireEvent, render, screen } from '@testing-library/react';
import {
    COACH_MARK_AUTO_DISMISS_MS,
    COACH_MARK_MIN_SEEN_MS,
    COACH_MARK_SCROLL_GRACE_MS,
    WatchlistCoachMark,
} from '@/features/watchlist/ui/WatchlistCoachMark';
import { koMessage } from '@/shared/test-utils/koMessage';

function renderInAnchor() {
    const onDismiss = vi.fn();
    const onHide = vi.fn();
    render(
        <div className="relative inline-block" data-testid="anchor">
            <WatchlistCoachMark
                id="coach"
                onDismiss={onDismiss}
                onHide={onHide}
            />
        </div>
    );
    return { onDismiss, onHide };
}

function setVisibility(state: DocumentVisibilityState): void {
    Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        get: () => state,
    });
    document.dispatchEvent(new Event('visibilitychange'));
}

describe('WatchlistCoachMark', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        setVisibility('visible');
    });
    afterEach(() => {
        vi.useRealTimers();
        setVisibility('visible');
    });

    it('마운트하면 ☆ 기준 폭 상한을 정하고(data-placed) 그때부터 보인다', () => {
        renderInAnchor();

        const bubble = screen.getByRole('tooltip');
        expect(bubble).toHaveAttribute('data-placed');
        expect(bubble.className).toContain('invisible');
        expect(bubble.className).toContain('data-placed:visible');
        expect(bubble.style.getPropertyValue('--coach-max-width')).not.toBe('');
    });

    // 툴팁은 조작부가 아니다 — 안에 포커스 받는 요소(닫기 버튼)를 두지 않는다.
    it('포커스 받는 요소 없는 반전 면 툴팁이고 꼬리가 ☆ 쪽에 있다', () => {
        renderInAnchor();

        const bubble = screen.getByRole('tooltip');
        expect(bubble.querySelector('button, a, [tabindex]')).toBeNull();
        expect(bubble).toHaveClass(
            'top-full',
            'right-0',
            'w-max',
            'max-w-(--coach-max-width)',
            'bg-secondary-100',
            'text-secondary-900'
        );
        expect(bubble.querySelector('[aria-hidden="true"]')).toHaveClass(
            'rotate-45',
            'right-4'
        );
        expect(bubble.className).toContain('motion-safe:animate-');
    });

    it('말풍선을 누르면 "봤음"으로 닫히고, 그 누름은 밑의 탭으로 가지 않는다', () => {
        const onDismiss = vi.fn();
        const navigate = vi.fn();
        render(
            <>
                <a href="#news" onClick={navigate}>
                    뉴스
                </a>
                <div className="relative inline-block">
                    <WatchlistCoachMark
                        id="coach"
                        onDismiss={onDismiss}
                        onHide={vi.fn()}
                    />
                </div>
            </>
        );

        const bubble = screen.getByRole('tooltip');
        expect(bubble).not.toHaveClass('pointer-events-none');
        fireEvent.click(
            screen.getByText(koMessage('features.watchlist.coach.body'))
        );

        expect(onDismiss).toHaveBeenCalledTimes(1);
        expect(navigate).not.toHaveBeenCalled();
    });

    describe('자동으로 닫힘', () => {
        it('안 건드리고 보이는 채로 6초가 지나면 "봤음"으로 한 번 닫힌다', () => {
            const { onDismiss } = renderInAnchor();

            vi.advanceTimersByTime(COACH_MARK_AUTO_DISMISS_MS - 1);
            expect(onDismiss).not.toHaveBeenCalled();
            vi.advanceTimersByTime(1);
            expect(onDismiss).toHaveBeenCalledTimes(1);
        });

        it('포인터가 올라가 있는 동안은 멈추고, 떠나면 남은 시간만큼 뒤에 닫힌다', () => {
            const { onDismiss } = renderInAnchor();
            const bubble = screen.getByRole('tooltip');

            vi.advanceTimersByTime(2000);
            fireEvent.pointerEnter(bubble);
            vi.advanceTimersByTime(COACH_MARK_AUTO_DISMISS_MS * 2);
            expect(onDismiss).not.toHaveBeenCalled();

            fireEvent.pointerLeave(bubble);
            vi.advanceTimersByTime(COACH_MARK_AUTO_DISMISS_MS - 2000 - 1);
            expect(onDismiss).not.toHaveBeenCalled();
            vi.advanceTimersByTime(1);
            expect(onDismiss).toHaveBeenCalledTimes(1);
        });

        // 백그라운드 탭에서 6초가 흘러 "봤음"이 적히면 실제로는 못 본 안내가 영영 사라진다.
        it('탭이 숨은 동안은 세지 않는다', () => {
            const { onDismiss, onHide } = renderInAnchor();

            vi.advanceTimersByTime(1000);
            act(() => setVisibility('hidden'));
            vi.advanceTimersByTime(COACH_MARK_AUTO_DISMISS_MS * 3);
            expect(onDismiss).not.toHaveBeenCalled();
            expect(onHide).not.toHaveBeenCalled();

            act(() => setVisibility('visible'));
            vi.advanceTimersByTime(COACH_MARK_AUTO_DISMISS_MS - 1000 - 1);
            expect(onDismiss).not.toHaveBeenCalled();
            vi.advanceTimersByTime(1);
            expect(onDismiss).toHaveBeenCalledTimes(1);
        });
    });

    describe('Esc', () => {
        it('충분히 보인 뒤의 Esc는 "봤음"으로 닫는다', () => {
            const { onDismiss, onHide } = renderInAnchor();

            vi.advanceTimersByTime(COACH_MARK_MIN_SEEN_MS);
            fireEvent.keyDown(document, { key: 'Escape' });

            expect(onDismiss).toHaveBeenCalledTimes(1);
            expect(onHide).not.toHaveBeenCalled();
        });

        it('뜨자마자의 Esc는 숨기기만 하고 "봤음"을 적지 않는다', () => {
            const { onDismiss, onHide } = renderInAnchor();

            vi.advanceTimersByTime(COACH_MARK_MIN_SEEN_MS - 1);
            fireEvent.keyDown(document, { key: 'Escape' });

            expect(onHide).toHaveBeenCalledTimes(1);
            expect(onDismiss).not.toHaveBeenCalled();
        });

        // 페이지 어딘가의 펼친 아코디언(aria-expanded)은 Esc를 가져가지 않는다.
        it('펼친 아코디언이 있어도 Esc로 닫힌다', () => {
            const { onDismiss } = renderInAnchor();
            const accordion = document.createElement('button');
            accordion.setAttribute('aria-expanded', 'true');
            document.body.appendChild(accordion);

            vi.advanceTimersByTime(COACH_MARK_MIN_SEEN_MS);
            fireEvent.keyDown(document, { key: 'Escape' });

            expect(onDismiss).toHaveBeenCalledTimes(1);
            accordion.remove();
        });

        it('다른 메뉴·대화상자가 열려 있으면 그쪽 Esc라 무시한다', () => {
            const { onDismiss, onHide } = renderInAnchor();
            const dialog = document.createElement('div');
            dialog.setAttribute('role', 'dialog');
            document.body.appendChild(dialog);

            vi.advanceTimersByTime(COACH_MARK_MIN_SEEN_MS);
            fireEvent.keyDown(document, { key: 'Escape' });

            expect(onDismiss).not.toHaveBeenCalled();
            expect(onHide).not.toHaveBeenCalled();
            dialog.remove();
        });
    });

    describe('스크롤', () => {
        it('뜬 직후의 스크롤 입력은 무시한다', () => {
            const { onDismiss, onHide } = renderInAnchor();

            vi.advanceTimersByTime(COACH_MARK_SCROLL_GRACE_MS - 1);
            fireEvent.wheel(window);

            expect(onDismiss).not.toHaveBeenCalled();
            expect(onHide).not.toHaveBeenCalled();
        });

        // 프로그램 스크롤(스트리밍 자동 스크롤 등)은 사용자가 본 것과 무관하다.
        it('scroll 이벤트만으로는 닫히지 않는다(사용자 입력만 센다)', () => {
            const { onDismiss, onHide } = renderInAnchor();

            vi.advanceTimersByTime(COACH_MARK_MIN_SEEN_MS);
            fireEvent.scroll(window);

            expect(onDismiss).not.toHaveBeenCalled();
            expect(onHide).not.toHaveBeenCalled();
        });

        it('짧게 보인 뒤의 휠은 숨기기만 하고 "봤음"을 적지 않는다', () => {
            const first = renderInAnchor();
            vi.advanceTimersByTime(COACH_MARK_SCROLL_GRACE_MS);
            fireEvent.wheel(window);
            expect(first.onHide).toHaveBeenCalledTimes(1);
            expect(first.onDismiss).not.toHaveBeenCalled();
        });

        it('충분히 보인 뒤의 터치 이동·스크롤 키는 "봤음"으로 닫는다', () => {
            const { onDismiss, onHide } = renderInAnchor();

            vi.advanceTimersByTime(COACH_MARK_MIN_SEEN_MS);
            fireEvent.touchMove(window);
            fireEvent.keyDown(document, { key: 'PageDown' });

            expect(onDismiss).toHaveBeenCalled();
            expect(onHide).not.toHaveBeenCalled();
        });
    });
});
