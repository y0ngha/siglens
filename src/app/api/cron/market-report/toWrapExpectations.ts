import type { MarketWrapExpectation } from '@y0ngha/siglens-core';
import type {
    SnapshotExpectationRow,
    SnapshotExpectations,
} from '@/entities/market-article/model';
import { plainBound } from '@/entities/market-expectations/lib/alignBoundsDigits';
import type {
    MeaningSpec,
    OutcomeLabelSpec,
} from '@/entities/market-expectations/lib/displayModel';
import { KST_OFFSET_HOURS, MS_PER_HOUR } from '@/shared/config/time';

/*
 * 이 파일의 한국어는 화면 문구가 아니라 core 글 생성 모델이 읽는 입력이다(I18N.md: AI 프롬프트·모델 입력).
 * 이름·결과 문구는 `/market/expectations` 카탈로그(`widgets.market-expectations`)와 같은 말로 맞춘다 — 글과 표가 다른
 * 이름으로 같은 대상을 부르지 않게 한다. 선물만 "가격에 반영"을 말할 수 있어 반영 문구는 선물 줄에만 붙는다.
 */

const BP_PER_STEP = 25;
const RATE_DIGITS = 2;
const KST_PAD = 2;

const REFLECTION_TEXT = {
    mostly: '대부분 가격에 반영됐어요',
    largely: '상당 부분 가격에 반영됐어요',
    mixed: '시장 의견이 갈려요',
} as const;

function parts(value: string): { year: string; month: string; day: string } {
    const [year = '', month = '', day = ''] = value.split('-');
    return {
        year,
        month: String(Number(month)),
        day: day === '' ? '' : String(Number(day)),
    };
}

/** 글에 오르는 대상은 FOMC와 CPI·고용이다. 그 밖의 이름은 출처가 준 문장을 그대로 쓴다. */
export function expectationMeaning(spec: MeaningSpec): string {
    switch (spec.kind) {
        case 'fomc': {
            const { month, day } = parts(spec.date);
            return `${month}월 ${day}일 FOMC 금리 결정`;
        }
        case 'fomcAfter': {
            const { month, day } = parts(spec.date);
            return `${month}월 ${day}일 FOMC 뒤 금리 범위`;
        }
        case 'macro': {
            const { year, month } = parts(spec.period);
            switch (spec.series) {
                case 'cpi':
                    return `${year}년 ${month}월 소비자물가(CPI) 전월 대비`;
                case 'cpiYoy':
                    return `${year}년 ${month}월 소비자물가(CPI) 전년 대비`;
                case 'coreCpiYoy':
                    return `${year}년 ${month}월 근원 소비자물가 전년 대비`;
                case 'payrolls':
                    return `${year}년 ${month}월 비농업 고용 증가`;
                case 'unemployment':
                    return `${year}년 ${month}월 실업률`;
            }
            break;
        }
        case 'raw':
            return spec.text;
        default:
            break;
    }
    return '';
}

export function expectationOutcomeLabel(spec: OutcomeLabelSpec): string {
    switch (spec.kind) {
        case 'fed': {
            if (spec.steps === 0) return '동결';
            const bp = Math.abs(spec.steps) * BP_PER_STEP;
            const direction = spec.steps > 0 ? '인상' : '인하';
            return spec.over
                ? `${bp}bp 이상 ${direction}`
                : `${bp}bp ${direction}`;
        }
        case 'target':
            return `${spec.lower.toFixed(RATE_DIGITS)}~${spec.upper.toFixed(RATE_DIGITS)}%`;
        case 'bounds':
            if (spec.lower === null && spec.upper !== null)
                return `${plainBound(spec.upper, spec.digits)}${spec.unit} 이하`;
            if (spec.upper === null && spec.lower !== null)
                return `${plainBound(spec.lower, spec.digits)}${spec.unit} 초과`;
            return `${plainBound(spec.lower ?? 0, spec.digits)}~${plainBound(spec.upper ?? 0, spec.digits)}${spec.unit}`;
        case 'yesNo':
            return spec.yes ? '예' : '아니요';
        case 'count':
            return spec.orMore ? `${spec.count}번 이상` : `${spec.count}번`;
        case 'raw':
            return spec.text;
    }
}

/** `2026-12-10T06:00:00Z` → `12월 10일 15시(한국 시간)`. 읽을 수 없는 값은 원문 그대로 둔다. */
function formatAsOf(iso: string): string {
    const at = new Date(Date.parse(iso) + KST_OFFSET_HOURS * MS_PER_HOUR);
    if (Number.isNaN(at.getTime())) return iso;
    const hour = String(at.getUTCHours()).padStart(KST_PAD, '0');
    return `${at.getUTCMonth() + 1}월 ${at.getUTCDate()}일 ${hour}시(한국 시간)`;
}

function toExpectation(row: SnapshotExpectationRow): MarketWrapExpectation {
    return {
        label: expectationMeaning(row.meaning),
        sourceKind: row.sourceKind,
        outcomes: row.outcomes
            .map(
                outcome =>
                    `${expectationOutcomeLabel(outcome.label)} ${outcome.pct}%`
            )
            .join(', '),
        asOf: formatAsOf(row.asOf),
        reflection:
            row.sourceKind === 'futures' && row.reflection !== null
                ? REFLECTION_TEXT[row.reflection]
                : null,
        // 없으면 키 자체를 만들지 않는다 — core는 빈 글자를 입력 오류로 던진다.
        ...(row.estimate === undefined ? {} : { estimate: row.estimate }),
        ...(row.trackRecord === undefined
            ? {}
            : { trackRecord: row.trackRecord }),
    };
}

/**
 * 스냅샷의 시장 기대 → core 입력. 없으면 `undefined`라 입력에 키가 생기지 않는다(옛 입력과 같다).
 *
 * 캘린더 예상치(`estimate`)와 적중 기록(`trackRecord`)은 스냅샷이 박제한 글자를 그대로 싣는다(core 3.10). 글 프롬프트·검증
 * 규칙은 core가 맡으므로 이 레포에서 따로 만들지 않는다.
 */
export function toWrapExpectations(
    expectations: SnapshotExpectations | null
): MarketWrapExpectation[] | undefined {
    return expectations === null || expectations.rows.length === 0
        ? undefined
        : expectations.rows.map(toExpectation);
}
