import { MS_PER_DAY } from '@/shared/config/time';

/**
 * 한 매체가 글의 기사 목록을 혼자 채우지 않게 하는 상한. 먼저 이 상한 안에서 고르고, 자리가 남으면 상한을 넘겨서라도 채운다
 * (매체가 하나뿐인 날에 기사 수가 줄지 않게).
 */
export const NEWS_PER_OUTLET_SOFT_CAP = 4;

/** 한 분류(실적·거시·규제 등)가 목록을 혼자 채우지 않게 하는 상한. 매체 상한과 같이 먼저 지키고, 남는 자리에서만 넘긴다. */
export const NEWS_PER_CATEGORY_SOFT_CAP = 8;

/**
 * 제목이 이 값 이상 닮으면 같은 소식의 다른 기사로 보고 최신 한 건만 남긴다. 제목 문자 2-gram의 Jaccard 유사도다.
 * 같은 소식을 여러 매체가 받아쓰면 목록이 한 이야기로 덮여 다른 뉴스가 밀려난다.
 */
export const NEWS_TITLE_DUPLICATE_THRESHOLD = 0.6;

/** 정규화한 제목이 이보다 짧으면 같은 소식인지 가릴 수 없어 비교하지 않는다. */
const MIN_TITLE_CHARS_FOR_DUPLICATE = 10;

/** 제목 앞의 `[속보]`·`[단독]` 같은 꼬리표. 같은 소식의 기사끼리 다르게 붙어 비교를 흐린다. */
const TITLE_TAG_RE = /^\s*(?:[[(【<]\s*[^\])】>]{1,8}\s*[\])】>]\s*)+/u;

/** 고를 후보 한 건. 호출부가 원래 행을 그대로 받도록 제네릭으로 둔다. */
export interface NewsCandidate {
    publishedMs: number;
    /** 화면에 쓰는 매체 이름(`outletOfArticle`). */
    outlet: string;
    /** 뉴스 카드 분석의 분류. 분석이 못 정했으면 `null`이다. */
    category: string | null;
    title: string;
}

function normalizeTitle(title: string): string {
    return title.replace(TITLE_TAG_RE, '').replace(/[\s\p{P}\p{S}]/gu, '');
}

function bigrams(text: string): Set<string> {
    const chars = [...text];
    return new Set(
        Array.from({ length: Math.max(0, chars.length - 1) }, (_, start) =>
            chars.slice(start, start + 2).join('')
        )
    );
}

function jaccard(left: Set<string>, right: Set<string>): number {
    if (left.size === 0 || right.size === 0) return 0;
    const shared = [...left].filter(gram => right.has(gram)).length;
    return shared / (left.size + right.size - shared);
}

/** 제목이 거의 같은 기사(같은 소식의 받아쓰기)를 지운다. 입력은 최신순이고, 겹치면 먼저 온(최신) 기사를 남긴다. */
export function dropDuplicateTitles<T extends NewsCandidate>(
    candidates: readonly T[]
): T[] {
    const kept: { candidate: T; grams: Set<string> | null }[] = [];
    for (const candidate of candidates) {
        const normalized = normalizeTitle(candidate.title);
        const grams =
            [...normalized].length >= MIN_TITLE_CHARS_FOR_DUPLICATE
                ? bigrams(normalized)
                : null;
        const duplicate =
            grams !== null &&
            kept.some(
                other =>
                    other.grams !== null &&
                    jaccard(grams, other.grams) >=
                        NEWS_TITLE_DUPLICATE_THRESHOLD
            );
        if (!duplicate) kept.push({ candidate, grams });
    }
    return kept.map(entry => entry.candidate);
}

/**
 * 글에 실을 기사를 고른다. 입력은 창 안의 최신순 후보다.
 *
 * 1. 제목이 거의 같은 기사는 최신 한 건만 남긴다.
 * 2. 창을 `untilMs`부터 거꾸로 24시간씩 나눠, 각 구간에서 돌아가며 한 건씩 고른다. 주말을 낀 창(금요일 마감 → 월요일)에서
 *    최신 기사만 자르면 월요일 아침 기사가 목록을 채워 주말 소식이 빠진다 — 구간마다 차례를 주면 날마다 고르게 들어온다.
 * 3. 차례마다 매체·분류 상한을 넘기는 기사는 건너뛴다. 모든 구간을 돌아도 더 못 고르면 남은 기사를 최신순으로 채운다.
 *
 * 결과는 최신순이다(기사 id 순서가 바뀌지 않게).
 */
export function selectSnapshotNews<T extends NewsCandidate>(
    candidates: readonly T[],
    untilMs: number,
    limit: number
): T[] {
    const unique = dropDuplicateTitles(candidates);
    const buckets = new Map<number, T[]>();
    for (const candidate of unique) {
        const index = Math.max(
            0,
            Math.floor((untilMs - candidate.publishedMs) / MS_PER_DAY)
        );
        buckets.set(index, [...(buckets.get(index) ?? []), candidate]);
    }
    const queues = [...buckets.entries()]
        .toSorted(([a], [b]) => a - b)
        .map(([, queue]) => queue);

    const picked = new Set<T>();
    const perOutlet = new Map<string, number>();
    const perCategory = new Map<string, number>();
    const withinCaps = (candidate: T): boolean =>
        (perOutlet.get(candidate.outlet) ?? 0) < NEWS_PER_OUTLET_SOFT_CAP &&
        (candidate.category === null ||
            (perCategory.get(candidate.category) ?? 0) <
                NEWS_PER_CATEGORY_SOFT_CAP);
    const take = (candidate: T): void => {
        picked.add(candidate);
        perOutlet.set(
            candidate.outlet,
            (perOutlet.get(candidate.outlet) ?? 0) + 1
        );
        if (candidate.category !== null) {
            perCategory.set(
                candidate.category,
                (perCategory.get(candidate.category) ?? 0) + 1
            );
        }
    };

    // 라운드로빈은 "한 바퀴 돌아도 더 고를 게 없다"는 수렴 조건으로 끝난다(CONVENTIONS 반복문 예외). 차례마다 앞서 고른
    // 기사가 상한 계산에 들어가야 해서 reduce 한 번으로 펴면 상태를 들고 다니는 누산기가 돼 더 읽기 어렵다.
    let progressed = true;
    while (picked.size < limit && progressed) {
        progressed = false;
        for (const queue of queues) {
            if (picked.size >= limit) break;
            const next = queue.find(
                candidate => !picked.has(candidate) && withinCaps(candidate)
            );
            if (next !== undefined) {
                take(next);
                progressed = true;
            }
        }
    }
    for (const candidate of unique) {
        if (picked.size >= limit) break;
        if (!picked.has(candidate)) take(candidate);
    }

    return unique.filter(candidate => picked.has(candidate));
}
