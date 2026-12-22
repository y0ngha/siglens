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

type Direction = -1 | 1;

const STEP_OF_KEY: Readonly<Record<string, Direction>> = {
    ArrowLeft: -1,
    ArrowRight: 1,
};

/** {@link useCardCarousel}의 결과. */
export interface CardCarousel {
    /** 보이는 카드 가운데 맨 앞 카드의 순번. */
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
    /** 이전(-1)·다음(1) 버튼. 보이는 장수만큼 옮기고, 사람이 고른 것이라 넘기기를 멈춘다. */
    turn: (direction: Direction) => void;
    /** 시간이 다 찼다 — 보이는 장수만큼 다음으로 넘긴다(끝이면 처음으로). */
    advance: () => void;
    handleScroll: () => void;
    /** 사람이 카드 줄을 만지기 시작했다. 이 뒤의 스크롤은 저절로 넘긴 것이 아니다. */
    handleTouch: () => void;
    /** 방향키로 옆 이름표로 간다. `position`은 키를 누른 이름표의 순번이다(여러 장이 보이면 `index`와 다를 수 있다). */
    handleChipKeyDown: (
        event: KeyboardEvent<HTMLElement>,
        position: number
    ) => void;
    setHovered: (isHovered: boolean) => void;
    setFocused: (isFocused: boolean) => void;
}

/**
 * 한 화면에 다 보이는 카드 수. 카드 폭은 CSS가 정하므로(모바일 한 장, 태블릿 두 장, 데스크탑 세 장) 그려진 크기에서 읽는다.
 */
function shownCount(list: HTMLElement | null): number {
    const card = list?.children[0];
    if (list === null || !(card instanceof HTMLElement)) return 1;
    if (card.offsetWidth === 0) return 1;
    return Math.max(1, Math.floor(list.clientWidth / card.offsetWidth));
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
 * 저절로 넘어가는 카드 줄. 시간은 화면의 채움 애니메이션이 재고(`advance`), 이 훅은 자리와 멈춤을 맡는다.
 *
 * - 한 번에 보이는 장수만큼 묶어서 넘긴다. 세 장이 보이는데 한 장씩 밀면 이미 읽은 두 장이 그대로 남는다. 마지막 묶음이 모자라면
 *   끝에 맞춰 앞 카드와 겹친다.
 * - 이름표 누름, 이전·다음 버튼, 방향키, 옆으로 밀기는 사람이 고른 것이라 넘기기를 멈춘다. 위아래로 화면을 내리는 것은 아니다.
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

    /** `next`가 맨 앞에 오게 옮긴다. 뒤에 남은 카드가 모자라면 마지막 묶음에 맞춘다. */
    const goTo = useCallback(
        (next: number): void => {
            const list = listRef.current;
            const shown = shownCount(list);
            const target = Math.max(0, Math.min(next, count - shown));
            setIndex(target);
            const card = list?.children[target];
            const first = list?.children[0];
            const chips = chipsRef.current;
            const chip = chips?.children[target];
            const lastChip =
                chips?.children[Math.min(target + shown, count) - 1];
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
            if (
                chips &&
                chip instanceof HTMLElement &&
                lastChip instanceof HTMLElement
            ) {
                // 보이는 카드들의 이름표 묶음을 가운데에 둔다.
                const end = lastChip.offsetLeft + lastChip.offsetWidth;
                chips.scrollTo({
                    left: (chip.offsetLeft + end - chips.clientWidth) / 2,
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

    /** 보이는 장수만큼 옮긴다. 끝에서 더 가면 처음으로, 처음에서 더 가면 끝으로 돈다. */
    const step = useCallback(
        (direction: Direction): void => {
            const shown = shownCount(listRef.current);
            const last = Math.max(0, count - shown);
            if (direction === 1) goTo(index >= last ? 0 : index + shown);
            else goTo(index === 0 ? last : index - shown);
        },
        [count, goTo, index]
    );

    const advance = useCallback((): void => step(1), [step]);

    const turn = useCallback(
        (direction: Direction): void => {
            setChoice(false);
            step(direction);
        },
        [step]
    );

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
        (event: KeyboardEvent<HTMLElement>, position: number): void => {
            const direction = STEP_OF_KEY[event.key];
            if (direction === undefined) return;
            event.preventDefault();
            const next = (position + direction + count) % count;
            select(next);
            chipsRef.current?.children[next]
                ?.querySelector('button')
                ?.focus({ preventScroll: true });
        },
        [count, select]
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

    // 폰을 눕히는 것처럼 폭이 바뀌어 보이는 장수가 늘면, 끝 카드를 가리키던 순번을 마지막 묶음의 맨 앞으로 당긴다. 자리는 브라우저가
    // 스냅 지점에 다시 맞춘다.
    useEffect(() => {
        const list = listRef.current;
        if (list === null || typeof ResizeObserver === 'undefined') return;
        const observer = new ResizeObserver(() =>
            setIndex(current =>
                Math.max(0, Math.min(current, count - shownCount(list)))
            )
        );
        observer.observe(list);
        return () => observer.disconnect();
    }, [count]);

    useEffect(() => () => clearTimeout(settleRef.current), []);

    return {
        index,
        isPlaying,
        isHeld: isHovered || isFocused || !isVisible,
        listRef,
        chipsRef,
        togglePlaying,
        select,
        turn,
        advance,
        handleScroll,
        handleTouch,
        handleChipKeyDown,
        setHovered,
        setFocused,
    };
}
