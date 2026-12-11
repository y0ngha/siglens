import { cn } from '@/shared/lib/cn';

export interface ProbabilityBar {
    readonly id: string;
    readonly label: string;
    /** 0~100. 막대 폭이자 오른쪽에 적히는 숫자다. */
    readonly pct: number;
    /** 숫자 대신 적을 문구("5% 미만"). 없으면 `pct`를 적는다. 막대 폭은 항상 `pct`다. */
    readonly pctText?: string | null;
    /** 이미 문장으로 만든 1주 전 값("1주 전 55%"). 없으면 생략. */
    readonly weekAgo: string | null;
}

interface ProbabilityBarsProps {
    readonly bars: readonly ProbabilityBar[];
    /** 거래가 적은 행은 색을 낮춘다. 불투명도를 쓰지 않고 한 단계 낮은 토큰을 쓴다(`DESIGN.md#DS-3`). */
    readonly muted?: boolean;
}

const MAX_PCT = 100;

/**
 * 결과별 확률 막대. 폭은 CSS `width`(%)라 JS 없이 서버 HTML 그대로 보인다. 막대는 장식이고 같은 숫자가 글자로 있어
 * 스크린리더는 `<ul>`의 글자를 읽는다.
 */
export function ProbabilityBars({ bars, muted = false }: ProbabilityBarsProps) {
    return (
        <ul className="mt-2 space-y-2">
            {bars.map(bar => (
                <li key={bar.id}>
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                        <span
                            className={
                                muted
                                    ? 'text-secondary-400'
                                    : 'text-secondary-200'
                            }
                        >
                            {bar.label}
                        </span>
                        <span
                            className={cn(
                                'font-mono tabular-nums',
                                muted
                                    ? 'text-secondary-400'
                                    : 'text-secondary-100'
                            )}
                        >
                            {bar.pctText ?? `${bar.pct}%`}
                        </span>
                    </div>
                    <div
                        aria-hidden="true"
                        className="mt-1 h-2 overflow-hidden rounded-full bg-secondary-700"
                    >
                        <div
                            data-testid="probability-fill"
                            className={cn(
                                'h-full rounded-full',
                                muted ? 'bg-secondary-500' : 'bg-primary-500'
                            )}
                            style={{
                                width: `${Math.min(Math.max(bar.pct, 0), MAX_PCT)}%`,
                            }}
                        />
                    </div>
                    {bar.weekAgo !== null && (
                        <p className="mt-0.5 text-xs text-secondary-400">
                            {bar.weekAgo}
                        </p>
                    )}
                </li>
            ))}
        </ul>
    );
}
