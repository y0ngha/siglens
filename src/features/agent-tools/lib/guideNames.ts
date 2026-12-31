import type { GuideEntry } from '@/entities/guide/types';
import { guideNamesOf, normalizeGuideText } from '@/shared/lib/guideSearch';

/**
 * `get_guide`가 가이드 글을 이름으로 찾는 규칙.
 *
 * 도구는 첫 결과가 곧 답이라 허브 검색(`searchGuide`)보다 엄격하다. 이름이 같은 글을 먼저 찾고, 없으면 제목에
 * 질의가 든 글을 찾는다. 다른 이름의 일부와 요약은 보지 않는다: "가격", "매매", "trend"처럼 흔한 말이 엉뚱한 글을 답으로
 * 만든다. 언어를 넘나드는 순서와 화면 용어는 `server/tools/getGuide.ts`가 맡는다.
 */

/** 결과가 있는 검색. 첫 항목이 답이다. */
export type GuideMatches = readonly [GuideEntry, ...GuideEntry[]];

/** 한 단계의 검색. 결과는 중복 없이 `limit`건까지다. */
export type GuideFinder = (
    entries: readonly GuideEntry[],
    text: string,
    limit: number
) => GuideMatches | null;

/** 이보다 짧은 말은 단·복수를 넘나들지 않는다("eps"와 "ep", "bo"와 "bos"는 다른 말이다). */
const MIN_STEM_CHARS = 3;
const EAST_ASIAN_LETTER_RE =
    /[\p{Script=Hangul}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;

/** 말 하나와 그 복수형. s로 끝나는 말에는 s를 더 붙이지 않는다("cros"가 "cross"에 맞지 않게). */
function pluralPattern(stem: string): string {
    return `${RegExp.escape(stem)}${stem.endsWith('s') ? '(?:es)?' : '(?:e?s)?'}`;
}

/** `text`와 그 단·복수형을 찾는 정규식 조각. 동아시아 문자가 든 말은 그대로다. */
function wordPattern(text: string): string {
    if (EAST_ASIAN_LETTER_RE.test(text)) return RegExp.escape(text);
    const stems = [
        text,
        ...['s', 'es']
            .filter(ending => text.endsWith(ending))
            .map(ending => text.slice(0, -ending.length)),
    ].filter(stem => stem.length >= MIN_STEM_CHARS);
    if (stems.length === 0) return RegExp.escape(text);
    return `(?:${stems.map(pluralPattern).join('|')})`;
}

const withoutSpaces = (text: string): string => text.replace(/\s+/gu, '');

/** 이름이 질의와 같은가. 동아시아 문자가 든 이름은 띄어쓰기를 빼고 견준다("갭상승" = "갭 상승"). */
function isNamed(entry: GuideEntry, text: string): boolean {
    const whole = new RegExp(`^${wordPattern(text)}$`, 'u');
    return guideNamesOf(entry).some(
        name =>
            whole.test(name) ||
            (EAST_ASIAN_LETTER_RE.test(name) &&
                withoutSpaces(name) === withoutSpaces(text))
    );
}

const LETTER_OR_DIGIT_RE = /[\p{L}\p{N}]/u;

/**
 * 동아시아 문자 질의가 제목에서 처음 나오는 자리. 없으면 음수다. 제목의 띄어쓰기는 건너뛰어 찾는다("이동 평균선"은
 * "이동평균선"에, "확장형패턴"은 "확장형 패턴"에 맞는다). 다만 띄어쓰기를 건너뛴 일치는 낱말의 처음과 끝에 맞아야 한다:
 * "하락장"은 "하락 장악형"의 앞 조각일 뿐 그 글이 다루는 말이 아니다. 띄어쓰기를 건너뛰지 않은 일치는 낱말 안의 부분
 * 문자열도 받는다("평균선"은 "이동평균선").
 */
function eastAsianPositionInTitle(title: string, text: string): number {
    const pattern = new RegExp(
        [...withoutSpaces(text)].map(char => RegExp.escape(char)).join('\\s*'),
        'yu'
    );
    for (let from = 0; from < title.length; from += 1) {
        pattern.lastIndex = from;
        const match = pattern.exec(title);
        if (match === null) continue;
        const [found] = match;
        const crossesSpace = /\s/u.test(found);
        const startsWord = !LETTER_OR_DIGIT_RE.test(title.charAt(from - 1));
        const endsWord = !LETTER_OR_DIGIT_RE.test(
            title.charAt(from + found.length)
        );
        if (!crossesSpace || (startsWord && endsWord)) return from;
    }
    return -1;
}

/** 제목에서 질의가 처음 나오는 자리. 없으면 음수다. */
function positionInTitle(entry: GuideEntry, text: string): number {
    const title = normalizeGuideText(entry.title);
    // 한 글자는 띄어 쓴 낱말 하나와 같아야 한다("갭"은 "갭 분석"에 맞고 "금"은 "자금 흐름"에 맞지 않는다).
    if ([...text].length === 1)
        return title.search(
            new RegExp(`(?<!\\S)${RegExp.escape(text)}(?!\\S)`, 'u')
        );
    if (EAST_ASIAN_LETTER_RE.test(text))
        return eastAsianPositionInTitle(title, text);
    // 라틴 문자는 낱말 경계에서만 본다("gold"는 "Golden Cross"에 맞지 않는다).
    return title.search(
        new RegExp(
            `(?<![\\p{L}\\p{N}])${wordPattern(text)}(?![\\p{L}\\p{N}])`,
            'u'
        )
    );
}

/**
 * 제목에 질의가 든 글. 제목이 질의로 시작하는 글이 먼저고, 그 안에서는 짧은 제목이 먼저다: 긴 제목은 대개 그 개념의
 * 갈래다("갭"은 "갭 지속형(…)"보다 "갭 분석"). 질의가 제목 중간에 든 글은 입력 순서를 지킨다.
 */
function titleMatches(
    entries: readonly GuideEntry[],
    text: string
): GuideEntry[] {
    const found = entries.map(entry => ({
        entry,
        at: positionInTitle(entry, text),
    }));
    return [
        ...found
            .filter(({ at }) => at === 0)
            .toSorted((a, b) => a.entry.title.length - b.entry.title.length),
        ...found.filter(({ at }) => at > 0),
    ].map(({ entry }) => entry);
}

function finder(
    find: (entries: readonly GuideEntry[], text: string) => GuideEntry[]
): GuideFinder {
    return (entries, query, limit) => {
        const text = normalizeGuideText(query);
        if (text === '') return null;
        const [best, ...others] = [...new Set(find(entries, text))].slice(
            0,
            limit
        );
        return best === undefined ? null : [best, ...others];
    };
}

/** 이름이 질의와 같은 글. 나머지 자리는 제목에 그 말이 든 글로 채운다. */
export const findByExactName = finder((entries, text) => {
    const named = entries.filter(entry => isNamed(entry, text));
    return named.length === 0 ? [] : [...named, ...titleMatches(entries, text)];
});

/** 제목에 질의가 든 글. */
export const findByTitle = finder(titleMatches);
