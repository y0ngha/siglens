import 'server-only';
import {
    classKey,
    indexListedCiks,
} from '@/entities/investor-flows/lib/companyTickers';
import { fetchCompanyTickersJson } from '@/shared/api/sec/secClient';
import { getOrSetCache } from '@/shared/cache/getOrSetCache';
import {
    MS_PER_HOUR,
    MS_PER_MINUTE,
    MS_PER_SECOND,
    SECONDS_PER_DAY,
} from '@/shared/config/time';

const LISTED_CIKS_CACHE_KEY = 'sec:listed-ciks:v1';
/** 메모리에 둔 표를 다시 읽는 간격. 맵에 없는 심볼이 조회될 때마다 큰 Redis 값을 받지 않으려는 것이다. */
const MEMORY_TTL_MS = MS_PER_HOUR;
/**
 * 요청 경로라 재시도하지 않고, 슬롯 대기까지 합쳐 이 안에 끝낸다(SERVER.md#SA-14). 펀드 판정 3초와 제출 목록, 색인, 문서 앞부분
 * 8초씩을 더하면 에이전트 도구의 제한 시간 30초와 같다(SERVER.md#CC-7). 앞의 DB 조회는 이 합에 들어 있지 않다.
 */
const FETCH_BUDGET_MS = 3 * MS_PER_SECOND;
/** 이보다 적으면 형식이 바뀐 것으로 보고 쓰지 않는다. 실제 파일은 이보다 훨씬 많다. */
const MIN_LISTED_TICKERS = 1_000;

/** 읽지 못한 뒤 다시 시도하기까지의 간격. SEC가 막았을 때 계속 두드리면 차단이 길어진다. */
const RETRY_COOLDOWN_MS = 5 * MS_PER_MINUTE;

interface ListedCiks {
    readonly ciks: Record<string, number>;
    readonly loadedAt: number;
}

const memory: { entry: ListedCiks | null; failedAt: number } = {
    entry: null,
    failedAt: Number.NEGATIVE_INFINITY,
};

/** 목록을 받아 조회표로 만든다. 없는 파일이나 형식이 바뀐 파일을 "아무도 없음"으로 캐시하지 않도록 던진다. */
async function fetchListedCiks(): Promise<Record<string, number>> {
    const listed = indexListedCiks(
        await fetchCompanyTickersJson({
            maxRetries: 0,
            timeoutMs: FETCH_BUDGET_MS,
            totalBudgetMs: FETCH_BUDGET_MS,
        })
    );
    if (Object.keys(listed).length < MIN_LISTED_TICKERS)
        throw new Error('company tickers unavailable');
    return listed;
}

/** 메모리의 표가 오래됐으면 다시 읽는다. 읽지 못하면 오래된 표라도 쓰고(SERVER.md#DC-7), 쥔 표가 없으면 던진다. */
async function loadListedCiks(): Promise<Record<string, number>> {
    const { entry: held, failedAt } = memory;
    const now = Date.now();
    if (held !== null && now - held.loadedAt < MEMORY_TTL_MS) return held.ciks;
    if (now - failedAt < RETRY_COOLDOWN_MS) {
        if (held !== null) return held.ciks;
        throw new Error('company tickers cooling down');
    }
    try {
        const ciks = await getOrSetCache(
            LISTED_CIKS_CACHE_KEY,
            SECONDS_PER_DAY,
            fetchListedCiks
        );
        memory.entry = { ciks, loadedAt: Date.now() };
        return ciks;
    } catch (error) {
        memory.failedAt = Date.now();
        if (held !== null) return held.ciks;
        throw error;
    }
}

/**
 * SEC의 현재 티커 목록에서 심볼의 CIK를 찾는다. 목록에 없으면 `null`, 목록을 읽지 못했고 쥔 표도 없으면 던진다.
 *
 * `sec_cik_symbol_map`에 없는 회사를 위한 두 번째 조회다. 그 맵은 CUSIP 하나에 심볼 하나만 두는 유니버스로 거르는데, 티커가
 * 바뀌면(`SQ` → `XYZ`) 옛 티커가 자리를 쥐고 있어 새 티커가 들어가지 못한다. SEC 목록에는 지금 쓰는 티커가 있다.
 */
export async function findListedCik(symbol: string): Promise<number | null> {
    return (await loadListedCiks())[classKey(symbol)] ?? null;
}

/** 테스트 사이에 메모리의 표를 비운다. */
export function __resetListedCiksForTests(): void {
    memory.entry = null;
    memory.failedAt = Number.NEGATIVE_INFINITY;
}
