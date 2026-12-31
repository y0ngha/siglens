/** 순위에 올릴 한 줄: 이름(심볼)과 기준 값. 값이 없거나 유한하지 않으면 순위에 넣지 않는다. */
export interface RankingEntry {
    name: string;
    value: number | null | undefined;
}

/** 값이 있어 순위에 든 한 줄. */
export interface RankedEntry {
    name: string;
    value: number;
}

/**
 * `ranking` 필드: 기준 이름을 단 순위 하나와, 값이 없어 순위에 넣지 못한 이름들. `tied`는 값이 같은 이름의 묶음(둘 이상)이고
 * 그런 묶음이 없으면 키가 없다.
 */
export type RankingView<K extends string> = Record<K, string[]> & {
    tied?: string[][];
    unranked: string[];
};

/** 큰 값부터 줄 세운다. 같은 값은 입력 순서를 지킨다. */
export function rankEntries(entries: readonly RankingEntry[]): {
    ranked: RankedEntry[];
    unranked: string[];
} {
    return {
        ranked: entries
            .flatMap(({ name, value }) =>
                typeof value === 'number' && Number.isFinite(value)
                    ? [{ name, value }]
                    : []
            )
            .toSorted((a, b) => b.value - a.value),
        unranked: entries
            .filter(({ value }) => !Number.isFinite(value))
            .map(({ name }) => name),
    };
}

/** 값이 같은 이름의 묶음(둘 이상만). 없으면 빈 객체라 키가 실리지 않는다. */
export function tiedField(ranked: readonly RankedEntry[]): {
    tied?: string[][];
} {
    const tied = [...new Set(ranked.map(({ value }) => value))]
        .map(value =>
            ranked
                .filter(entry => entry.value === value)
                .map(({ name }) => name)
        )
        .filter(names => names.length > 1);
    return tied.length > 0 ? { tied } : {};
}

/**
 * 여러 종목 결과의 순위. 큰 값이 먼저이고 같은 값은 입력 순서를 지키되 `tied`로 같다고 밝힌다. "가장 많이 오른 종목"을 모델이
 * 숫자를 견주어 고르다 틀리던 것을 막는다. 종목이 둘이 안 되거나 값이 있는 종목이 하나도 없으면 `null`이고, 호출부는 필드를 싣지
 * 않는다.
 *
 * @param key - 결과에 실릴 순위 이름. 무엇을 기준으로 했는지 말한다(`byChangePct`).
 */
export function rankingBy<K extends string>(
    key: K,
    entries: readonly RankingEntry[]
): RankingView<K> | null {
    const { ranked, unranked } = rankEntries(entries);
    if (entries.length < 2 || ranked.length === 0) return null;
    // 계산된 키(`[key]`)는 타입이 `string`으로 넓어져 K를 되살리려면 단언이 필요하다.
    return {
        [key]: ranked.map(({ name }) => name),
        ...tiedField(ranked),
        unranked,
    } as RankingView<K>;
}
