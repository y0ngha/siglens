import { MS_PER_DAY } from '@/shared/config/time';

/**
 * 한 매체가 글의 기사 목록을 혼자 채우지 않게 하는 상한. 먼저 이 상한 안에서 고르고, 자리가 남으면 상한을 넘겨서라도 채운다
 * (매체가 하나뿐인 날에 기사 수가 줄지 않게).
 */
const NEWS_PER_OUTLET_SOFT_CAP = 4;

/** 한 분류(실적·거시·규제 등)가 목록을 혼자 채우지 않게 하는 상한. 매체 상한과 같이 먼저 지키고, 남는 자리에서만 넘긴다. */
const NEWS_PER_CATEGORY_SOFT_CAP = 8;

/**
 * 제목이 이 값 이상 닮으면 같은 소식의 다른 기사로 보고 최신 한 건만 남긴다. 제목 문자 2-gram의 Jaccard 유사도다.
 * 같은 소식을 여러 매체가 받아쓰면 목록이 한 이야기로 덮여 다른 뉴스가 밀려난다.
 */
const NEWS_TITLE_DUPLICATE_THRESHOLD = 0.6;

/** 정규화한 제목이 이보다 짧으면 같은 소식인지 가릴 수 없어 비교하지 않는다. */
const MIN_TITLE_CHARS_FOR_DUPLICATE = 10;

/** 제목 앞의 `[속보]`·`[단독]` 같은 꼬리표. 같은 소식의 기사끼리 다르게 붙어 비교를 흐린다. */
const TITLE_TAG_RE = /^\s*(?:[[(【<]\s*[^\])】>]{1,8}\s*[\])】>]\s*)+/u;

/** 고를 후보 한 건. 호출부가 원래 행을 그대로 받도록 제네릭으로 둔다. */
interface NewsCandidate {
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
function dropDuplicateTitles<T extends NewsCandidate>(
    candidates: readonly T[]
): T[] {
    const kept = candidates.reduce<
        readonly { candidate: T; grams: Set<string> | null }[]
    >((acc, candidate) => {
        const normalized = normalizeTitle(candidate.title);
        const grams =
            [...normalized].length >= MIN_TITLE_CHARS_FOR_DUPLICATE
                ? bigrams(normalized)
                : null;
        const duplicate =
            grams !== null &&
            acc.some(
                other =>
                    other.grams !== null &&
                    jaccard(grams, other.grams) >=
                        NEWS_TITLE_DUPLICATE_THRESHOLD
            );
        return duplicate ? acc : [...acc, { candidate, grams }];
    }, []);
    return kept.map(entry => entry.candidate);
}

/** 라운드로빈이 지금까지 고른 기사와 매체·분류별 개수. 차례마다 새 값을 만든다. */
interface Tally<T extends NewsCandidate> {
    readonly picked: readonly T[];
    readonly perOutlet: ReadonlyMap<string, number>;
    readonly perCategory: ReadonlyMap<string, number>;
}

const EMPTY_TALLY: Tally<never> = {
    picked: [],
    perOutlet: new Map(),
    perCategory: new Map(),
};

function withinCaps<T extends NewsCandidate>(
    tally: Tally<T>,
    candidate: T
): boolean {
    return (
        (tally.perOutlet.get(candidate.outlet) ?? 0) <
            NEWS_PER_OUTLET_SOFT_CAP &&
        (candidate.category === null ||
            (tally.perCategory.get(candidate.category) ?? 0) <
                NEWS_PER_CATEGORY_SOFT_CAP)
    );
}

function addToTally<T extends NewsCandidate>(
    tally: Tally<T>,
    candidate: T
): Tally<T> {
    const { outlet, category } = candidate;
    return {
        picked: [...tally.picked, candidate],
        perOutlet: new Map([
            ...tally.perOutlet,
            [outlet, (tally.perOutlet.get(outlet) ?? 0) + 1],
        ]),
        perCategory:
            category === null
                ? tally.perCategory
                : new Map([
                      ...tally.perCategory,
                      [category, (tally.perCategory.get(category) ?? 0) + 1],
                  ]),
    };
}

/** 구간마다 상한 안의 가장 최신 기사를 한 건씩 고르는 한 바퀴. 자리가 차면 남은 구간은 건너뛴다. */
function pickOneRound<T extends NewsCandidate>(
    queues: readonly (readonly T[])[],
    limit: number,
    tally: Tally<T>
): Tally<T> {
    return queues.reduce((acc, queue) => {
        if (acc.picked.length >= limit) return acc;
        const next = queue.find(
            candidate =>
                !acc.picked.includes(candidate) && withinCaps(acc, candidate)
        );
        return next === undefined ? acc : addToTally(acc, next);
    }, tally);
}

/**
 * 자리가 차거나 한 바퀴 돌아도 더 고를 게 없을 때까지 바퀴를 돈다. 바퀴마다 한 건 이상 늘거나 멈추므로 깊이는 `limit`을
 * 넘지 않는다.
 */
function fillRounds<T extends NewsCandidate>(
    queues: readonly (readonly T[])[],
    limit: number,
    tally: Tally<T>
): Tally<T> {
    if (tally.picked.length >= limit) return tally;
    const next = pickOneRound(queues, limit, tally);
    return next.picked.length === tally.picked.length
        ? next
        : fillRounds(queues, limit, next);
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
    const buckets = Map.groupBy(unique, candidate =>
        Math.max(0, Math.floor((untilMs - candidate.publishedMs) / MS_PER_DAY))
    );
    const queues = [...buckets.entries()]
        .toSorted(([a], [b]) => a - b)
        .map(([, queue]) => queue);

    const roundRobin = fillRounds(queues, limit, EMPTY_TALLY);
    const pickedSet = new Set<T>(roundRobin.picked);
    const rest = unique
        .filter(candidate => !pickedSet.has(candidate))
        .slice(0, Math.max(0, limit - roundRobin.picked.length));
    const picked = new Set<T>([...roundRobin.picked, ...rest]);

    return unique.filter(candidate => picked.has(candidate));
}
