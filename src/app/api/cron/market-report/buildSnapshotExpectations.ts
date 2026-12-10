import type {
    SnapshotExpectationRow,
    SnapshotExpectations,
} from '@/entities/market-article/model';
import { INDEXABLE_MAX_AGE_HOURS } from '@/entities/market-expectations/lib/buildExpectationsDisplay';
import type {
    DisplaySection,
    ExpectationRowModel,
    ExpectationsDisplay,
    OutcomeBarModel,
} from '@/entities/market-expectations/lib/displayModel';
import { fomcDecisionInstant } from '@/shared/config/fomcSchedule';
import { MS_PER_HOUR } from '@/shared/config/time';

/** 한 줄에 싣는 결과 수 상한. 확률이 큰 쪽부터 남기고 순서는 화면과 같게 둔다. */
const MAX_OUTCOMES_PER_ROW = 4;

/** CPI 계열(전월·전년·근원)은 한 가족으로 보고 가장 가까운 발표 하나만 싣는다. */
const CPI_SERIES: ReadonlySet<string> = new Set([
    'cpi',
    'cpiYoy',
    'coreCpiYoy',
]);

function topOutcomes(
    bars: readonly OutcomeBarModel[]
): SnapshotExpectationRow['outcomes'] {
    const kept = new Set(
        bars.toSorted((a, b) => b.pct - a.pct).slice(0, MAX_OUTCOMES_PER_ROW)
    );
    return bars
        .filter(bar => kept.has(bar))
        .map(bar => ({ label: bar.label, pct: bar.pct }));
}

/**
 * 글 한 줄로 옮길 수 있는 행인가: 결과가 있는 분포이고 거래가 충분하며 아직 신선하다. 거래가 적은 행은 화면도 결론에
 * 쓰지 않는다. 오래된 값(26시간 넘음)은 "지금 시장이 기대하는 것"으로 쓸 수 없다.
 */
function usable(row: ExpectationRowModel, now: Date): boolean {
    return (
        row.value.kind === 'outcomes' &&
        row.value.bars.length > 0 &&
        !row.thin &&
        now.getTime() - Date.parse(row.asOf) <
            INDEXABLE_MAX_AGE_HOURS * MS_PER_HOUR
    );
}

function toRow(row: ExpectationRowModel): SnapshotExpectationRow[] {
    if (row.value.kind !== 'outcomes') return [];
    if (row.sourceKind !== 'futures' && row.sourceKind !== 'prediction_market')
        return [];
    return [
        {
            meaning: row.meaning,
            sourceKind: row.sourceKind,
            // "반영" 판정은 선물에만 있다. 예측시장 줄에는 값이 있어도 싣지 않는다.
            reflection: row.sourceKind === 'futures' ? row.reflection : null,
            outcomes: topOutcomes(row.value.bars),
            asOf: row.asOf,
        },
    ];
}

function sectionRows(
    display: ExpectationsDisplay,
    id: DisplaySection['id']
): readonly ExpectationRowModel[] {
    return display.sections.find(section => section.id === id)?.rows ?? [];
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * 다음 FOMC: 가장 이른 결정일의 선물 줄과 예측시장 줄. 뒤 회의의 누적 경로(`fomcAfter`)는 "그 회의의 결정"이 아니라 싣지
 * 않는다. 성명(ET 14:00)이 이미 난 회의는 "다음"이 아니다 — 기준 시각은 `now`와 줄들의 가장 늦은 `asOf` 중 늦은 쪽이라,
 * 시계가 뒤처져도 받은 값보다 앞선 회의를 고르지 않는다.
 */
function nextFomcRows(
    rows: readonly ExpectationRowModel[],
    now: Date
): ExpectationRowModel[] {
    const usableRows = rows.filter(
        row => row.meaning.kind === 'fomc' && usable(row, now)
    );
    const cutoff = Math.max(
        now.getTime(),
        ...usableRows.map(row => Date.parse(row.asOf))
    );
    const meetings = usableRows.filter(
        row =>
            row.meaning.kind === 'fomc' &&
            ISO_DATE.test(row.meaning.date) &&
            fomcDecisionInstant(row.meaning.date).getTime() > cutoff
    );
    const dates = meetings.flatMap(row =>
        row.meaning.kind === 'fomc' ? [row.meaning.date] : []
    );
    const next = dates.toSorted()[0];
    return meetings
        .filter(row => row.meaning.kind === 'fomc' && row.meaning.date === next)
        .toSorted(
            (a, b) =>
                Number(b.sourceKind === 'futures') -
                Number(a.sourceKind === 'futures')
        );
}

/** 다음 CPI와 다음 고용 발표의 예측시장 줄(각 가족에서 가장 가까운 것). 매크로 구역은 해소 시각순이다. */
function nextMacroRows(
    rows: readonly ExpectationRowModel[],
    now: Date
): ExpectationRowModel[] {
    const usableRows = rows.filter(
        row => row.sourceKind === 'prediction_market' && usable(row, now)
    );
    const cpi = usableRows.find(
        row =>
            row.meaning.kind === 'macro' && CPI_SERIES.has(row.meaning.series)
    );
    const payrolls = usableRows.find(
        row => row.meaning.kind === 'macro' && row.meaning.series === 'payrolls'
    );
    return [cpi, payrolls].flatMap(row => (row === undefined ? [] : [row]));
}

/**
 * 시장 기대 화면 모델(`/market/expectations`와 같은 `ExpectationsDisplay`)에서 글에 실을 줄만 뽑는다. 순수 함수다.
 * 다음 FOMC의 금리 선물·예측시장 줄, 다음 CPI·고용의 예측시장 줄이 대상이다. 하나도 없으면 `null`이고 호출부가
 * `missing`에 적는다.
 */
export function buildSnapshotExpectations(
    display: ExpectationsDisplay,
    now: Date
): SnapshotExpectations | null {
    const rows = [
        ...nextFomcRows(sectionRows(display, 'rates'), now),
        ...nextMacroRows(sectionRows(display, 'macro'), now),
    ].flatMap(toRow);
    if (rows.length === 0) return null;
    return {
        // 가장 오래된 줄의 시각: 어느 줄도 실제보다 새것으로 보이지 않게 한다.
        asOf:
            rows
                .map(row => row.asOf)
                .toSorted()
                .at(0) ?? now.toISOString(),
        rows,
    };
}
