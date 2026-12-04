/**
 * 회사 이름에서 법인 형태를 나타내는 낱말(소문자, 문장부호 없이). 브랜드 이름이 아니므로 검색어에서 떼고 이름을 견줄
 * 때 센다. `Holdings`·`Group`은 이름의 일부인 회사가 많아 넣지 않는다.
 */
const LEGAL_FORM_WORDS: ReadonlySet<string> = new Set([
    'incorporated',
    'inc',
    'corporation',
    'corp',
    'company',
    'co',
    'limited',
    'ltd',
    'plc',
    'llc',
    'nv',
    'sa',
    'ag',
    'se',
    '주식회사',
    '주',
]);
/** 이름을 견줄 때 뜻이 없는 낱말: 관사와, 회사 계정이 이름 뒤에 흔히 붙이는 표시. */
const FILLER_WORDS: ReadonlySet<string> = new Set([
    'the',
    'official',
    'global',
    '공식',
    '공식계정',
]);
/** 검색 연산자로 읽힐 수 있는 문자. 검색어에 넣는 이름에서 뺀다. */
export const QUERY_UNSAFE = /["“”]/g;
/** 낱말을 가르는 문자: 글자·숫자가 아닌 것 전부(문장부호, 괄호, `㈜`의 괄호 포함). */
const WORD_BREAK = /[^\p{L}\p{N}]+/u;

/** 한 글자 낱말 뒤의 점 — 약어의 점이다(`N.V.`, `S.A.`). `Salesforce.com`의 점은 아니다. */
const ABBREVIATION_DOT = /(?<![\p{L}\p{N}]\p{L})(?<=\p{L})\./gu;

/** 이름을 낱말로 가른다(소문자, 호환 문자 정규화 — `㈜` → `(주)`, 전각 → 반각). 약어의 점은 떼어 붙인다(`N.V.` → `nv`). */
function wordsOf(name: string): string[] {
    return name
        .normalize('NFKC')
        .toLowerCase()
        .replace(ABBREVIATION_DOT, '')
        .split(WORD_BREAK)
        .filter(word => word !== '');
}

/** 이름의 낱말 가운데 브랜드를 이루는 것: 법인 형태와 뜻 없는 낱말을 뺀 나머지. */
function brandWordsOf(name: string): string[] {
    return wordsOf(name).filter(
        word => !LEGAL_FORM_WORDS.has(word) && !FILLER_WORDS.has(word)
    );
}

/**
 * 회사 이름에서 끝의 법인 형태 표기를 뗀다(`Rigetti Computing, Inc.` → `Rigetti Computing`,
 * `Samsung Electronics Co., Ltd.` → `Samsung Electronics`). 대소문자와 이름 안의 문장부호는 그대로 둔다 — 검색어에 넣을
 * 표기다. 따옴표는 뺀다(검색 연산자로 읽힌다).
 */
export function brandNameOf(companyName: string): string {
    const strip = (name: string): string => {
        const match = /^(.*?)[\s,]+([^\s,]+)$/.exec(name);
        if (match === null) return name;
        const [, head = '', last = ''] = match;
        const isLegalForm = wordsOf(last).every(word =>
            LEGAL_FORM_WORDS.has(word)
        );
        return isLegalForm && wordsOf(last).length > 0 ? strip(head) : name;
    };
    return strip(companyName.replace(QUERY_UNSAFE, ' ').trim());
}

/**
 * X 계정의 표시 이름이 그 회사의 이름인가. 회사 이름들(영문·한글) 가운데 하나에 대해, 표시 이름의 낱말이 전부 그 회사
 * 이름의 낱말이고(법인 형태·"공식" 같은 표시는 빼고 견준다) 회사 이름의 첫 낱말을 포함하면 참이다: `NVIDIA` ↔
 * `NVIDIA Corporation`, `Meta` ↔ `Meta Platforms, Inc.`, `Acme Robotics (Official)` ↔ `Acme Robotics`.
 *
 * 회사 이름에 없는 낱말이 하나라도 있으면 거짓이다 — 사람 이름을 쓰는 계정(창업자·임원의 개인 계정)이 그렇다:
 * `Chad Rigetti`, `Jane Doe | Acme`. 회사 이름의 뒤쪽 낱말만 쓰는 이름(`Computing`)도 거짓이다.
 *
 * 이것만으로 회사 계정이라고 보지 않는다(이름은 누구나 쓴다). 다른 근거를 갖춘 후보에서 개인 계정을 거르는 조건이다.
 */
export function displayNameMatchesCompany(
    displayName: string,
    companyNames: readonly string[]
): boolean {
    const display = brandWordsOf(displayName);
    if (display.length === 0) return false;
    return companyNames.some(companyName => {
        const brand = brandWordsOf(companyName);
        const [first] = brand;
        if (first === undefined) return false;
        return (
            display.includes(first) &&
            display.every(word => brand.includes(word))
        );
    });
}
