import type { KrEarningFigure, KrEarningTurn } from '../model';

/**
 * DART 잠정 실적 공시 원문(`document.xml` zip 안의 XML·HTML)에서 당해(분기) 실적을 읽는다. 순수 함수다.
 *
 * 잠정 실적 공시(`연결재무제표기준영업(잠정)실적(공정공시)`, `영업(잠정)실적(공정공시)`)는 표준 서식 표 하나를 싣는다:
 * 머리 행 `구분(단위 : 백만원, %)` · `당기실적` · `전기실적` · `전기대비증감율(%)` · `전년동기실적` · `전년동기대비증감율(%)`,
 * 항목 행 `매출액` · `영업이익` · `법인세비용차감전계속사업이익` · `당기순이익` · `지배기업 소유주지분 순이익`. 항목마다
 * `당해실적`·`누계실적` 두 줄이 있고 항목 이름 칸이 두 줄에 걸친다(`ROWSPAN`). 그래서 행을 격자로 펴지 않고, 항목 이름과
 * `당해실적`이 함께 있는 행에서 `당해실적` 뒤 칸을 머리 행의 열 순서대로 읽는다. 두 줄 구분이 없는 옛 서식은 항목 이름 뒤 칸을 읽는다.
 *
 * 태그는 대소문자를 가리지 않는다(DART XML의 `TR`·`TD`·`TE`·`TU`, KRX 원문의 HTML `tr`·`td`·`th`). 단위 줄을 못 읽으면 금액을
 * 원으로 바꿀 수 없어 `null`이다. 실 원문은 이 저장소 환경에서 받아 보지 못했다 — 서식 견본(2026-12-17 확인)을 기준으로 썼고,
 * 원문이 다르면 `null`을 내고 호출부가 그 공시를 건너뛴다.
 */

export interface ParsedProvisionalDocument {
    periodLabel: string | null;
    revenue: KrEarningFigure | null;
    operatingIncome: KrEarningFigure | null;
    netIncome: KrEarningFigure | null;
}

/** 단위 줄의 이름과 원 환산 배수. 긴 이름을 먼저 맞춘다(`백만원`이 `원`에 먼저 걸리지 않게). */
const UNIT_MULTIPLIERS: readonly (readonly [string, number])[] = [
    ['십억원', 1e9],
    ['백만원', 1e6],
    ['천원', 1e3],
    ['억원', 1e8],
    ['원', 1],
];

const UNIT_PATTERN = new RegExp(
    `단위\\s*[:：]?\\s*(${UNIT_MULTIPLIERS.map(([name]) => name).join('|')})`
);

type ColumnKey = 'current' | 'previous' | 'qoqPct' | 'yearAgo' | 'yoyPct';

/** 머리 행 칸의 이름(공백을 뺀 형태)과 열 이름. */
const HEADER_COLUMNS: readonly (readonly [RegExp, ColumnKey])[] = [
    [/^당기실적/, 'current'],
    [/^전기실적/, 'previous'],
    [/^전기대비/, 'qoqPct'],
    [/^전년동기실적/, 'yearAgo'],
    [/^전년동기대비/, 'yoyPct'],
];

/** 머리 행을 못 찾았을 때의 표준 서식 열 순서. */
const DEFAULT_COLUMNS: readonly ColumnKey[] = [
    'current',
    'previous',
    'qoqPct',
    'yearAgo',
    'yoyPct',
];

type ItemKey = keyof Omit<ParsedProvisionalDocument, 'periodLabel'>;

/** 항목 칸(공백 뺀 형태)과 항목. `당기순이익`은 `지배기업소유주지분순이익`과 구분해 정확히 맞춘다. */
const ITEM_LABELS: readonly (readonly [RegExp, ItemKey])[] = [
    [/^(?:매출액|영업수익)(?:\(.*\))?$/, 'revenue'],
    [/^영업이익(?:\(손실\))?$/, 'operatingIncome'],
    [/^당기순이익(?:\(손실\))?$/, 'netIncome'],
];

const TURN_WORDS: readonly (readonly [string, KrEarningTurn])[] = [
    ['흑자전환', 'to_profit'],
    ['적자전환', 'to_loss'],
    ['적자지속', 'loss_continued'],
];

const ENTITIES: Readonly<Record<string, string>> = {
    '&nbsp;': ' ',
    '&amp;': '&',
    '&lt;': '<',
    '&gt;': '>',
    '&quot;': '"',
    '&#39;': "'",
    '&apos;': "'",
};

/** 칸 안의 태그를 걷고 엔티티를 풀어 공백을 하나로 모은다. */
function cellText(html: string): string {
    return html
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/<[^>]*>/g, '')
        .replace(
            /&(?:nbsp|amp|lt|gt|quot|#39|apos);/gi,
            entity =>
                // Stryker disable next-line StringLiteral: 결과가 같음 — 위 정규식이 맞춘 엔티티만 들어와 기본값에 닿지 않는다
                ENTITIES[entity.toLowerCase()] ?? ' '
        )
        .replace(/&#(\d+);/g, (_, code: string) =>
            String.fromCodePoint(Number(code))
        )
        .replace(/\s+/g, ' ')
        .trim();
}

const compactText = (text: string): string => text.replace(/\s+/g, '');

/** 문서의 표 행들 — 각 행은 칸 글자의 배열. */
function tableRows(document: string): string[][] {
    return [...document.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)]
        .map(row =>
            [
                ...row[1].matchAll(/<(td|th|te|tu)\b[^>]*>([\s\S]*?)<\/\1>/gi),
            ].map(cell => cellText(cell[2]))
        )
        .filter(cells => cells.length > 0);
}

function unitMultiplier(document: string): number | null {
    const text = cellText(document);
    const name = UNIT_PATTERN.exec(compactText(text))?.[1];
    if (name === undefined) return null;
    // Stryker disable next-line ConditionalExpression: 결과가 같음 — 정규식이 목록의 이름만 맞춰 find가 늘 찾는다
    return UNIT_MULTIPLIERS.find(([unit]) => unit === name)?.[1] ?? null;
}

/** 머리 행의 열 순서. `당기실적`과 `전년동기실적`이 함께 있는 첫 행이다. */
function headerColumns(rows: readonly string[][]): readonly ColumnKey[] {
    for (const row of rows) {
        const columns = row.flatMap(cell => {
            const key = HEADER_COLUMNS.find(([pattern]) =>
                pattern.test(compactText(cell))
            )?.[1];
            return key === undefined ? [] : [key];
        });
        if (columns.includes('current') && columns.includes('yearAgo')) {
            return columns;
        }
    }
    return DEFAULT_COLUMNS;
}

/** `(2026.4Q)`·`2026.4Q`·`2026년 4분기` 꼴의 당기 기간. 표 안 첫 기간 칸이 당기다. */
function periodLabel(rows: readonly string[][]): string | null {
    for (const row of rows) {
        for (const cell of row) {
            const text = compactText(cell);
            const quarter =
                /^\(?(\d{4})[.년]?([1-4])(?:Q|분기)\)?$/i.exec(text) ?? null;
            if (quarter !== null) return `${quarter[1]}년 ${quarter[2]}분기`;
        }
    }
    return null;
}

/** 금액 칸 — 쉼표, 괄호·`△`·`-` 음수. 비었거나 `-`뿐이면 `null`. 뜻이 갈리는 `▲`·`▽`는 읽지 않는다. */
export function parseAmount(text: string): number | null {
    const compact = compactText(text).replaceAll(',', '');
    if (compact === '' || /^[-–—]$/.test(compact)) return null;
    const negative = /^\(.*\)$/.test(compact) || /^[-△]/.test(compact);
    const digits = compact.replace(/^[(\-△]+|\)$/g, '');
    if (!/^\d+(?:\.\d+)?$/.test(digits)) return null;
    const value = Number(digits);
    return negative ? -value : value;
}

/** 증감률 칸 — 숫자면 %, 흑자·적자 전환·적자 지속이면 말. 그 밖은 둘 다 없음. */
function parseChange(
    text: string
): Pick<KrEarningFigure, 'yoyPct' | 'yoyTurn'> {
    const compact = compactText(text);
    const turn = TURN_WORDS.find(([word]) => compact.includes(word))?.[1];
    if (turn !== undefined) return { yoyPct: null, yoyTurn: turn };
    const pct = parseAmount(compact.replace(/%$/, ''));
    return { yoyPct: pct, yoyTurn: null };
}

function itemOf(cell: string): ItemKey | null {
    const text = compactText(cell);
    return ITEM_LABELS.find(([pattern]) => pattern.test(text))?.[1] ?? null;
}

/** 항목 행의 값 칸 — `당해실적` 뒤, 없으면 항목 이름 뒤. 같은 행에 `누계실적`만 있으면 읽지 않는다. */
function valueCells(
    row: readonly string[],
    itemIndex: number
): string[] | null {
    const compact = row.map(compactText);
    const current = compact.indexOf('당해실적');
    if (current !== -1) return row.slice(current + 1);
    if (compact.includes('누계실적')) return null;
    return row.slice(itemIndex + 1);
}

function toFigure(
    cells: readonly string[],
    columns: readonly ColumnKey[],
    multiplier: number
): KrEarningFigure | null {
    const at = (key: ColumnKey): string | undefined => {
        const index = columns.indexOf(key);
        return index === -1 ? undefined : cells[index];
    };
    const currentText = at('current');
    const amount = currentText === undefined ? null : parseAmount(currentText);
    const yoyText = at('yoyPct');
    const change =
        yoyText === undefined
            ? { yoyPct: null, yoyTurn: null }
            : parseChange(yoyText);
    if (amount === null && change.yoyPct === null && change.yoyTurn === null) {
        return null;
    }
    return {
        value: amount === null ? null : amount * multiplier,
        ...change,
    };
}

/**
 * 원문 한 건을 읽는다. 단위나 항목(매출·영업이익·순이익 중 하나 이상)을 못 찾으면 `null`이다.
 */
export function parseProvisionalDocument(
    document: string
): ParsedProvisionalDocument | null {
    const multiplier = unitMultiplier(document);
    if (multiplier === null) return null;
    const rows = tableRows(document);
    const columns = headerColumns(rows);
    // 표에서 읽은 항목 값들(행 순서). 같은 항목이 여러 행이면 첫 행(당해실적)을 쓴다.
    const figures = rows.flatMap(row => {
        const itemIndex = row.findIndex(cell => itemOf(cell) !== null);
        const item = itemIndex === -1 ? null : itemOf(row[itemIndex]);
        if (item === null) return [];
        const cells = valueCells(row, itemIndex);
        const figure =
            cells === null ? null : toFigure(cells, columns, multiplier);
        return figure === null ? [] : [{ item, figure }];
    });
    const firstFigure = (item: ItemKey): KrEarningFigure | null =>
        figures.find(entry => entry.item === item)?.figure ?? null;
    const revenue = firstFigure('revenue');
    const operatingIncome = firstFigure('operatingIncome');
    const netIncome = firstFigure('netIncome');
    return revenue === null && operatingIncome === null && netIncome === null
        ? null
        : {
              periodLabel: periodLabel(rows),
              revenue,
              operatingIncome,
              netIncome,
          };
}

/** XML 머리(`<?xml ... encoding="euc-kr"?>`)나 HTML `charset`으로 인코딩을 고른다. 없으면 UTF-8이다. */
export function decodeDocument(bytes: Uint8Array): string {
    const head = new TextDecoder('latin1').decode(bytes.subarray(0, 512));
    const declared =
        /encoding\s*=\s*["']([\w-]+)["']/i.exec(head)?.[1] ??
        /charset\s*=\s*["']?([\w-]+)/i.exec(head)?.[1];
    const label = declared?.toLowerCase();
    const encoding =
        label === 'euc-kr' || label === 'ks_c_5601-1987' || label === 'cp949'
            ? 'euc-kr'
            : 'utf-8';
    return new TextDecoder(encoding).decode(bytes);
}
