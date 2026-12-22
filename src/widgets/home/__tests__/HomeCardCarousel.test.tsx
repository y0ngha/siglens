const motion = vi.hoisted(() => ({ canAnimate: true }));
vi.mock('@/shared/hooks/useCanAnimate', () => ({
    useCanAnimate: () => motion.canAnimate,
}));

import { act, fireEvent, render, screen } from '@testing-library/react';
import { defined } from '@/shared/test-utils/defined';
import { HomeCardCarousel } from '@/widgets/home/HomeCardCarousel';

const ITEMS = ['애플', '삼성전자', '비트코인'].map(name => ({
    id: name,
    name,
    card: <a href={`/${name}`}>{name} 카드</a>,
}));

const timer = () => document.querySelector('[data-carousel-timer]');
const chip = (name: string) => screen.getByRole('button', { name });
const toggle = () =>
    screen.getByRole('button', { name: '카드 자동으로 넘기기' });

function setup() {
    render(<HomeCardCarousel heading="지금 이런 흐름이에요" items={ITEMS} />);
}

describe('HomeCardCarousel', () => {
    beforeEach(() => {
        motion.canAnimate = true;
        Object.defineProperty(Element.prototype, 'scrollTo', {
            configurable: true,
            value: vi.fn(),
        });
    });
    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
        Reflect.deleteProperty(Element.prototype, 'scrollTo');
    });

    it('시간이 다 차면 다음 카드로, 끝에서는 처음으로 넘어간다', () => {
        setup();
        for (const name of ['삼성전자', '비트코인', '애플']) {
            fireEvent.animationEnd(defined(timer()));
            expect(chip(name)).toHaveAttribute('aria-current', 'true');
        }
        expect(toggle()).toHaveAttribute('aria-pressed', 'true');
    });

    it('이름표를 누르면 그 카드로 가고 멈춘다', () => {
        setup();
        fireEvent.click(chip('비트코인'));
        expect(chip('비트코인')).toHaveAttribute('aria-current', 'true');
        expect(toggle()).toHaveAttribute('aria-pressed', 'false');
        expect(timer()).toBeNull();
    });

    it('방향키로 옮기면 포커스도 따라간다', () => {
        setup();
        chip('애플').focus();
        fireEvent.keyDown(chip('애플'), { key: 'ArrowLeft' });
        expect(chip('비트코인')).toHaveFocus();
        expect(chip('비트코인')).toHaveAttribute('aria-current', 'true');
    });

    it('움직임 줄이기면 멈춘 채 시작하고 버튼으로 켤 수 있다', () => {
        motion.canAnimate = false;
        setup();
        expect(timer()).toBeNull();
        fireEvent.click(toggle());
        expect(timer()).not.toBeNull();
    });

    it('카드에 포커스가 있는 동안 시간을 멈춘다', () => {
        setup();
        const held = '[animation-play-state:paused]';
        act(() => screen.getByRole('link', { name: '애플 카드' }).focus());
        expect(defined(timer()).className).toContain(held);
    });

    it('저절로 넘어간 스크롤은 멈춤으로 치지 않고, 사람이 민 스크롤은 멈춘다', () => {
        vi.useFakeTimers();
        setup();
        const list = defined(screen.getAllByRole('list').at(-1));
        Object.defineProperty(list, 'clientWidth', { value: 300 });
        [...list.children].forEach((card, index) =>
            Object.defineProperty(card, 'offsetLeft', { value: index * 300 })
        );
        fireEvent.animationEnd(defined(timer()));
        list.scrollLeft = 300;
        fireEvent.scroll(list);
        act(() => vi.runAllTimers());
        expect(toggle()).toHaveAttribute('aria-pressed', 'true');

        fireEvent.pointerDown(list);
        list.scrollLeft = 600;
        fireEvent.scroll(list);
        act(() => vi.runAllTimers());
        expect(chip('비트코인')).toHaveAttribute('aria-current', 'true');
        expect(toggle()).toHaveAttribute('aria-pressed', 'false');
    });

    it('화면에 보이고 포인터가 없을 때만 시간이 흐른다', () => {
        let report: (isIntersecting: boolean) => void = () => {};
        vi.stubGlobal(
            'IntersectionObserver',
            class {
                constructor(callback: (entries: unknown[]) => void) {
                    report = isIntersecting => callback([{ isIntersecting }]);
                }
                observe() {}
                disconnect() {}
            }
        );
        setup();
        const held = () => defined(timer()).className.includes('paused');
        expect(held()).toBe(true);
        act(() => report(true));
        expect(held()).toBe(false);
        const area = defined(screen.getAllByRole('list').at(-1)?.parentElement);
        fireEvent.pointerEnter(area, { pointerType: 'mouse' });
        expect(held()).toBe(true);
        fireEvent.pointerLeave(area);
        expect(held()).toBe(false);
    });

    it('움직임 줄이기 설정에서도 채움 시간은 6초로 남는다', async () => {
        const { readFile } = await import('node:fs/promises');
        const css = (await readFile('src/app/globals.css', 'utf8')).replace(
            /\s+/g,
            ' '
        );
        expect(css).toContain(
            '@media (prefers-reduced-motion: reduce) { .home-card-timer { animation-duration: 6s !important; } }'
        );
    });
});
