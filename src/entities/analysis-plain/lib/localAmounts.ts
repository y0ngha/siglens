import {
    ENGLISH_SCALE,
    HUNDRED_MILLION,
    TEN_THOUSAND,
    TRILLION,
} from './numberScales';

/**
 * 만 단위(10^4, 10^8, 10^12)로 적은 금액과 수량: 한국어 `2,855억`, 일본어 `2,855億`, 중국어 `2855亿`.
 *
 * core는 금액을 출력 언어의 단위로 적는다. 평이화 글이 그 금액을 다른 만 단위 표기로 풀어 쓰는 길을 열고
 * (`localAmountParts`), 숫자는 그대로 두고 단위만 바꾼 금액을 가린다(`findMisscaledAmounts`).
 *
 * 종합 탭에서도 돌아서 후방 탐색을 쓰지 않는다(TOOLCHAIN.md#TC-36).
 */

/** 쉼표를 떼고 읽는다. */
export const toNumber = (token: string): number =>
    Number(token.replace(/,/g, ''));

/** 만 단위 체계의 자리. 이 체계의 금액은 천, 백만, 십억으로 끊지 않는다. 끊으면 `1,451억`에서 `145`가 나온다. */
const LOCAL_UNITS = [TRILLION, HUNDRED_MILLION, TEN_THOUSAND] as const;
const UNIT_SCALE: Record<string, number> = {
    조: TRILLION,
    兆: TRILLION,
    万亿: TRILLION,
    억: HUNDRED_MILLION,
    億: HUNDRED_MILLION,
    亿: HUNDRED_MILLION,
    만: TEN_THOUSAND,
    万: TEN_THOUSAND,
};

const NUMBER = String.raw`\d+(?:,\d+)*(?:\.\d+)?`;
/** 단위나 세는 말 바로 뒤에 붙는 조사와 어미. `입니다`, `인`, `일`, `예요`, `라는`처럼 서술어로 이어지는 꼴도 센다: 평이화 글은 금액을 `…달러입니다`로 끝내는 일이 많다. */
const ENDING = String.raw`(?:정도|가량|규모|이상|이하|안팎|수준|어치|짜리|밖에|[이가은는을를에의로으과와도만까부보대여쯤나씩다였선입인일예라])`;
const WORD_END = String.raw`(?=$|[^가-힣]|${ENDING})`;
/** 통화와 세는 말. `만 원래`, `만 대비`처럼 다른 낱말의 앞부분이면 아니다. `주의`, `주도`는 낱말로 본다. */
const COUNTER = String.raw`(?:달러|원|엔|위안|유로|파운드|명|개|건|대|배|톤|배럴|계약|주(?![의도]))${WORD_END}`;

/** `만`이 조사가 아니라 단위일 때 그 뒤에 오는 것. */
const AFTER_MAN = String.raw`\s*$|[^\s가-힣]|\s*${COUNTER}|\s+\d`;

/**
 * 숫자에 **바로 붙은** 단위만 금액이다(`200 조정 구간`은 아니다). 그다음 글자로 단위인지 가른다.
 *
 * - `조`, `억`: 끝, 한글이 아닌 글자, 세는 말, 조사가 오면 단위다. `조정`, `억제`는 아니다.
 * - `만`: 조사 `만`과 글자가 같아 더 좁게 본다. 끝, 문장부호, 세는 말(띄어 써도 된다), 이어지는 숫자일 때만 단위다.
 *   `285.5만 넘으면`, `285.5만으로`, `285.5만이`는 아니다.
 * - 한자 단위는 겹치는 조사가 없어 그대로 단위다.
 */
const AMOUNT = new RegExp(
    String.raw`\b(${NUMBER})(万亿|[兆億亿万]|[조억](?=${COUNTER})|[조억]${WORD_END}|만(?=${AFTER_MAN}))`,
    'g'
);

/**
 * 같은 금액을 **허용 숫자를 넓힐 때** 쓰는 너그러운 읽기(`localAmountParts`). 여기서 놓치면 맞게 풀어 쓴 금액이 거부되므로
 * 낱말 끝을 따지지 않는다(`1.2조원인`, `1.2조밖에`). `조`, `억`은 다른 낱말의 앞부분만 거르고, 한자 단위는 띄어 쓴 것도
 * 읽는다. `만`은 조사와 글자가 같아 통화나 몇몇 어미가 이어질 때만 더한다. 단위 검사는 확실해야 하므로 위의 `AMOUNT`를 쓴다.
 */
const LENIENT_AMOUNT = new RegExp(
    String.raw`\b(${NUMBER})(?:\s?(万亿|[兆億亿万])|(조(?!정(?!도)|사|회|건|기|금)|억(?!제|지|눌)|만(?=${AFTER_MAN}|\s*(?:달러|원(?!래)|위안|유로)|인|짜리|밖에|하고|라는)))`,
    'g'
);

/** 본문에 적힌 만 단위 금액 하나. */
export interface LocalAmount {
    /** 적힌 그대로(`2,855억`). */
    readonly text: string;
    /** 단위 앞의 숫자 표기(`2,855`). */
    readonly token: string;
    readonly unit: number;
    /** 단위를 곱한 실제 값. */
    readonly value: number;
    readonly start: number;
    readonly end: number;
}

function readAmounts(text: string, pattern: RegExp): LocalAmount[] {
    return [...text.matchAll(pattern)].map(match => {
        const unit = UNIT_SCALE[match[2] ?? match[3]];
        return {
            text: match[0],
            token: match[1],
            unit,
            // `1.005 * 1e8`은 `100499999.99999999`다. 그대로 나누면 몫이 한 칸 작아져 정수로 맞춘다.
            value: Math.round(toNumber(match[1]) * unit),
            start: match.index,
            end: match.index + match[0].length,
        };
    });
}

/** 본문의 만 단위 금액을 나온 순서대로 돌려준다. 단위인지 확실한 것만 읽는다. */
export const listLocalAmounts = (text: string): LocalAmount[] =>
    readAmounts(text, AMOUNT);

/** `1조 2,000억`처럼 작은 단위가 바로 이어지는 금액끼리 묶는다. */
function groupCompounds(
    text: string,
    amounts: readonly LocalAmount[]
): readonly (readonly LocalAmount[])[] {
    return amounts.reduce<readonly (readonly LocalAmount[])[]>(
        (groups, amount) => {
            const group = groups.at(-1);
            const previous = group?.at(-1);
            const continues =
                previous !== undefined &&
                amount.unit < previous.unit &&
                text.slice(previous.end, amount.start).trim() === '';
            return continues && group !== undefined
                ? [...groups.slice(0, -1), [...group, amount]]
                : [...groups, [amount]];
        },
        []
    );
}

const totalOf = (group: readonly LocalAmount[]): number =>
    group.reduce((sum, { value }) => sum + value, 0);

/** 범위의 앞 숫자(`1,000~1,200억`의 `1,000`). 뒤의 단위를 함께 쓴다. */
const RANGE_START = new RegExp(
    String.raw`\b(${NUMBER})\s*(?:[~～〜–-]|에서|부터|から|至|到)\s*$`
);

/** `value`를 만 단위로 적을 때 나올 수 있는 숫자: 한 단위로 쓴 값, 그 몫, 나머지를 다시 푼 값. */
function partsOf(value: number): number[] {
    return LOCAL_UNITS.filter(unit => value >= unit).flatMap(unit => {
        const rest = value % unit;
        return [
            value / unit,
            Math.floor(value / unit),
            ...(rest === 0 ? [] : [rest, ...partsOf(rest)]),
        ];
    });
}

/** 본문의 만 단위 금액을 같은 단위 체계 안에서 다르게 적을 때 나오는 숫자들. */
export function localAmountParts(text: string): number[] {
    const amounts = readAmounts(text, LENIENT_AMOUNT);
    const rangeStarts = amounts.flatMap(({ start, unit }) => {
        const match = RANGE_START.exec(text.slice(0, start));
        return match === null ? [] : [Math.round(toNumber(match[1]) * unit)];
    });
    return [
        ...groupCompounds(text, amounts).map(totalOf),
        ...rangeStarts,
    ].flatMap(value => [value, ...partsOf(value)]);
}

/** 단위 검사가 견주는, 원문에 적힌 숫자. */
export interface SourceFigures {
    /** 원문이 만 단위를 붙여서만 적은 숫자. */
    readonly unitDigits: readonly number[];
    /** 원문에 나온 모든 숫자의 실제 값. 자릿수로 풀지 않은 값만 담는다. */
    readonly values: readonly number[];
}

const MULTIPLIER_SCALE: Record<string, number> = {
    십: 10,
    十: 10,
    백: 100,
    百: 100,
    천: 1e3,
    千: 1e3,
};
/**
 * 원문의 숫자와 그 크기를 **너그럽게** 읽는다. 여기서 읽은 값은 금액을 맞다고 볼 근거로만 쓰여서, 조사를 단위로 잘못 읽어도
 * 검사가 한 번 쉬어 갈 뿐이다.
 */
const ANY_FIGURE = new RegExp(
    String.raw`\b(${NUMBER})(?:\s?([십백천十百千])?(万亿|[조兆억億亿만万])|\s?(thousand|million|billion|trillion|[mbt]n|[kmbt])(?![a-z]))?`,
    'gi'
);
/** 숫자 없이 적은 수(`천만 원`, `백억`, `千万株`). */
const WORD_FIGURE = /([십백천十百千])([조억만兆億亿万])/g;

interface SourceReading {
    readonly bareDigits: readonly number[];
    readonly unitDigits: readonly number[];
    readonly values: readonly number[];
}

function readFigures(text: string): SourceReading {
    const amounts = listLocalAmounts(text);
    const amountStarts = new Set(amounts.map(({ start }) => start));
    const figures = [...text.matchAll(ANY_FIGURE)].map(match => {
        const [, token, multiplier, unit, word] = match;
        const digits = toNumber(token);
        const scale =
            (MULTIPLIER_SCALE[multiplier] ?? 1) *
            (UNIT_SCALE[unit] ?? ENGLISH_SCALE[word?.toLowerCase()] ?? 1);
        return {
            digits,
            value: digits * scale,
            isBare: word === undefined && !amountStarts.has(match.index),
        };
    });
    return {
        bareDigits: figures.filter(f => f.isBare).map(f => f.digits),
        unitDigits: amounts.map(({ token }) => toNumber(token)),
        values: [
            ...figures.map(f => f.value),
            ...groupCompounds(text, amounts).map(totalOf),
            ...[...text.matchAll(WORD_FIGURE)].map(
                ([, multiplier, unit]) =>
                    MULTIPLIER_SCALE[multiplier] * UNIT_SCALE[unit]
            ),
        ],
    };
}

/**
 * 원문에서 단위 검사에 쓸 숫자를 읽는다. 단위 없이도 적힌 숫자(`1,000~1,200억`의 `1,000`, 표의 맨숫자, facts의 값)는
 * 단위를 확신할 수 없어 `unitDigits`에서 뺀다.
 */
export function readSourceFigures(
    factNumbers: readonly number[],
    proseTexts: readonly string[]
): SourceFigures {
    const readings = proseTexts.map(readFigures);
    const facts = factNumbers.map(Math.abs);
    const bare = new Set([...facts, ...readings.flatMap(r => r.bareDigits)]);
    return {
        unitDigits: readings
            .flatMap(r => r.unitDigits)
            .filter(digits => !bare.has(digits)),
        values: [...facts, ...readings.flatMap(r => r.values)],
    };
}

/** 두 자리 이하 정수는 숫자 검사처럼 보지 않는다. */
const isCheckedToken = (token: string): boolean =>
    /\.|\d{3}/.test(token.replace(/,/g, ''));

/**
 * 원문의 금액에서 **단위만 바뀐** 금액(`2,855억`을 `2,855조`로). 적힌 그대로 돌려준다.
 *
 * 걸리면 모델을 한 번 더 부르거나 쉬운 글을 잃으므로 확실할 때만 잡는다. 다음이 모두 맞아야 한다.
 *
 * 1. 원문이 같은 숫자를 만 단위로만 적었다.
 * 2. 원문의 어떤 값도 이 금액이 아니다. 글이 쓴 자리까지 반올림하거나 버려서 견준다.
 * 3. 홀로 선 금액이다. `1조 2,000억`처럼 이어 쓴 금액은 나머지 자리라 보지 않는다.
 *
 * 알려진 한계: 원문의 다른 금액과 숫자가 우연히 같을 때, 적은 자리보다 거칠게 반올림한 글(끝자리를 0으로 만든 값), 한글
 * 수사를 섞은 원문(`1천2백만`), 전각 숫자로 적은 원문은 값을 맞춰 보지 못해 맞는 금액도 걸릴 수 있다.
 */
export function findMisscaledAmounts(
    text: string,
    { unitDigits, values }: SourceFigures
): string[] {
    const isStated = ({ token, unit }: LocalAmount): boolean => {
        const factor = 10 ** (token.split('.')[1] ?? '').length;
        const written = Math.round(toNumber(token) * factor);
        return values.some(value => {
            const scaled = (value / unit) * factor;
            return (
                Math.round(scaled) === written || Math.floor(scaled) === written
            );
        });
    };
    return groupCompounds(text, listLocalAmounts(text))
        .filter(group => group.length === 1)
        .flat()
        .filter(
            amount =>
                isCheckedToken(amount.token) &&
                unitDigits.includes(toNumber(amount.token)) &&
                !isStated(amount)
        )
        .map(amount => amount.text);
}
