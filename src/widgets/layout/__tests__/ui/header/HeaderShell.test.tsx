import { act, render, screen } from '@testing-library/react';
import { CHROME_SLIDE_MS } from '@/shared/hooks/useInertWhenHidden';
import { HeaderShell } from '../../../ui/header/HeaderShell';

describe('HeaderShell', () => {
    afterEach(() => {
        vi.useRealTimers();
    });

    it('banner 역할의 header에 자식을 담는다', () => {
        render(
            <HeaderShell hiddenOnMobile={false}>
                <span>내용</span>
            </HeaderShell>
        );

        expect(screen.getByRole('banner')).toHaveTextContent('내용');
        expect(screen.getByRole('banner')).toHaveAttribute(
            'data-scroll-chrome'
        );
    });

    it('hiddenOnMobile이 아니면 inert가 아니고 밀어내지 않는다', () => {
        render(<HeaderShell hiddenOnMobile={false}>x</HeaderShell>);

        const header = screen.getByRole('banner');
        expect(header).not.toHaveAttribute('inert');
        expect(header.className).not.toContain('max-lg:-translate-y-full');
    });

    /**
     * `inert`는 즉시 걸리지만 헤더는 200ms 동안 화면에서 빠져나간다. 그 사이 아직 보이는 햄버거를
     * 누른 탭이 사라지지 않도록 `inert`는 슬라이드가 끝난 뒤에 건다.
     */
    it('hiddenOnMobile이면 lg 미만에서 바로 위로 밀어내고, inert는 다 빠져나간 뒤에 건다', () => {
        vi.useFakeTimers();
        render(<HeaderShell hiddenOnMobile>x</HeaderShell>);

        const header = document.querySelector('header')!;
        expect(header.className).toContain('max-lg:-translate-y-full');
        expect(header).not.toHaveAttribute('inert');

        act(() => {
            vi.advanceTimersByTime(CHROME_SLIDE_MS);
        });
        expect(header).toHaveAttribute('inert');
    });

    /** PWA 배너(globals.css)는 이 속성으로 헤더와 함께 움직인다 — 지연되는 `inert`를 보면 200ms 늦는다. */
    it('숨김 상태는 data-chrome-hidden으로 같은 렌더에 바로 싣는다', () => {
        vi.useFakeTimers();
        const { rerender } = render(
            <HeaderShell hiddenOnMobile={false}>x</HeaderShell>
        );
        const header = screen.getByRole('banner');
        expect(header).not.toHaveAttribute('data-chrome-hidden');

        rerender(<HeaderShell hiddenOnMobile>x</HeaderShell>);
        expect(header).toHaveAttribute('data-chrome-hidden', '');
        expect(header).not.toHaveAttribute('inert');

        rerender(<HeaderShell hiddenOnMobile={false}>x</HeaderShell>);
        expect(header).not.toHaveAttribute('data-chrome-hidden');
    });

    it('다시 보이면 그 렌더에서 바로 inert를 푼다', () => {
        vi.useFakeTimers();
        const { rerender } = render(
            <HeaderShell hiddenOnMobile>x</HeaderShell>
        );
        act(() => {
            vi.advanceTimersByTime(CHROME_SLIDE_MS);
        });

        rerender(<HeaderShell hiddenOnMobile={false}>x</HeaderShell>);

        expect(screen.getByRole('banner')).not.toHaveAttribute('inert');
    });
});
