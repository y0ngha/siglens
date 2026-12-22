'use client';

import { useTranslations } from 'next-intl';
import { useId, type ReactNode } from 'react';
import { BUTTON_ICON_GHOST } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { HEADING_SECTION } from '@/shared/lib/typographyStyles';
import { PauseIcon, PlayIcon } from '@/shared/ui/StrokeIcons';
import { useCardCarousel } from './hooks/useCardCarousel';

/** 가로로 밀리는 줄. 화면 옆 여백까지 닿게 넓히고 스크롤 막대는 숨긴다. */
const SCROLL_ROW =
    '-mx-4 flex overflow-x-auto px-4 [scrollbar-width:none] sm:-mx-6 sm:px-6 [&::-webkit-scrollbar]:hidden';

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
 * 옆으로 넘기는 카드 줄과 종목 이름표. 6초마다 저절로 넘어가고, 멈춤 버튼이 제목 옆에 늘 있다(WCAG 2.2.2). 모바일은 한 장과
 * 다음 장의 끝이, 데스크탑은 세 장이 보인다. 넘기는 규칙은 `useCardCarousel`에 있다.
 */
export function HomeCardCarousel({ heading, items }: HomeCardCarouselProps) {
    const t = useTranslations('widgets.home.HomeCardCarousel');
    const headingId = useId();
    const { listRef, chipsRef, ...carousel } = useCardCarousel(items.length);
    return (
        <section aria-labelledby={headingId}>
            <div className="flex items-center justify-between gap-3">
                <h2 id={headingId} className={HEADING_SECTION}>
                    {heading}
                </h2>
                <button
                    type="button"
                    aria-pressed={carousel.isPlaying}
                    aria-label={t('autoAdvance')}
                    onClick={carousel.togglePlaying}
                    className={BUTTON_ICON_GHOST}
                >
                    {carousel.isPlaying ? (
                        <PauseIcon className="size-5" />
                    ) : (
                        <PlayIcon className="size-5" />
                    )}
                </button>
            </div>
            <ul
                ref={chipsRef}
                aria-label={t('stocks')}
                className={cn(SCROLL_ROW, 'relative gap-2 py-1')}
            >
                {items.map(({ id, name }, index) => {
                    const isCurrent = index === carousel.index;
                    return (
                        <li key={id} className="shrink-0">
                            <button
                                type="button"
                                aria-current={isCurrent}
                                onClick={() => carousel.select(index)}
                                onKeyDown={carousel.handleChipKeyDown}
                                className={cn(
                                    'relative flex min-h-11 items-center overflow-hidden rounded-full px-4 text-sm font-medium whitespace-nowrap focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none focus-visible:ring-inset',
                                    isCurrent
                                        ? 'bg-secondary-700 font-semibold text-secondary-50'
                                        : 'bg-secondary-800 text-secondary-300 hover:text-secondary-100'
                                )}
                            >
                                {isCurrent && carousel.isPlaying && (
                                    <span
                                        aria-hidden="true"
                                        data-carousel-timer=""
                                        onAnimationEnd={carousel.advance}
                                        className={cn(
                                            'home-card-timer absolute inset-0 origin-left bg-primary-500/30',
                                            carousel.isHeld &&
                                                '[animation-play-state:paused]'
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
                        'relative mt-2 snap-x snap-mandatory scroll-px-4 gap-3 pb-2 sm:scroll-px-6'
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
