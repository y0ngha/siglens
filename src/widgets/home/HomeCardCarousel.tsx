'use client';

import { useTranslations } from 'next-intl';
import { useId, type ReactNode } from 'react';
import { BUTTON_ICON_GHOST } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { HEADING_SECTION } from '@/shared/lib/typographyStyles';
import { ChevronDownIcon, PauseIcon, PlayIcon } from '@/shared/ui/StrokeIcons';
import { useCardCarousel } from './hooks/useCardCarousel';

/**
 * 가로로 밀리는 줄. 스크롤 막대는 숨긴다. 손으로 미는 폭에서는 화면 옆 여백까지 닿아 다음 카드의 끝이 보이고, `lg`부터는 버튼으로
 * 넘기므로 세 장이 본문 폭에 딱 맞게 선다(4px는 포커스 링이 잘리지 않을 자리).
 */
const SCROLL_ROW =
    '-mx-4 flex overflow-x-auto px-4 [scrollbar-width:none] sm:-mx-6 sm:px-6 lg:-mx-1 lg:px-1 [&::-webkit-scrollbar]:hidden';

/** 멈춤 버튼 둘레의 원. `pathLength`가 1이라 `globals.css`가 반지름을 몰라도 채운다. */
const RING = {
    cx: 22,
    cy: 22,
    r: 17,
    pathLength: 1,
    fill: 'none',
    strokeWidth: 2,
} as const;

/** 보이는 카드의 이름표. */
const CHIP_SHOWN = 'bg-secondary-700 font-semibold text-secondary-50';

/**
 * 맨 앞 카드에서 한 장, 두 장 떨어진 이름표가 "보이는 카드"가 되는 폭 — 카드 폭(`sm` 두 장, `lg` 세 장)과 같은 분기다. 서버 HTML이
 * 폭을 몰라도 첫 페인트부터 맞게 CSS로 정한다.
 */
const CHIP_SHOWN_FROM: Readonly<Record<number, string>> = {
    0: CHIP_SHOWN,
    1: 'sm:bg-secondary-700 sm:font-semibold sm:text-secondary-50',
    2: 'lg:bg-secondary-700 lg:font-semibold lg:text-secondary-50',
};

/** 카드가 모두 한 화면에 보이는 폭에서는 넘길 것이 없어 넘기는 버튼을 감춘다. */
function hiddenWhenAllShown(count: number): string {
    return cn(
        count <= 1 && 'hidden',
        count <= 2 && 'sm:hidden',
        count <= 3 && 'lg:hidden'
    );
}

export interface HomeCardCarouselItem {
    readonly id: string;
    /** 이름표에 적는 종목 이름. */
    readonly name: string;
    /** 서버가 그린 카드. */
    readonly card: ReactNode;
}

interface HomeCardCarouselProps {
    readonly heading: string;
    readonly items: readonly HomeCardCarouselItem[];
}

/**
 * 옆으로 넘기는 카드 줄과 종목 이름표. 저절로 넘어가고, 멈춤 버튼이 제목 옆에 늘 있다(WCAG 2.2.2). 넘기는 규칙은
 * `useCardCarousel`에 있다.
 *
 * 폭마다 보이는 방식이 다르다.
 * - 모바일: 한 장과 다음 장의 끝이 보인다. 한 장씩 넘기고, 지금 이름표가 차오르며 남은 시간을 보인다.
 * - 태블릿과 데스크탑: 두 장, 세 장이 함께 보인다. 보이는 장수만큼 묶어서 넘기고, 보이는 카드의 이름표를 모두 짚는다. 한 이름표만
 *   차오르면 그 카드만 보는 중인 것처럼 읽히므로, 남은 시간은 멈춤 버튼 둘레가 보인다. 마우스로는 밀기 어려워 이전·다음 버튼을 둔다.
 */
export function HomeCardCarousel({ heading, items }: HomeCardCarouselProps) {
    const t = useTranslations('widgets.home.HomeCardCarousel');
    const headingId = useId();
    const { listRef, chipsRef, ...carousel } = useCardCarousel(items.length);
    const whenAllShown = hiddenWhenAllShown(items.length);
    const heldClass = carousel.isHeld && '[animation-play-state:paused]';
    return (
        <section aria-labelledby={headingId}>
            <div className="flex items-center justify-between gap-3">
                <h2 id={headingId} className={HEADING_SECTION}>
                    {heading}
                </h2>
                <div className="flex shrink-0 items-center">
                    <button
                        type="button"
                        aria-label={t('previous')}
                        onClick={() => carousel.turn(-1)}
                        className={cn(
                            BUTTON_ICON_GHOST,
                            'hidden sm:inline-flex',
                            whenAllShown
                        )}
                    >
                        <ChevronDownIcon className="size-5 rotate-90" />
                    </button>
                    <button
                        type="button"
                        aria-pressed={carousel.isPlaying}
                        aria-label={t('autoAdvance')}
                        onClick={carousel.togglePlaying}
                        className={cn(
                            BUTTON_ICON_GHOST,
                            'relative',
                            whenAllShown
                        )}
                    >
                        {carousel.isPlaying && (
                            // 묶음이 바뀔 때마다 key로 새로 그려 처음부터 다시 찬다.
                            <svg
                                key={carousel.index}
                                aria-hidden="true"
                                viewBox="0 0 44 44"
                                className="pointer-events-none absolute inset-0 hidden size-full -rotate-90 sm:block"
                            >
                                <circle
                                    {...RING}
                                    className="stroke-secondary-700"
                                />
                                <circle
                                    {...RING}
                                    data-carousel-timer="ring"
                                    onAnimationEnd={carousel.advance}
                                    className={cn(
                                        'home-card-ring stroke-primary-500',
                                        heldClass
                                    )}
                                />
                            </svg>
                        )}
                        {carousel.isPlaying ? (
                            <PauseIcon className="size-5" />
                        ) : (
                            <PlayIcon className="size-5" />
                        )}
                    </button>
                    <button
                        type="button"
                        aria-label={t('next')}
                        onClick={() => carousel.turn(1)}
                        className={cn(
                            BUTTON_ICON_GHOST,
                            'hidden sm:inline-flex',
                            whenAllShown
                        )}
                    >
                        <ChevronDownIcon className="size-5 -rotate-90" />
                    </button>
                </div>
            </div>
            <ul
                ref={chipsRef}
                aria-label={t('stocks')}
                className={cn(SCROLL_ROW, 'relative gap-2 py-1')}
            >
                {items.map(({ id, name }, position) => {
                    const isFirstShown = position === carousel.index;
                    return (
                        <li key={id} className="shrink-0">
                            <button
                                type="button"
                                // 한 묶음에서 하나만 단다 — 보이는 카드 가운데 맨 앞이다.
                                aria-current={isFirstShown}
                                onClick={() => carousel.select(position)}
                                onKeyDown={event =>
                                    carousel.handleChipKeyDown(event, position)
                                }
                                className={cn(
                                    'relative flex min-h-11 items-center overflow-hidden rounded-full bg-secondary-800 px-4 text-sm font-medium whitespace-nowrap text-secondary-300 hover:text-secondary-100 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none focus-visible:ring-inset',
                                    CHIP_SHOWN_FROM[position - carousel.index]
                                )}
                            >
                                {isFirstShown && carousel.isPlaying && (
                                    <span
                                        aria-hidden="true"
                                        data-carousel-timer="chip"
                                        onAnimationEnd={carousel.advance}
                                        className={cn(
                                            'home-card-timer absolute inset-0 origin-left bg-primary-500/30 sm:hidden',
                                            heldClass
                                        )}
                                    />
                                )}
                                <span className="relative">{name}</span>
                            </button>
                        </li>
                    );
                })}
            </ul>
            {/* 포인터가 올라와 있거나 안쪽 링크에 포커스가 있는 동안은 읽는 중이라 시간을 멈춘다. 래퍼는 배치용이고
                조작은 이름표와 카드 링크가 맡는다. */}
            <div
                role="presentation"
                onPointerDown={carousel.handleTouch}
                onWheel={carousel.handleTouch}
                onPointerEnter={event =>
                    carousel.setHovered(event.pointerType === 'mouse')
                }
                onPointerLeave={() => carousel.setHovered(false)}
                onFocus={() => carousel.setFocused(true)}
                onBlur={() => carousel.setFocused(false)}
            >
                <ul
                    ref={listRef}
                    onScroll={carousel.handleScroll}
                    className={cn(
                        SCROLL_ROW,
                        'relative mt-2 snap-x snap-mandatory scroll-px-4 gap-3 pb-2 sm:scroll-px-6 lg:scroll-px-1'
                    )}
                >
                    {items.map(({ id, card }) => (
                        <li
                            key={id}
                            className="w-[88%] shrink-0 snap-start sm:w-[calc((100%-0.75rem)/2)] lg:w-[calc((100%-1.5rem)/3)]"
                        >
                            {card}
                        </li>
                    ))}
                </ul>
            </div>
        </section>
    );
}
