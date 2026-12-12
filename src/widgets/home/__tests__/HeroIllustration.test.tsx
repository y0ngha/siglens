vi.mock('next/image', () => ({
    default: (props: Record<string, unknown>) => (
        <span
            role="img"
            data-src={props.src as string}
            aria-label={props.alt as string}
            data-width={props.width as number}
            data-height={props.height as number}
            className={props.className as string}
            data-preload={String(props.preload)}
            data-legacy-priority={String(props.priority)}
            data-fetch-priority={props.fetchPriority as string}
        />
    ),
}));

import { render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CHART_COLORS_RAW_DARK } from '@/shared/lib/chartColors';
import koMessages from '../../../../messages/ko.json';
import { HeroIllustration } from '../HeroIllustration';

/** 선에서 이름표를 띄우는 거리(px)와 이름표 글자 색. 컴포넌트의 비공개 상수와 같은 값을 여기서 고정한다. */
const LABEL_OFFSET_PX = 4;
const LABEL_TEXT_COLOR = {
    resistance: '#ff9e9a',
    support: '#80cbc4',
    invalidation: '#ff9e9a',
} as const;

const channel = (hex: string, i: number) => parseInt(hex.slice(i, i + 2), 16);
const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map(i => {
        const v = channel(hex, i) / 255;
        return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
};

describe('HeroIllustration', () => {
    it('renders an image with the correct src', () => {
        render(<HeroIllustration />);

        const img = screen.getByRole('img');
        expect(img).toHaveAttribute('data-src', '/hero-levels-v3.svg');
    });

    it('has a descriptive alt text', () => {
        render(<HeroIllustration />);

        const img = screen.getByRole('img');
        expect(img).toHaveAttribute(
            'aria-label',
            expect.stringContaining('캔들 차트')
        );
    });

    it('uses preload (not the deprecated priority) and fetchPriority for LCP optimization', () => {
        render(<HeroIllustration />);

        const img = screen.getByRole('img');
        expect(img).toHaveAttribute('data-preload', 'true');
        expect(img).toHaveAttribute('data-legacy-priority', 'undefined');
        expect(img).toHaveAttribute('data-fetch-priority', 'high');
    });

    it('applies the passed className to the wrapper that anchors the labels', () => {
        const { container } = render(
            <HeroIllustration className="custom-class" />
        );

        expect(container.firstElementChild).toHaveClass(
            'custom-class',
            'relative'
        );
    });

    describe('선 이름표', () => {
        const labels = () =>
            [
                ...document.querySelectorAll('[data-hero-label]'),
            ] as HTMLElement[];
        const byKind = (kind: string) =>
            labels().find(el => el.dataset.heroLabel === kind) as HTMLElement;
        const home = koMessages.widgets.home.HeroIllustration;

        it('저항선·지지 구간·무효화 기준 세 개를 번역된 글자로 그린다', () => {
            render(<HeroIllustration />);

            expect(labels().map(el => el.textContent)).toEqual([
                '저항선',
                '지지 구간',
                '무효화 기준',
            ]);
            expect(byKind('resistance')).toHaveTextContent(home.resistance);
            expect(byKind('support')).toHaveTextContent(home.support);
            expect(byKind('invalidation')).toHaveTextContent(home.invalidation);
        });

        it('이름표 묶음은 스크린 리더에 숨기고 이미지는 접근 가능한 채로 둔다', () => {
            render(<HeroIllustration />);

            const group = byKind('resistance').parentElement as HTMLElement;
            expect(group).toHaveAttribute('aria-hidden', 'true');
            expect(group).toContainElement(byKind('support'));
            expect(group).toContainElement(byKind('invalidation'));
            expect(screen.getByRole('img')).toBeInTheDocument();
        });

        it('SVG 선과 같은 높이(%)에 얹는다: 저항선 위, 지지 띠 가운데, 무효화 점선 아래', () => {
            render(<HeroIllustration />);

            // SVG(viewBox 800x500)의 선 y: 저항선 124, 지지 띠 338~368, 무효화 점선 414.
            const percentOf = (y: number) => (y / 500) * 100;
            const supportMidY = (338 + 368) / 2;
            expect(byKind('resistance').style.top).toBe(
                `calc(${percentOf(124)}% - ${LABEL_OFFSET_PX}px)`
            );
            expect(byKind('support').style.top).toBe(
                `${percentOf(supportMidY)}%`
            );
            expect(byKind('invalidation').style.top).toBe(
                `calc(${percentOf(414)}% + ${LABEL_OFFSET_PX}px)`
            );
            expect(byKind('resistance')).toHaveClass('-translate-y-full');
            expect(byKind('support')).toHaveClass('-translate-y-1/2');
            expect(byKind('invalidation')).not.toHaveClass(
                '-translate-y-full',
                '-translate-y-1/2'
            );
        });

        /**
         * 칩 배경 bg-slate-900(#0f172a) 위 대비를 7:1 이상으로 맞춘 선 색의 밝은 틴트.
         * 칩은 불투명해야 밑그림 선·캔들과 섞여 대비가 깎이지 않는다.
         */
        it('글자 색은 선 색의 밝은 틴트이고 칩 배경은 불투명하다', () => {
            render(<HeroIllustration />);

            expect(byKind('resistance').style.color).toBe(
                LABEL_TEXT_COLOR.resistance
            );
            expect(byKind('support').style.color).toBe(
                LABEL_TEXT_COLOR.support
            );
            expect(byKind('invalidation').style.color).toBe(
                LABEL_TEXT_COLOR.invalidation
            );
            for (const el of labels()) {
                expect(el).toHaveClass('bg-slate-900');
                expect(el.className).not.toMatch(/bg-slate-900\//);
            }
        });

        it('글자 색은 칩 배경 위에서 7:1 이상이다', () => {
            for (const color of Object.values(LABEL_TEXT_COLOR)) {
                expect(contrast(color, '#0f172a')).toBeGreaterThanOrEqual(7);
            }
        });

        it('이름표는 이미지 높이를 바꾸지 않도록 절대 배치다', () => {
            render(<HeroIllustration />);

            for (const el of labels()) {
                expect(el).toHaveClass('absolute');
            }
        });
    });

    it('대체 텍스트가 지지 구간·저항선·무효화 기준을 말한다', () => {
        render(<HeroIllustration />);

        const alt = koMessages.widgets.home.HeroIllustration.alt;
        expect(screen.getByRole('img')).toHaveAttribute('aria-label', alt);
        expect(alt).toContain('지지');
        expect(alt).toContain('저항선');
        expect(alt).toContain('무효화 기준');
    });

    describe('public/hero-levels-v3.svg', () => {
        const svg = readFileSync(
            join(process.cwd(), 'public/hero-levels-v3.svg'),
            'utf8'
        );
        // 캔들 그룹: 심지(line)와 몸통(rect)만 담긴 `<g stroke-linecap="round">` 블록.
        const candleGroup =
            /<g stroke-linecap="round">([\s\S]*?)<\/g>/.exec(svg)?.[1] ?? '';

        it('상승 캔들은 실제 차트의 bullish 토큰, 하락 캔들은 bearish 토큰을 쓴다', () => {
            expect(candleGroup).toContain(CHART_COLORS_RAW_DARK.bullish);
            expect(candleGroup).toContain(CHART_COLORS_RAW_DARK.bearish);
        });

        it('캔들에 파란색(상승 색으로 쓰던 #3b82f6)을 쓰지 않는다', () => {
            expect(candleGroup).not.toMatch(/#3b82f6/i);
        });

        it('지지 띠는 supportLine, 저항선은 resistanceLine, 점선 무효화 기준은 actionStopLoss 색이다', () => {
            expect(svg).toMatch(
                new RegExp(
                    `<rect[^>]*fill="${CHART_COLORS_RAW_DARK.supportLine}"[^>]*fill-opacity`
                )
            );
            expect(svg).toMatch(
                new RegExp(
                    `<line[^>]*stroke="${CHART_COLORS_RAW_DARK.resistanceLine}"[^>]*stroke-width="2"/>`
                )
            );
            expect(svg).toMatch(
                new RegExp(
                    `<line[^>]*stroke="${CHART_COLORS_RAW_DARK.actionStopLoss}"[^>]*stroke-dasharray="10 8"/>`
                )
            );
        });

        /**
         * 지지 띠 가장자리 선과 띠 채움의 투명도. 패널(#1e293b~#0f172a) 위에서 가장자리 선은
         * 불투명도 1일 때 5.6:1(띠 위 4.4:1)이지만 0.7이면 띠 위 2.7:1로 3:1 아래라 1로 고정한다.
         * 띠 채움은 0.16을 넘기면 가장자리 선과의 대비가 3:1에 가까워진다.
         */
        it('지지 띠 가장자리 선은 불투명(1)이고 채움은 0.16 이하다', () => {
            const edges = [
                ...svg.matchAll(
                    new RegExp(
                        `<line[^>]*stroke="${CHART_COLORS_RAW_DARK.supportLine}"[^>]*stroke-opacity="([\\d.]+)"`,
                        'g'
                    )
                ),
            ];
            expect(edges).toHaveLength(2);
            expect(edges.every(match => match[1] === '1')).toBe(true);

            const fill = /<rect[^>]*fill-opacity="([\d.]+)"/.exec(svg)?.[1];
            expect(Number(fill)).toBeLessThanOrEqual(0.16);
        });

        it('지어낸 종목명·가격·등락률·지표 이름이 없다(글자 요소 없음)', () => {
            expect(svg).not.toMatch(/<text\b/);
            expect(svg).not.toMatch(/AAPL|GoldenCross|RSI|%/);
        });
    });
});
