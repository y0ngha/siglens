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
import { contrast, readThemes } from '@/__tests__/guards/support/tokenContrast';
import { CHART_COLORS_RAW_DARK } from '@/shared/lib/chartColors';
import koMessages from '../../../../messages/ko.json';
import { HeroIllustration } from '../HeroIllustration';

/** 선에서 이름표를 띄우는 거리(px). 컴포넌트의 비공개 상수와 같은 값을 여기서 고정한다. */
const LABEL_OFFSET_PX = 4;

/** 이름표 글자·칩 색의 정본은 globals.css `@theme`의 `--color-hero-*`다. 값을 복사하지 않고 읽는다. */
const heroTokens = () => {
    const { dark, light } = readThemes();
    return { dark, light };
};

const svgSource = readFileSync(
    join(process.cwd(), 'public/hero-levels-v3.svg'),
    'utf8'
);
const svgY = (pattern: RegExp): number => {
    const match = pattern.exec(svgSource);
    if (match === null) throw new Error(`SVG에서 ${pattern}를 찾지 못했다`);
    return Number(match[1]);
};
const viewBoxHeight = Number(/viewBox="0 0 \d+ (\d+)"/.exec(svgSource)?.[1]);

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

        it('저항선·지지 구간·흐름이 깨지는 가격 세 개를 번역된 글자로 그린다', () => {
            render(<HeroIllustration />);

            expect(labels().map(el => el.textContent)).toEqual([
                '저항선',
                '지지 구간',
                '흐름이 깨지는 가격',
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

            // 기대 위치는 SVG 파일에서 읽는다: 저항선(실선 stroke-width 2), 지지 띠(rect), 무효화(점선).
            const resistanceY = svgY(
                /<line[^>]*y1="([\d.]+)"[^>]*stroke-width="2"\/>/
            );
            const bandTop = svgY(
                /<rect[^>]*y="([\d.]+)"[^>]*fill-opacity="0\.\d+"/
            );
            const bandHeight = svgY(
                /<rect[^>]*y="[\d.]+"[^>]*height="([\d.]+)"[^>]*fill-opacity/
            );
            const invalidationY = svgY(
                /<line[^>]*y1="([\d.]+)"[^>]*stroke-dasharray="10 8"/
            );
            const percentOf = (y: number) => (y / viewBoxHeight) * 100;
            expect(byKind('resistance').style.top).toBe(
                `calc(${percentOf(resistanceY)}% - ${LABEL_OFFSET_PX}px)`
            );
            expect(byKind('support').style.top).toBe(
                `${percentOf(bandTop + bandHeight / 2)}%`
            );
            expect(byKind('invalidation').style.top).toBe(
                `calc(${percentOf(invalidationY)}% + ${LABEL_OFFSET_PX}px)`
            );
            expect(byKind('resistance')).toHaveClass('-translate-y-full');
            expect(byKind('support')).toHaveClass('-translate-y-1/2');
            expect(byKind('invalidation')).not.toHaveClass(
                '-translate-y-full',
                '-translate-y-1/2'
            );
        });

        it('글자 색과 칩 배경은 고정 표면 토큰 클래스이고 칩은 불투명하다', () => {
            render(<HeroIllustration />);

            expect(byKind('resistance')).toHaveClass('text-hero-label-danger');
            expect(byKind('support')).toHaveClass('text-hero-label-support');
            expect(byKind('invalidation')).toHaveClass(
                'text-hero-label-danger'
            );
            for (const el of labels()) {
                expect(el).toHaveClass('bg-hero-chip-surface');
                expect(el.className).not.toMatch(/bg-hero-chip-surface\//);
                expect(el.className).not.toMatch(/bg-slate-|#[0-9a-f]{3,6}/i);
                expect(el.style.color).toBe('');
            }
        });

        it('글자 색 토큰은 칩 배경 위에서 7:1 이상이다(globals.css 값으로 잰다)', () => {
            const { dark, light } = heroTokens();
            const chip = dark.get('--color-hero-chip-surface') as string;
            for (const name of [
                '--color-hero-label-support',
                '--color-hero-label-danger',
            ]) {
                const tint = dark.get(name) as string;
                expect(contrast(tint, chip)).toBeGreaterThanOrEqual(7);
                // 고정 토큰이라 라이트 테마에서도 같은 값이다(라이트 블록이 뒤집지 않는다).
                expect(light.get(name)).toBe(tint);
            }
            expect(light.get('--color-hero-chip-surface')).toBe(chip);
        });

        it('이름표는 이미지 높이를 바꾸지 않도록 절대 배치다', () => {
            render(<HeroIllustration />);

            for (const el of labels()) {
                expect(el).toHaveClass('absolute');
            }
        });
    });

    it('대체 텍스트가 지지 구간·저항선·흐름이 깨지는 가격을 말한다', () => {
        render(<HeroIllustration />);

        const alt = koMessages.widgets.home.HeroIllustration.alt;
        expect(screen.getByRole('img')).toHaveAttribute('aria-label', alt);
        expect(alt).toContain('지지');
        expect(alt).toContain('저항선');
        expect(alt).toContain('흐름이 깨지는 가격');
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
