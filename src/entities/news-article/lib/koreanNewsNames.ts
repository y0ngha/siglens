import { koreanSearchKey } from '@/entities/ticker/lib/koreanSearchKey';
import { KOREAN_SEARCH_ALIASES } from '@/shared/config/korean-search-aliases';

/** 우선주 코드는 끝자리가 0이 아니고 이름이 `우`, `2우B`처럼 끝난다. 기사는 대부분 보통주 이름으로 나온다. */
const KR_PREFERRED_CODE = /^\d{5}[^0]\./;
const PREFERRED_SUFFIX = /\d?우[A-C]?$/;

/** 기사를 찾을 때 쓰는 종목의 한국어 이름. */
export interface KoreanNewsNames {
    /** 검색어로 쓸 이름. */
    readonly query: string;
    /** 제목에 이 가운데 하나가 있으면 그 종목의 기사로 본다(`koreanSearchKey`로 고른 키). */
    readonly titleKeys: readonly string[];
}

/**
 * 표시용 이름에서 기사 제목에 실제로 쓰이는 이름들을 뽑는다. `알파벳(구글)`은 기사에 그대로 나오지 않으므로 괄호 안팎을
 * 나누고, 괄호 안(사람들이 검색하는 말)을 검색어로 쓴다.
 */
export function koreanNewsNames(symbol: string, name: string): KoreanNewsNames {
    const [, outside, inside] = name.match(/^([^(]+)\(([^)]+)\)$/) ?? [];
    const common = KR_PREFERRED_CODE.test(symbol)
        ? name.replace(PREFERRED_SUFFIX, '')
        : name;
    const query = inside ?? common;
    const names = [
        query,
        ...(outside === undefined ? [] : [outside]),
        ...(KOREAN_SEARCH_ALIASES.get(symbol) ?? []),
    ];
    return { query: query.trim(), titleKeys: names.map(koreanSearchKey) };
}

/** 미국 주식의 검색어. 이름이 일상어와 겹쳐("애플", "메타") 이름만으로는 무관한 기사가 나온다. */
export const stockNewsQuery = ({ query }: KoreanNewsNames): string =>
    `${query} 주가`;

/** 기사 제목에 종목의 이름이 있는가. 띄어쓰기와 비슷한 소리의 표기 차이는 무시한다. */
export function titleMentions(
    title: string,
    { titleKeys }: KoreanNewsNames
): boolean {
    const key = koreanSearchKey(title);
    return titleKeys.some(name => key.includes(name));
}
