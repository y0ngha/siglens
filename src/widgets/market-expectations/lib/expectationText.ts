import type {
    ConsensusComparison,
    ExpectationReflection,
} from '@y0ngha/siglens-core';
import { getTranslations } from 'next-intl/server';
import type { CalendarHint } from '@/entities/market-expectations/lib/calendarHints';
import {
    MIN_BAR_PCT,
    type HeadlineCardModel,
    type MeaningSpec,
    type OutcomeLabelSpec,
    type RowEstimate,
    type ScalarKind,
    type ScalarPosition,
    type TipKind,
} from '@/entities/market-expectations/lib/displayModel';
import type { ExpectationSourceKind } from '@/entities/market-expectations/model';
import {
    DEFAULT_LOCALE,
    INTL_LOCALE,
    type Locale,
} from '@/shared/i18n/locales';

/** 연준이 움직이는 한 칸(bp). */
const BP_PER_STEP = 25;
const SCALAR_DIGITS = 2;
/** 펀딩비는 한 번에 0.01% 안팎이라 소수 넷째 자리까지 써야 값이 구별된다. */
const FUNDING_DIGITS = 4;
/** 사다리가 자릿수를 맞추지 않은 구간 경계에 쓰는 소수 자릿수 상한(옛 `{x, number}` 서식과 같다). */
const BOUND_MAX_FRACTION_DIGITS = 3;

/**
 * 금리 목표 범위의 한쪽 값을 소수 둘째 자리로 쓴다(`3.50`). 결과 줄의 목표 범위와 "지금 기준금리 목표" 문장이
 * 같은 모양이어야 해서 한 곳에서 만든다.
 */
export function formatRateBound(value: number): string {
    return value.toFixed(SCALAR_DIGITS);
}

/**
 * 구간 경계 한 값. 천 단위 자릿점을 찍고(`30,000`), 사다리가 소수 자릿수를 맞췄으면(`digits`) 그 자릿수로 쓴다. 없으면
 * 소수 셋째 자리까지 있는 그대로다. 문장은 숫자 서식(`{x, number}`)이 아니라 이 문자열을 받는다 — 서식이 끝자리 0을 지워
 * `3.9~4`로 되돌린다.
 */
function formatBoundValue(
    value: number,
    digits: number | undefined,
    locale: Locale
): string {
    return value.toLocaleString(INTL_LOCALE[locale], {
        minimumFractionDigits: digits ?? 0,
        maximumFractionDigits: digits ?? BOUND_MAX_FRACTION_DIGITS,
    });
}

/** `YYYY-MM-DD`·`YYYY-MM`을 문장에 넣을 숫자 문자열로 쪼갠다. 숫자(number)로 넘기면 ICU가 `2,026`처럼 자릿점을 찍는다. */
function dateParts(value: string): {
    year: string;
    month: string;
    day: string;
} {
    const [year = '', month = '', day = ''] = value.split('-');
    return {
        year,
        month: String(Number(month)),
        day: day === '' ? '' : String(Number(day)),
    };
}

/**
 * 시장 기대 화면의 문구를 한 곳에서 만든다. 화면 본문이 한국어(`lang="ko"`)라 로케일을 안 주면 기본 로케일을 쓴다. 구간 경계 숫자의 자릿점도 같은 로케일을 따른다.
 *
 * 번역 키는 전부 이 파일에서 리터럴로 부른다(`I18N.md#I18-18`) — 종류(`MeaningSpec` 등)를 키로 조립하면 추출기가 못 본다.
 * 위젯들은 이 함수가 돌려주는 문장 만드는 함수만 쓴다.
 */
export async function createExpectationText(locale: Locale = DEFAULT_LOCALE) {
    const t = await getTranslations({
        locale,
        namespace: 'widgets.market-expectations',
    });

    function meaning(spec: MeaningSpec): string {
        switch (spec.kind) {
            case 'fomc':
                return t('meaning.fomc', dateParts(spec.date));
            case 'fomcAfter':
                return t('meaning.fomcAfter', dateParts(spec.date));
            case 'macro': {
                const parts = dateParts(spec.period);
                switch (spec.series) {
                    case 'cpi':
                        return t('meaning.cpi', parts);
                    case 'cpiYoy':
                        return t('meaning.cpiYoy', parts);
                    case 'coreCpiYoy':
                        return t('meaning.coreCpiYoy', parts);
                    case 'payrolls':
                        return t('meaning.payrolls', parts);
                    case 'unemployment':
                        return t('meaning.unemployment', parts);
                }
                break;
            }
            case 'gdp':
                return t('meaning.gdp', dateParts(spec.date));
            case 'centralBank': {
                const parts = dateParts(spec.date);
                switch (spec.bank) {
                    case 'bok':
                        return t('meaning.centralBankBok', parts);
                    case 'boj':
                        return t('meaning.centralBankBoj', parts);
                    case 'ecb':
                        return t('meaning.centralBankEcb', parts);
                }
                break;
            }
            case 'fedCutsYear':
                return t('meaning.fedCutsYear', { year: spec.year });
            case 'event': {
                const parts = dateParts(spec.date);
                switch (spec.topic) {
                    case 'shutdown':
                        return t('meaning.eventShutdown', parts);
                    case 'tariffs':
                        return t('meaning.eventTariffs', parts);
                }
                break;
            }
            case 'price': {
                const parts = dateParts(spec.date);
                switch (spec.series) {
                    case 'spxWeek':
                        return t('meaning.spxWeek', parts);
                    case 'spxMonth':
                        return t('meaning.spxMonth', parts);
                    case 'ndxMonth':
                        return t('meaning.ndxMonth', parts);
                    case 'us10yWeek':
                        return t('meaning.us10yWeek', parts);
                    case 'us10yMonth':
                        return t('meaning.us10yMonth', parts);
                    case 'goldDay':
                        return t('meaning.goldDay', parts);
                    case 'goldYear':
                        return t('meaning.goldYear', parts);
                    case 'btcYear':
                        return t('meaning.btcYear', parts);
                    case 'btcMonthMax':
                        return t('meaning.btcMonthMax', parts);
                }
                break;
            }
            case 'bond':
                switch (spec.series) {
                    case 'T10YIE':
                        return t('meaning.T10YIE');
                    case 'T5YIFR':
                        return t('meaning.T5YIFR');
                    case 'T10Y2Y':
                        return t('meaning.T10Y2Y');
                    case 'T10Y3M':
                        return t('meaning.T10Y3M');
                }
                break;
            case 'cftc':
                switch (spec.code) {
                    case '13874A':
                        return t('meaning.cftcSp500');
                    case '209742':
                        return t('meaning.cftcNasdaq100');
                    case '043602':
                        return t('meaning.cftcTenYear');
                    case '098662':
                        return t('meaning.cftcDollarIndex');
                    case '088691':
                        return t('meaning.cftcGold');
                    case '067651':
                        return t('meaning.cftcCrude');
                    default:
                        return t('meaning.cftcOther', { code: spec.code });
                }
            case 'crypto': {
                const asset = cryptoAssetName(spec.asset);
                return spec.metric === 'dvol'
                    ? t('meaning.cryptoDvol', { asset })
                    : t('meaning.cryptoFunding', { asset });
            }
            case 'raw':
                return spec.text;
        }
        return '';
    }

    /** 코인 코드를 사람이 부르는 이름으로. 모르는 코드는 코드 그대로 쓴다. */
    function cryptoAssetName(code: string): string {
        switch (code) {
            case 'BTC':
                return t('asset.btc');
            case 'ETH':
                return t('asset.eth');
            default:
                return code;
        }
    }

    function outcomeLabel(spec: OutcomeLabelSpec): string {
        switch (spec.kind) {
            case 'fed': {
                const bp = Math.abs(spec.steps) * BP_PER_STEP;
                if (spec.steps === 0) return t('outcome.hold');
                if (spec.steps > 0) {
                    return spec.over
                        ? t('outcome.hikeOver', { bp })
                        : t('outcome.hike', { bp });
                }
                return spec.over
                    ? t('outcome.cutOver', { bp })
                    : t('outcome.cut', { bp });
            }
            case 'target':
                return t('outcome.target', {
                    lower: formatRateBound(spec.lower),
                    upper: formatRateBound(spec.upper),
                });
            case 'bounds': {
                const unit = spec.unit === '$' ? t('outcome.usd') : spec.unit;
                const bound = (value: number): string =>
                    formatBoundValue(value, spec.digits, locale);
                if (spec.lower === null && spec.upper !== null) {
                    return t('outcome.upTo', {
                        upper: bound(spec.upper),
                        unit,
                    });
                }
                if (spec.upper === null && spec.lower !== null) {
                    return t('outcome.above', {
                        lower: bound(spec.lower),
                        unit,
                    });
                }
                return t('outcome.between', {
                    lower: bound(spec.lower ?? 0),
                    upper: bound(spec.upper ?? 0),
                    unit,
                });
            }
            case 'yesNo':
                return spec.yes ? t('outcome.yes') : t('outcome.no');
            case 'count':
                return spec.orMore
                    ? t('outcome.countOrMore', { count: spec.count })
                    : t('outcome.count', { count: spec.count });
            case 'raw':
                return spec.text;
        }
    }

    function scalarText(kind: ScalarKind, value: number): string {
        switch (kind) {
            case 'percent':
                return t('value.percent', {
                    value: value.toFixed(SCALAR_DIGITS),
                });
            case 'percentPoint':
                return t('value.percentPoint', {
                    value: value.toFixed(SCALAR_DIGITS),
                });
            case 'fundingRate':
                return t('value.fundingRate', {
                    value: value.toFixed(FUNDING_DIGITS),
                });
            case 'netContracts':
                return value >= 0
                    ? t('value.netLong', { value: Math.abs(value) })
                    : t('value.netShort', { value: Math.abs(value) });
        }
    }

    function tip(kind: TipKind): string {
        switch (kind) {
            case 'fedFutures':
                return t('tip.fedFutures');
            case 'prediction':
                return t('tip.prediction');
            case 'breakeven':
                return t('tip.breakeven');
            case 'curveSpread':
                return t('tip.curveSpread');
            case 'cftc':
                return t('tip.cftc');
            case 'dvol':
                return t('tip.dvol');
            case 'funding':
                return t('tip.funding');
        }
    }

    function sourceTag(kind: ExpectationSourceKind): string {
        switch (kind) {
            case 'futures':
                return t('source.futures');
            case 'prediction_market':
                return t('source.prediction');
            case 'bond_market':
                return t('source.bond');
            case 'cftc':
                return t('source.cftc');
            case 'derivatives':
                return t('source.derivatives');
        }
    }

    /** 금리 선물 줄에만 쓴다. "반영"은 실제 거래 가격에서 읽은 값에만 말할 수 있다(`ReflectionBadge`와 같은 문구). */
    function reflection(value: ExpectationReflection): string {
        switch (value) {
            case 'mostly':
                return t('reflection.mostly');
            case 'largely':
                return t('reflection.largely');
            case 'mixed':
                return t('reflection.mixed');
        }
    }

    function position(value: ScalarPosition): string {
        switch (value) {
            case 'high':
                return t('position.high');
            case 'mid':
                return t('position.mid');
            case 'low':
                return t('position.low');
        }
    }

    function headlineTitle(id: HeadlineCardModel['id']): string {
        switch (id) {
            case 'strongest':
                return t('card.strongest');
            case 'biggestMove':
                return t('card.biggestMove');
            case 'nearestEvent':
                return t('card.nearestEvent');
        }
    }

    function headlineNone(reason: 'noWeekAgo' | 'noChange'): string {
        return reason === 'noWeekAgo'
            ? t('card.noWeekAgo')
            : t('card.noChange');
    }

    /** 예상치 숫자: 캘린더가 준 값과 단위를 그대로 붙인다(`0.3%`, `180K`). */
    function estimate(value: RowEstimate): string {
        return t('estimate', { value: `${value.value}${value.unit}` });
    }

    function estimateComparison(value: ConsensusComparison): string {
        switch (value) {
            case 'above':
                return t('estimateAbove');
            case 'below':
                return t('estimateBelow');
            case 'in_line':
                return t('estimateInLine');
        }
    }

    /**
     * 경제 캘린더 행에 붙는 한 줄. 금리 선물은 "가격에 반영" 판정을 함께 말하고, 예측시장은 "참가자 전망"이라고만
     * 적는다(`reflection`이 있는 줄은 선물뿐이다).
     */
    function calendarHint(hint: CalendarHint): string {
        const outcome = outcomeLabel(hint.label);
        if (hint.sourceKind === 'futures') {
            return hint.reflection === null
                ? t('calendarHintFutures', { outcome, pct: hint.pct })
                : t('calendarHintFuturesReflected', {
                      outcome,
                      pct: hint.pct,
                      reflection: reflection(hint.reflection),
                  });
        }
        return t('calendarHintPrediction', { outcome, pct: hint.pct });
    }

    return {
        meaning,
        outcomeLabel,
        headlineTitle,
        headlineNone,
        estimate,
        estimateComparison,
        calendarHint,
        question: (value: string) => t('question', { question: value }),
        /** 이름을 모르는 예측시장 사건 줄의 제목. 질문은 "원래 질문" 줄에 따로 적는다. */
        rawEventHeading: () => t('rawEventHeading'),
        relatedIssue: () => t('relatedIssue'),
        cardDate: (date: string) => t('card.date', dateParts(date)),
        scalarText,
        tip,
        sourceTag,
        position,
        reflection,
        tipLabel: (name: string) => t('tipLabel', { name }),
        thin: () => t('thin'),
        weekAgo: (value: string) => t('weekAgo', { value }),
        /** 이어진 작은 구간을 묶은 줄의 확률 자리: "5% 미만". */
        belowMin: () => t('belowMin', { min: MIN_BAR_PCT }),
    };
}

export type ExpectationText = Awaited<ReturnType<typeof createExpectationText>>;
