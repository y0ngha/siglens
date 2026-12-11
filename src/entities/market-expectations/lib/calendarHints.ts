import type { ExpectationReflection } from '@y0ngha/siglens-core';
import {
    matchCalendarEvent,
    subjectPrefix,
    type CalendarRowKey,
} from '@/entities/market-expectations/lib/calendarEventMatch';
import type {
    ExpectationRowModel,
    ExpectationsDisplay,
    OutcomeBarModel,
    OutcomeLabelSpec,
} from '@/entities/market-expectations/lib/displayModel';
import { MS_PER_DAY } from '@/shared/config/time';

/**
 * 경제 캘린더 행에 붙는 시장 기대 한 줄(`/economy`). 시장 기대 화면 값(`ExpectationsDisplay`)에서 파생하므로 화면과 같은
 * 데이터 캐시를 읽고 값이 어긋나지 않는다. 문장은 여기 없다(화면 계층이 카탈로그로 만든다).
 *
 * 말할 수 있는 범위(`ExpectationRowModel.reflection`과 같다): 금리 선물만 `reflection`을 갖고("가격에 반영"), 예측시장은
 * 확률만 있다("참가자 전망").
 */
export interface CalendarHint {
    /** 캘린더 이름을 고르는 접두사. `fomc`이거나 `calendarEventMatch`의 지표 접두사(`cpi`, `payrolls`…). */
    readonly prefix: string;
    /** 결과가 정해지는 시각 ISO. 캘린더 행과 이틀 안이어야 이어진다. */
    readonly resolvesAt: string;
    readonly label: OutcomeLabelSpec;
    /** 5%p 단위(0~100). */
    readonly pct: number;
    readonly sourceKind: 'futures' | 'prediction_market';
    /** 금리 선물 줄에만 값이 있다. */
    readonly reflection: ExpectationReflection | null;
}

/** FMP 캘린더의 연준 금리 결정 이름(`Fed Interest Rate Decision`). 결과가 금리 수준이라 `calendarEventMatch`에는 없다. */
const FOMC_CALENDAR_NAME = /^Fed Interest Rate Decision/;
const FOMC_PREFIX = 'fomc';
/** 캘린더 발표 시각과 정산 시각의 허용 거리(`calendarEventMatch`와 같은 이틀). */
const MATCH_TOLERANCE_MS = 2 * MS_PER_DAY;

function topBar(bars: readonly OutcomeBarModel[]): OutcomeBarModel | null {
    return bars.toSorted((a, b) => b.pct - a.pct)[0] ?? null;
}

function prefixOf(row: ExpectationRowModel): string | null {
    if (row.subject === undefined) return null;
    switch (row.meaning.kind) {
        case 'fomc':
            return FOMC_PREFIX;
        case 'macro':
        case 'gdp':
            return subjectPrefix(row.subject);
        default:
            return null;
    }
}

function hintOf(row: ExpectationRowModel): CalendarHint | null {
    const prefix = prefixOf(row);
    if (
        prefix === null ||
        row.thin ||
        row.value.kind !== 'outcomes' ||
        row.resolvesAt === null ||
        row.resolvesAt === undefined
    ) {
        return null;
    }
    const top = topBar(row.value.bars);
    if (
        top === null ||
        (row.sourceKind !== 'futures' && row.sourceKind !== 'prediction_market')
    ) {
        return null;
    }
    return {
        prefix,
        resolvesAt: row.resolvesAt,
        label: top.label,
        pct: top.pct,
        sourceKind: row.sourceKind,
        reflection: row.sourceKind === 'futures' ? row.reflection : null,
    };
}

/**
 * 금리 결정과 물가·고용·GDP 행에서 최상위 결과 한 줄씩을 뽑는다. 같은 회의에 선물 줄과 예측시장 줄이 둘 다 있으면 선물이
 * 정본이라 하나만 남긴다. 얇은 시장은 뽑지 않는다(결론처럼 읽히면 안 된다).
 */
export function buildCalendarHints(
    display: ExpectationsDisplay | null
): CalendarHint[] {
    const rows =
        display?.sections
            .filter(section => section.id === 'rates' || section.id === 'macro')
            .flatMap(section => section.rows) ?? [];
    const hints = rows.flatMap(row => {
        const hint = hintOf(row);
        return hint === null ? [] : [hint];
    });
    return hints.filter(
        hint =>
            hint.sourceKind === 'futures' ||
            !hints.some(
                other =>
                    other.sourceKind === 'futures' &&
                    other.prefix === hint.prefix &&
                    other.resolvesAt.slice(0, 10) ===
                        hint.resolvesAt.slice(0, 10)
            )
    );
}

function matches(hint: CalendarHint, row: CalendarRowKey): boolean {
    const resolves = new Date(hint.resolvesAt);
    if (!Number.isFinite(resolves.getTime())) return false;
    if (hint.prefix !== FOMC_PREFIX) {
        return matchCalendarEvent(`${hint.prefix}:`, resolves, [row]) !== null;
    }
    const at = new Date(`${row.dateEt.replace(' ', 'T')}Z`);
    return (
        FOMC_CALENDAR_NAME.test(row.event) &&
        Number.isFinite(at.getTime()) &&
        Math.abs(at.getTime() - resolves.getTime()) <= MATCH_TOLERANCE_MS
    );
}

/** 캘린더 행(이름·시각)에 이어지는 시장 기대 한 줄. 없으면 `null`이라 행은 그대로 그린다. */
export function hintForCalendarRow(
    hints: readonly CalendarHint[],
    row: CalendarRowKey
): CalendarHint | null {
    const at = Date.parse(`${row.dateEt.replace(' ', 'T')}Z`);
    return (
        hints
            .filter(hint => matches(hint, row))
            .toSorted(
                (a, b) =>
                    Math.abs(Date.parse(a.resolvesAt) - at) -
                    Math.abs(Date.parse(b.resolvesAt) - at)
            )[0] ?? null
    );
}
