import { cn } from '@/shared/lib/cn';
import type { HomeCardFacts } from '../_lib/homeCardFacts';

const WIDTH = 300;
const HEIGHT = 56;
/** 선 굵기가 위아래에서 잘리지 않게 두는 여백. */
const PADDING = 4;

interface HomeCardChartProps {
    readonly facts: HomeCardFacts;
    /** 색으로 짚을 마지막 봉 수(0이면 없음). */
    readonly highlightBars: number;
    readonly className?: string;
}

/** 끝점 지름(px). */
const LAST_POINT_SIZE = 7;

/**
 * 카드의 3개월 흐름 선. 문장이 말하는 구간만 등락 색으로 짚고, 골든·데드크로스 카드는 두 평균선을 함께 그린다. 마지막 봉에는 점을 찍는다.
 * 장식이라 보조기술에는 숨긴다 — 같은 내용을 문장과 수치가 말한다.
 */
export function HomeCardChart({
    facts,
    highlightBars,
    className,
}: HomeCardChartProps) {
    const { closes, averages } = facts;
    if (closes.length < 2) return null;
    const drawn = [
        ...closes,
        ...(averages?.fast ?? []),
        ...(averages?.slow ?? []),
    ].filter((value): value is number => value !== null);
    const low = Math.min(...drawn);
    const span = Math.max(...drawn) - low || 1;
    // 평균선은 종가와 끝을 맞춘다(길이가 짧을 수 있다).
    const pointsOf = (series: readonly (number | null)[], from = 0): string => {
        const offset = closes.length - series.length;
        return series
            .flatMap((value, index) => {
                if (value === null || index < from) return [];
                const x = ((index + offset) / (closes.length - 1)) * WIDTH;
                const y =
                    HEIGHT -
                    PADDING -
                    ((value - low) / span) * (HEIGHT - PADDING * 2);
                return [`${x.toFixed(1)},${y.toFixed(1)}`];
            })
            .join(' ');
    };
    const start = closes.length - 1 - highlightBars;
    const rises = (closes.at(-1) ?? 0) >= (closes[start] ?? 0);
    const isHighlighted = averages === null && highlightBars > 0 && start >= 0;
    const highlightColor = rises
        ? 'stroke-chart-bullish'
        : 'stroke-chart-bearish';
    const line = {
        fill: 'none',
        strokeLinejoin: 'round',
        strokeLinecap: 'round',
        vectorEffect: 'non-scaling-stroke',
    } as const;
    return (
        <svg
            aria-hidden="true"
            viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
            preserveAspectRatio="none"
            className={cn('h-14 w-full overflow-visible', className)}
        >
            <polyline
                {...line}
                points={pointsOf(closes)}
                strokeWidth={1.5}
                className="stroke-secondary-400"
            />
            {averages !== null && (
                <>
                    <polyline
                        {...line}
                        points={pointsOf(averages.slow)}
                        strokeWidth={1.5}
                        className="stroke-secondary-500"
                    />
                    <polyline
                        {...line}
                        points={pointsOf(averages.fast)}
                        strokeWidth={2}
                        className="stroke-primary-400"
                    />
                </>
            )}
            {isHighlighted && (
                <polyline
                    {...line}
                    points={pointsOf(closes, start)}
                    strokeWidth={2.5}
                    className={highlightColor}
                />
            )}
            {/* 원이 아니라 길이가 거의 없는 둥근 획이다 — 가로로 늘어난 그림에서도 점이 찌그러지지 않는다. */}
            <path
                {...line}
                d={`M${pointsOf(closes, closes.length - 1)}h0.01`}
                strokeWidth={LAST_POINT_SIZE}
                className={
                    isHighlighted ? highlightColor : 'stroke-secondary-300'
                }
            />
        </svg>
    );
}
