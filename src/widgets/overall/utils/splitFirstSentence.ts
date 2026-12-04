/** 강조·코드 표식과 줄 머리의 제목·목록 기호. 요약 카드는 평문이라 모두 뗀다. */
const INLINE_MARKUP = /\*\*|__|`/g;
const LINE_PREFIX = /^\s*(?:#{1,6}\s+|[-*+]\s+|\d+\.\s+|>\s*)/;

/**
 * 문장 끝. 마침표·물음표·느낌표는 뒤에 공백이나 끝이 올 때만 끝으로 본다 — `150.57달러`의 소수점에서
 * 자르지 않는다. 일본어·중국어의 `。！？`는 띄어 쓰지 않으므로 바로 끝이다.
 */
const SENTENCE_END = /[.!?](?=\s|$)|[。！？]/g;

/**
 * 마침표로 끝나지만 문장 끝이 아닌 약어(소문자로 비교). 영어 종목명·지명이 문장 안에 자주 나온다
 * (`Apple Inc.`, `U.S.`). 대문자 한 글자 이니셜(`J. P.`)은 {@link isAbbreviation}이 따로 본다.
 */
const ABBREVIATIONS: ReadonlySet<string> = new Set([
    'inc',
    'corp',
    'co',
    'ltd',
    'llc',
    'plc',
    'vs',
    'e.g',
    'i.e',
    'u.s',
    'u.k',
    'jr',
    'sr',
    'mr',
    'ms',
    'dr',
    'no',
    'etc',
]);

/** `text`의 `dotIndex` 마침표가 약어·이니셜의 일부인가. 마침표 앞 공백까지의 낱말로 판정한다. */
function isAbbreviation(text: string, dotIndex: number): boolean {
    const before = text.slice(0, dotIndex);
    const word = before.slice(before.search(/\S+$/));
    if (/^[A-Z]$/.test(word)) return true;
    return ABBREVIATIONS.has(word.replace(/^[("'“‘]+/, '').toLowerCase());
}

/** {@link splitFirstSentence}의 결과. */
export interface SplitSentence {
    /** 첫 문장(마크다운 표식 없음). */
    first: string;
    /** 나머지 문장들(평문). 없으면 빈 문자열. */
    rest: string;
}

/**
 * 짧은 마크다운 단락을 평문으로 바꿔 첫 문장과 나머지로 나눈다. 비었으면 `null`.
 *
 * 종합 결과 맨 위 요약 카드가 쓴다. 새 AI 필드를 만들지 않고 이미 받은 문장을 잘라 쓴다.
 */
export function splitFirstSentence(text: string): SplitSentence | null {
    const plain = text
        .split('\n')
        .map(line => line.replace(LINE_PREFIX, '').trim())
        .filter(line => line.length > 0)
        .join(' ')
        .replace(INLINE_MARKUP, '')
        .trim();
    if (plain.length === 0) return null;
    const end = [...plain.matchAll(SENTENCE_END)].find(
        match => match[0] !== '.' || !isAbbreviation(plain, match.index)
    );
    if (end === undefined) return { first: plain, rest: '' };
    const cut = end.index + 1;
    return { first: plain.slice(0, cut).trim(), rest: plain.slice(cut).trim() };
}
