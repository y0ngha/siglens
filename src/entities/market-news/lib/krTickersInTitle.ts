import {
    KR_CATEGORY_IDS,
    TICKER_CATEGORIES,
} from '@/shared/config/popular-tickers';

/** 제목 하나에 붙이는 최대 종목 수. */
const MAX_TICKERS = 3;

/**
 * 이름 바로 뒤에 붙으면 다른 회사나 다른 것이 되는 말(`카카오뱅크`, `현대차증권`, `기아타이거즈`). 앞쪽 이름의 기사로
 * 잘못 잇지 않게 한다.
 */
const OTHER_COMPANY_SUFFIX =
    '뱅크|페이|게임|모빌리티|엔터|증권|카드|생명|화재|보험|캐피탈|머티|에이치엔|타이거즈|건설|중공업|물산|전기|제약|웹툰|서비스|헬스케어|파이낸셜|대책';

/** 세 글자 이상이지만 기사에서 다른 뜻으로 쓰이는 이름(`나무가 쓰러져`, `NEW YORK`). */
const AMBIGUOUS_NAMES: ReadonlySet<string> = new Set(['나무가', 'NEW']);

/** 흔한 낱말이나 사람 이름과 겹치기 쉬운 두 글자 이름은 뺀다. `기아`는 증권 기사에서 회사로 쓰인다. */
const MIN_NAME_LENGTH = 3;
const SHORT_NAME_EXCEPTIONS: ReadonlySet<string> = new Set(['기아']);

const TICKER_OF_NAME: ReadonlyMap<string, string> = new Map(
    TICKER_CATEGORIES.filter(({ id }) => KR_CATEGORY_IDS.has(id))
        .flatMap(({ items }) => items)
        .filter(
            ({ name }) =>
                !AMBIGUOUS_NAMES.has(name) &&
                (name.length >= MIN_NAME_LENGTH ||
                    SHORT_NAME_EXCEPTIONS.has(name))
        )
        .map(({ name, symbol }) => [name, symbol])
);

/** 이름 속 정규식 특수 문자를 글자 그대로로 바꾼다(`JYP Ent.`의 점). */
const escaped = (name: string): string =>
    name.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);

// 긴 이름을 먼저 찾는다 — `에코프로비엠`을 `에코프로`로 읽지 않는다.
const NAME_PATTERN = new RegExp(
    `(?<![가-힣A-Za-z0-9])(${[...TICKER_OF_NAME.keys()]
        .toSorted((a, b) => b.length - a.length)
        .map(escaped)
        .join('|')})(?!${OTHER_COMPANY_SUFFIX}|[A-Za-z0-9])`,
    'gu'
);

/**
 * 기사 제목에 이름이 나온 한국 종목의 티커(나온 순서, 겹침 없이, 최대 {@link MAX_TICKERS}개).
 *
 * 한국 뉴스 피드(네이버)는 관련 종목을 주지 않아 카드에서 종목 화면으로 가는 길이 없었다. 인기 종목 목록에 있는
 * 이름만 찾는다 — 그 종목들이 색인되는 화면을 갖고 있고, 모르는 이름을 짐작해 잇지 않는다.
 */
export function krTickersInTitle(title: string): string[] {
    const tickers = [...title.matchAll(NAME_PATTERN)].flatMap(([, name]) => {
        const ticker = TICKER_OF_NAME.get(name ?? '');
        return ticker === undefined ? [] : [ticker];
    });
    return [...new Set(tickers)].slice(0, MAX_TICKERS);
}
