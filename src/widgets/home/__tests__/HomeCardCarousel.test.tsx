const motion = vi.hoisted(() => ({ canAnimate: true }));
vi.mock('@/shared/hooks/useCanAnimate', () => ({
    useCanAnimate: () => motion.canAnimate,
}));

import { act, fireEvent, render, screen } from '@testing-library/react';
import { defined } from '@/shared/test-utils/defined';
import { koMessage } from '@/shared/test-utils/koMessage';
import { HomeCardCarousel } from '@/widgets/home/HomeCardCarousel';

const ITEMS = ['애플', '삼성전자', '비트코인'].map(name => ({
    id: name,
    name,
    card: <a href={`/${name}`}>{name} 카드</a>,
}));

const timer = () => document.querySelector('[data-carousel-timer]');
const chip = (name: string) => screen.getByRole('button', { name });
const control = (key: 'autoAdvance' | 'previous' | 'next') =>
    screen.getByRole('button', {
        name: koMessage(`widgets.home.HomeCardCarousel.${key}`),
    });
const toggle = () => control('autoAdvance');

function setup() {
    render(<HomeCardCarousel heading="흐름" items={ITEMS} />);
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

    it('한 장이면 넘길 것이 없어 버튼을 감춘다', () => {
        render(<HomeCardCarousel heading="흐름" items={ITEMS.slice(0, 1)} />);
        expect(toggle()).toHaveClass('hidden');
    });
});

describe('HomeCardCarousel — 여러 장이 함께 보이는 폭', () => {
    const names = Array.from({ length: 10 }, (_, index) => `종목${index + 1}`);
    const items = names.map(name => ({ id: name, name, card: <p>{name}</p> }));

    /** 카드 폭은 100, 줄 폭은 `shown`장이 들어가고 조금 남는 만큼. */
    function showCards(shown: number) {
        Object.defineProperty(HTMLUListElement.prototype, 'clientWidth', {
            configurable: true,
            get: () => shown * 100 + 20,
        });
    }
    /** 지금 맨 앞에 보이는 카드의 이름. */
    const current = () =>
        screen
            .getAllByRole('button')
            .find(button => button.getAttribute('aria-current') === 'true')
            ?.textContent;
    const finish = () => fireEvent.animationEnd(defined(timer()));

    beforeEach(() => {
        motion.canAnimate = true;
        Object.defineProperty(Element.prototype, 'scrollTo', {
            configurable: true,
            value: vi.fn(),
        });
        Object.defineProperty(HTMLLIElement.prototype, 'offsetWidth', {
            configurable: true,
            get: () => 100,
        });
    });
    afterEach(() => {
        vi.unstubAllGlobals();
        Reflect.deleteProperty(Element.prototype, 'scrollTo');
        Reflect.deleteProperty(HTMLLIElement.prototype, 'offsetWidth');
        Reflect.deleteProperty(HTMLUListElement.prototype, 'clientWidth');
    });

    it('데스크탑은 세 장씩 넘기고, 모자란 마지막 묶음은 끝에 맞춘 뒤 처음으로 돌아간다', () => {
        showCards(3);
        render(<HomeCardCarousel heading="흐름" items={items} />);

        const seen = [current()];
        for (let turn = 0; turn < 4; turn += 1) {
            finish();
            seen.push(current());
        }
        expect(seen).toEqual(['종목1', '종목4', '종목7', '종목8', '종목1']);
    });

    it('태블릿은 두 장씩 넘긴다', () => {
        showCards(2);
        render(<HomeCardCarousel heading="흐름" items={items} />);

        finish();
        expect(current()).toBe('종목3');
    });

    it('보이는 카드의 이름표를 폭에 맞게 함께 짚는다', () => {
        showCards(3);
        render(<HomeCardCarousel heading="흐름" items={items} />);
        finish();

        expect(chip('종목4')).toHaveClass('bg-secondary-700');
        expect(chip('종목5')).toHaveClass('sm:bg-secondary-700');
        expect(chip('종목6')).toHaveClass('lg:bg-secondary-700');
        for (const hidden of ['종목3', '종목7']) {
            expect(chip(hidden).className).not.toContain('bg-secondary-700');
        }
    });

    it('이전 버튼은 처음에서 마지막 묶음으로 돌고, 버튼을 누르면 저절로 넘기기를 멈춘다', () => {
        showCards(3);
        render(<HomeCardCarousel heading="흐름" items={items} />);

        fireEvent.click(control('previous'));
        expect(current()).toBe('종목8');
        expect(toggle()).toHaveAttribute('aria-pressed', 'false');
        fireEvent.click(control('previous'));
        expect(current()).toBe('종목5');
        fireEvent.click(control('next'));
        expect(current()).toBe('종목8');
    });

    it('끝쪽 이름표를 누르면 마지막 묶음에 맞추고, 방향키는 누른 이름표에서 옆으로 간다', () => {
        showCards(3);
        render(<HomeCardCarousel heading="흐름" items={items} />);

        fireEvent.click(chip('종목10'));
        expect(current()).toBe('종목8');
        fireEvent.keyDown(chip('종목10'), { key: 'ArrowLeft' });
        expect(chip('종목9')).toHaveFocus();
        expect(current()).toBe('종목8');
    });

    it('폭이 넓어져 보이는 장수가 늘면 끝 카드의 순번을 마지막 묶음으로 당긴다', () => {
        let resize: () => void = () => {};
        vi.stubGlobal(
            'ResizeObserver',
            class {
                constructor(callback: () => void) {
                    resize = callback;
                }
                observe() {}
                disconnect() {}
            }
        );
        showCards(1);
        render(<HomeCardCarousel heading="흐름" items={items} />);
        fireEvent.click(chip('종목10'));
        expect(current()).toBe('종목10');

        showCards(2);
        act(() => resize());
        expect(current()).toBe('종목9');
    });

    it('카드가 모두 보이는 폭에서는 넘기는 버튼을 감춘다', () => {
        showCards(3);
        render(<HomeCardCarousel heading="흐름" items={items.slice(0, 3)} />);

        expect(toggle()).toHaveClass('lg:hidden');
        expect(toggle()).not.toHaveClass('sm:hidden');
        expect(control('next')).toHaveClass('lg:hidden');
    });
});
