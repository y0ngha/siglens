'use client';

import {
    useCallback,
    useEffect,
    useRef,
    useState,
    type KeyboardEvent,
    type RefObject,
} from 'react';
import { useCanAnimate } from '@/shared/hooks/useCanAnimate';

/** 스크롤이 이만큼 멈춰 있으면 끝난 것으로 본다. */
const SCROLL_SETTLE_MS = 140;
/** 카드가 이만큼은 보여야 시간이 흐른다. */
const VISIBLE_RATIO = 0.6;

const STEP_OF_KEY: Readonly<Record<string, number>> = {
    ArrowLeft: -1,
    ArrowRight: 1,
};

/** {@link useCardCarousel}의 결과. */
export interface CardCarousel {
    index: number;
    /** 저절로 넘기는 중인가(버튼의 눌림 상태). */
    isPlaying: boolean;
    /** 넘기기가 켜져 있어도 지금은 시간이 멈춰 있는가(포인터·포커스가 카드에 있거나 화면 밖). */
    isHeld: boolean;
    listRef: RefObject<HTMLUListElement | null>;
    chipsRef: RefObject<HTMLUListElement | null>;
    togglePlaying: () => void;
    /** 이름표를 눌러 그 카드로 간다. 사람이 고른 것이라 넘기기를 멈춘다. */
    select: (index: number) => void;
    /** 지금 이름표의 채움 애니메이션이 끝났다 — 다음 카드로 넘긴다(끝이면 처음으로). */
    advance: () => void;
    handleScroll: () => void;
    /** 사람이 카드 줄을 만지기 시작했다. 이 뒤의 스크롤은 저절로 넘긴 것이 아니다. */
    handleTouch: () => void;
    handleChipKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
    setHovered: (isHovered: boolean) => void;
    setFocused: (isFocused: boolean) => void;
}

/** 줄 왼쪽 끝에 가장 가까운 카드의 순번. */
function nearestIndex(list: HTMLElement): number {
    const cards = [...list.children] as HTMLElement[];
    const origin = cards[0]?.offsetLeft ?? 0;
    const gapOf = (card: HTMLElement): number =>
        Math.abs(card.offsetLeft - origin - list.scrollLeft);
    return cards.reduce(
        (best, card, index) =>
            gapOf(card) < gapOf(cards[best] ?? card) ? index : best,
        0
    );
}

/**
 * 저절로 넘어가는 카드 줄. 시간은 지금 이름표의 채움 애니메이션이 재고(`advance`), 이 훅은 자리와 멈춤을 맡는다.
 *
 * - 이름표 누름, 방향키, 옆으로 밀기는 사람이 고른 것이라 넘기기를 멈춘다. 위아래로 화면을 내리는 것은 아니다.
 * - 움직임 줄이기 설정이면 처음부터 멈춰 있고, 버튼으로 켤 수 있다.
 * - 움직임은 카드 줄의 `scrollLeft`만 바꾼다 — `scrollIntoView`는 페이지까지 옮긴다.
 */
export function useCardCarousel(count: number): CardCarousel {
    const [index, setIndex] = useState(0);
    /** 사람이 켜거나 끈 값. 손대지 않았으면 `null`이고 움직임 설정을 따른다. */
    const [choice, setChoice] = useState<boolean | null>(null);
    const [isHovered, setHovered] = useState(false);
    const [isFocused, setFocused] = useState(false);
    const [isVisible, setIsVisible] = useState(false);
    const listRef = useRef<HTMLUListElement>(null);
    const chipsRef = useRef<HTMLUListElement>(null);
    const settleRef = useRef<ReturnType<typeof setTimeout>>(undefined);
    /** 코드가 옮기는 중인가. 이때의 스크롤은 사람이 민 것으로 보지 않는다. */
    const isMovingRef = useRef(false);
    const canAnimate = useCanAnimate();
    const isPlaying = choice ?? canAnimate;

    const goTo = useCallback(
        (next: number): void => {
            const target = (next + count) % count;
            setIndex(target);
            const list = listRef.current;
            const card = list?.children[target];
            const first = list?.children[0];
            const chips = chipsRef.current;
            const chip = chips?.children[target];
            const behavior = canAnimate ? 'smooth' : 'auto';
            if (
                list &&
                card instanceof HTMLElement &&
                first instanceof HTMLElement
            ) {
                isMovingRef.current = true;
                list.scrollTo({
                    left: card.offsetLeft - first.offsetLeft,
                    behavior,
                });
            }
            if (chips && chip instanceof HTMLElement) {
                chips.scrollTo({
                    left:
                        chip.offsetLeft -
                        (chips.clientWidth - chip.offsetWidth) / 2,
                    behavior,
                });
            }
        },
        [canAnimate, count]
    );

    const select = useCallback(
        (next: number): void => {
            setChoice(false);
            goTo(next);
        },
        [goTo]
    );

    const advance = useCallback((): void => goTo(index + 1), [goTo, index]);

    const togglePlaying = useCallback(
        (): void => setChoice(!isPlaying),
        [isPlaying]
    );

    const handleTouch = useCallback((): void => {
        isMovingRef.current = false;
    }, []);

    const handleScroll = useCallback((): void => {
        clearTimeout(settleRef.current);
        settleRef.current = setTimeout(() => {
            if (isMovingRef.current) {
                isMovingRef.current = false;
                return;
            }
            const list = listRef.current;
            if (list === null || list.clientWidth === 0) return;
            const nearest = nearestIndex(list);
            if (nearest === index) return;
            setChoice(false);
            setIndex(nearest);
        }, SCROLL_SETTLE_MS);
    }, [index]);

    const handleChipKeyDown = useCallback(
        (event: KeyboardEvent<HTMLElement>): void => {
            const step = STEP_OF_KEY[event.key];
            if (step === undefined) return;
            event.preventDefault();
            const next = (index + step + count) % count;
            select(next);
            chipsRef.current?.children[next]
                ?.querySelector('button')
                ?.focus({ preventScroll: true });
        },
        [count, index, select]
    );

    useEffect(() => {
        const list = listRef.current;
        if (list === null || typeof IntersectionObserver === 'undefined')
            return;
        const observer = new IntersectionObserver(
            entries => setIsVisible(entries.at(-1)?.isIntersecting ?? false),
            { threshold: VISIBLE_RATIO }
        );
        observer.observe(list);
        return () => observer.disconnect();
    }, []);

    useEffect(() => () => clearTimeout(settleRef.current), []);

    return {
        index,
        isPlaying,
        isHeld: isHovered || isFocused || !isVisible,
        listRef,
        chipsRef,
        togglePlaying,
        select,
        advance,
        handleScroll,
        handleTouch,
        handleChipKeyDown,
        setHovered,
        setFocused,
    };
}
