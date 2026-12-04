vi.mock('server-only', () => ({}));

const { cache, x, wikidata, budget, deferrals } = vi.hoisted(() => ({
    deferrals: { counts: new Map<string, number>() },
    cache: {
        store: new Map<string, unknown>(),
        writes: [] as { key: string; ttl: number }[],
    },
    x: {
        token: 'tok' as string | null,
        users: vi.fn(),
        timeline: vi.fn(),
    },
    wikidata: { fetch: vi.fn() },
    budget: {
        reserve: vi.fn(
            async (
                _units: number,
                _options: BudgetOptions
            ): Promise<Reservation> => 'reserved'
        ),
        refund: vi.fn(
            async (_units: number, _options: BudgetOptions): Promise<void> =>
                undefined
        ),
    },
}));

vi.mock('@/shared/cache/getOrSetCache', () => ({
    getOrSetCache: async (
        key: string,
        ttl: number | ((value: unknown) => number),
        fetcher: () => Promise<unknown>
    ) => {
        if (cache.store.has(key)) return cache.store.get(key);
        const value = await fetcher();
        cache.store.set(key, value);
        cache.writes.push({
            key,
            ttl: typeof ttl === 'function' ? ttl(value) : ttl,
        });
        return value;
    },
}));
vi.mock('@/shared/api/x/xClient', async importOriginal => {
    const real =
        await importOriginal<typeof import('@/shared/api/x/xClient')>();
    return {
        XApiError: real.XApiError,
        xBearerToken: () => x.token,
        fetchXUsersByUsernames: x.users,
        fetchXTimelinePage: x.timeline,
    };
});
vi.mock('@/shared/api/wikidata/stockXAccounts', () => ({
    fetchStockXAccounts: wikidata.fetch,
}));
vi.mock('../xDailyBudget', () => ({
    reserveXReads: budget.reserve,
    refundXReads: budget.refund,
}));
vi.mock('../xSearchDeferrals', () => ({
    X_SEARCH_DEFERRALS_MAX: 3,
    countXSearchDeferral: async (symbol: string) => {
        const next = (deferrals.counts.get(symbol) ?? 0) + 1;
        deferrals.counts.set(symbol, next);
        return next;
    },
    clearXSearchDeferrals: async (symbol: string) => {
        deferrals.counts.delete(symbol);
    },
}));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
    AGENT_X_POSTS_MAX,
    AGENT_X_POSTS_PAGE_SIZE,
} from '@/entities/x-posts/lib/xPostsConstants';
import { XApiError } from '@/shared/api/x/xClient';
import type { XCompanyLead } from '../../model';
import { getXPosts } from '../getXPosts';

type Reservation = 'reserved' | 'exhausted' | 'unavailable';
interface BudgetOptions {
    guest: boolean;
    now?: Date;
}

const MEMBER = { guest: false };
const PAGE = AGENT_X_POSTS_PAGE_SIZE;

const hoursAgo = (h: number) =>
    new Date(Date.now() - (h + 1) * 3_600_000).toISOString();
const rawPost = (id: string, h: number) => ({
    id,
    text: `post ${id}`,
    createdAt: hoursAgo(h),
    likes: 1,
    reposts: 0,
});
const page = (posts: ReturnType<typeof rawPost>[], hasMore = false) => ({
    posts,
    hasMore,
    billedItems: posts.length,
});
const user = (id: string, username: string, followers: number) => ({
    id,
    username,
    name: username,
    followers,
});

const TESLA_ID = '13298072';
const MUSK_ID = '44196397';

/** TSLA: 큐레이션 표가 회사(@Tesla)·CEO(@elonmusk)를 모두 채운다 — 위키데이터를 묻지 않는다. */
function teslaUsers() {
    x.users.mockResolvedValue({
        users: [
            user(TESLA_ID, 'Tesla', 30_000_000),
            user(MUSK_ID, 'elonmusk', 200_000_000),
        ],
        billedItems: 2,
    });
}

const refunds = () => budget.refund.mock.calls.map(call => call[0]);

beforeEach(() => {
    cache.store.clear();
    cache.writes.length = 0;
    deferrals.counts.clear();
    x.token = 'tok';
    x.users.mockReset();
    x.timeline.mockReset();
    wikidata.fetch.mockReset();
    budget.reserve.mockReset();
    budget.reserve.mockResolvedValue('reserved');
    budget.refund.mockClear();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

describe('getXPosts', () => {
    it('TSLA: 두 계정을 읽어 계정 행·글을 싣고, 위키데이터는 묻지 않는다', async () => {
        teslaUsers();
        x.timeline.mockImplementation(async (userId: string) =>
            userId === MUSK_ID
                ? page([rawPost('901', 1), rawPost('902', 30)], true)
                : page([rawPost('801', 5)])
        );
        const result = await getXPosts('TSLA', MEMBER);
        expect(wikidata.fetch).not.toHaveBeenCalled();
        if (result.status !== 'ok') throw new Error('expected ok');
        expect(result.accounts).toEqual([
            {
                handle: 'Tesla',
                name: 'Tesla',
                role: 'company',
                followers: 30_000_000,
                source: 'curated',
                loaded: true,
                postsInWindow: 1,
                moreInWindow: false,
            },
            {
                handle: 'elonmusk',
                name: 'Elon Musk',
                role: 'ceo',
                followers: 200_000_000,
                source: 'curated',
                loaded: true,
                postsInWindow: 2,
                moreInWindow: true,
            },
        ]);
        expect(result.posts.map(p => p.url)).toEqual([
            'https://x.com/elonmusk/status/901',
            'https://x.com/Tesla/status/801',
            'https://x.com/elonmusk/status/902',
        ]);
        expect(x.timeline).toHaveBeenCalledWith(MUSK_ID, {
            startTime: expect.any(Date),
            pageSize: PAGE,
        });
    });

    it('예산: 사용자 조회는 후보 수, 타임라인은 한 페이지를 예약하고 X가 돌려준 항목 수를 뺀 나머지를 돌려준다', async () => {
        teslaUsers();
        x.timeline.mockResolvedValue({
            posts: [rawPost('1', 1)],
            hasMore: false,
            billedItems: 3, // 모양이 틀려 버린 두 건도 과금된다
        });
        await getXPosts('TSLA', MEMBER);
        expect(budget.reserve.mock.calls.map(call => call[0])).toEqual([
            2,
            PAGE,
            PAGE,
        ]);
        expect(refunds().toSorted((a, b) => a - b)).toEqual([
            0,
            PAGE - 3,
            PAGE - 3,
        ]);
    });

    it('게스트 요청이면 예산에 guest를 넘긴다', async () => {
        teslaUsers();
        x.timeline.mockResolvedValue(page([]));
        await getXPosts('TSLA', { guest: true });
        for (const call of budget.reserve.mock.calls)
            expect(call[1]).toMatchObject({ guest: true });
    });

    it('빈 타임라인도 한 건으로 센다(빈 응답도 과금 단위)', async () => {
        teslaUsers();
        x.timeline.mockResolvedValue(page([]));
        expect(await getXPosts('TSLA', MEMBER)).toMatchObject({
            status: 'ok',
            posts: [],
        });
        expect(refunds().filter(units => units === PAGE - 1)).toHaveLength(2);
    });

    it('캐시: 계정 7일(종목), 타임라인 1시간(사용자 ID) — 두 번째 호출은 X를 부르지 않는다', async () => {
        teslaUsers();
        x.timeline.mockResolvedValue(page([rawPost('1', 1)]));
        await getXPosts('TSLA', MEMBER);
        expect(cache.writes).toEqual(
            expect.arrayContaining([
                { key: 'x:accounts:v2:TSLA', ttl: 604_800 },
                { key: `x:timeline:v1:${TESLA_ID}`, ttl: 3_600 },
                { key: `x:timeline:v1:${MUSK_ID}`, ttl: 3_600 },
            ])
        );
        await getXPosts('TSLA', MEMBER);
        expect(x.users).toHaveBeenCalledTimes(1);
        expect(x.timeline).toHaveBeenCalledTimes(2);
        expect(budget.reserve).toHaveBeenCalledTimes(3);
    });

    it('타임라인 캐시는 계정 정보를 싣지 않아, 같은 사용자를 다른 종목·역할이 읽으면 그 역할로 붙는다', async () => {
        // @elonmusk는 TSLA에서 CEO다. 위키데이터가 다른 종목의 회사 계정으로 같은 사용자를 가리키는 경우.
        teslaUsers();
        x.timeline.mockResolvedValue(page([rawPost('1', 1)]));
        await getXPosts('TSLA', MEMBER);
        expect(cache.store.get(`x:timeline:v1:${MUSK_ID}`)).not.toHaveProperty(
            'posts.0.role'
        );
        wikidata.fetch.mockResolvedValue({
            companyHandles: ['elonmusk'],
            executives: [],
        });
        x.users.mockResolvedValue({
            users: [user(MUSK_ID, 'elonmusk', 200_000_000)],
            billedItems: 1,
        });
        const other = await getXPosts('ZZZZ', MEMBER);
        if (other.status !== 'ok') throw new Error('expected ok');
        expect(other.posts.map(p => p.role)).toEqual(['company']);
        expect(x.timeline).toHaveBeenCalledTimes(2);
    });

    it('한 계정만 읽히면 ok이고 못 읽은 계정은 loaded:false(수치 null), HTTP 오류는 예약 전부를 돌려준다', async () => {
        teslaUsers();
        x.timeline.mockImplementation(async (userId: string) => {
            if (userId === MUSK_ID)
                throw new XApiError('x responded 503', 503, 'none');
            return page([rawPost('1', 1)]);
        });
        const result = await getXPosts('TSLA', MEMBER);
        if (result.status !== 'ok') throw new Error('expected ok');
        expect(result.accounts[1]).toMatchObject({
            handle: 'elonmusk',
            loaded: false,
            postsInWindow: null,
            moreInWindow: null,
        });
        expect(refunds()).toContain(PAGE);
        expect(cache.store.has(`x:timeline:v1:${MUSK_ID}`)).toBe(false);
    });

    it('과금 여부를 모르는 실패(타임아웃·쓸 수 없는 200)는 예약을 돌려주지 않는다', async () => {
        teslaUsers();
        x.timeline.mockRejectedValue(
            new XApiError('x request failed: TimeoutError', null, 'unknown')
        );
        expect(await getXPosts('TSLA', MEMBER)).toEqual({
            status: 'provider_failed',
        });
        expect(refunds()).not.toContain(PAGE);
    });

    it('하루 예산이 차서 아무 계정도 못 읽으면 quota, 저장소 장애는 provider_failed', async () => {
        teslaUsers();
        budget.reserve
            .mockResolvedValueOnce('reserved')
            .mockResolvedValue('exhausted');
        expect(await getXPosts('TSLA', MEMBER)).toEqual({ status: 'quota' });
        cache.store.clear();
        budget.reserve.mockReset();
        budget.reserve.mockResolvedValue('unavailable');
        expect(await getXPosts('TSLA', MEMBER)).toEqual({
            status: 'provider_failed',
        });
        expect(x.users).toHaveBeenCalledTimes(1);
    });

    it('계정 조회에서 예산이 차면 quota', async () => {
        budget.reserve.mockResolvedValue('exhausted');
        expect(await getXPosts('TSLA', MEMBER)).toEqual({ status: 'quota' });
        expect(x.users).not.toHaveBeenCalled();
    });

    it('큐레이션 표에 없고 위키데이터 후보도 없으면 no_known_account(하루 뒤 재시도), X는 부르지 않는다', async () => {
        wikidata.fetch.mockResolvedValue({
            companyHandles: [],
            executives: [],
        });
        expect(await getXPosts('ZZZZ', MEMBER)).toEqual({
            status: 'no_known_account',
        });
        expect(x.users).not.toHaveBeenCalled();
        expect(cache.writes).toEqual([
            { key: 'x:accounts:v2:ZZZZ', ttl: 86_400 },
        ]);
    });

    it('큐레이션 표에 없는 종목에서 위키데이터가 실패하면 provider_failed(계정 없음으로 단정하지 않는다)', async () => {
        wikidata.fetch.mockRejectedValue(new Error('wikidata responded 429'));
        expect(await getXPosts('ZZZZ', MEMBER)).toEqual({
            status: 'provider_failed',
        });
        expect(cache.store.size).toBe(0);
    });

    it('회사만 큐레이션된 종목에서 위키데이터가 실패하면 회사 계정만으로 진행하고 10분 뒤 다시 찾는다', async () => {
        wikidata.fetch.mockRejectedValue(new Error('down'));
        x.users.mockResolvedValue({
            users: [user('1', 'Meta', 5_000_000)],
            billedItems: 1,
        });
        x.timeline.mockResolvedValue(page([rawPost('1', 1)]));
        expect(await getXPosts('META', MEMBER)).toMatchObject({
            status: 'ok',
            accounts: [{ handle: 'Meta', role: 'company' }],
        });
        expect(cache.writes).toContainEqual({
            key: 'x:accounts:v2:META',
            ttl: 600,
        });
    });

    it('회사만 큐레이션된 종목은 회사 계정은 표에서, CEO 계정은 위키데이터에서 찾는다(MSFT)', async () => {
        wikidata.fetch.mockResolvedValue({
            // 표가 회사 역할을 정했으므로 위키데이터의 회사 후보(지원 계정 등)는 X에 묻지 않는다.
            companyHandles: ['MicrosoftHelps', 'Microsoft'],
            executives: [{ name: 'Satya Nadella', handles: ['satyanadella'] }],
        });
        x.users.mockResolvedValue({
            users: [
                user('20', 'Microsoft', 8_000_000),
                user('21', 'satyanadella', 2_000_000),
            ],
            billedItems: 2,
        });
        x.timeline.mockResolvedValue(page([rawPost('1', 1)]));
        expect(await getXPosts('MSFT', MEMBER)).toMatchObject({
            status: 'ok',
            accounts: [
                { handle: 'Microsoft', role: 'company' },
                { handle: 'satyanadella', name: 'Satya Nadella', role: 'ceo' },
            ],
        });
        expect(wikidata.fetch).toHaveBeenCalledWith('MSFT');
        expect(x.users).toHaveBeenCalledWith(['Microsoft', 'satyanadella']);
        expect(cache.writes).toContainEqual({
            key: 'x:accounts:v2:MSFT',
            ttl: 604_800,
        });
    });

    it('CEO를 싣지 않기로 한 종목(PYPL)은 위키데이터를 묻지 않고 회사 계정만 읽는다', async () => {
        x.users.mockResolvedValue({
            users: [user('7', 'PayPal', 1_000_000)],
            billedItems: 1,
        });
        x.timeline.mockResolvedValue(page([rawPost('1', 1)]));
        expect(await getXPosts('PYPL', MEMBER)).toMatchObject({
            status: 'ok',
            accounts: [{ handle: 'PayPal', role: 'company' }],
        });
        expect(wikidata.fetch).not.toHaveBeenCalled();
        expect(x.users).toHaveBeenCalledWith(['PayPal']);
        // 위키데이터를 건너뛴 것이지 실패한 것이 아니다 — 7일 캐시다.
        expect(cache.writes).toContainEqual({
            key: 'x:accounts:v2:PYPL',
            ttl: 604_800,
        });
    });

    it('한국 종목은 큐레이션 표로만 찾는다: 위키데이터를 묻지 않고 7일 캐시한다', async () => {
        x.users.mockResolvedValue({
            users: [user('9', 'Samsung', 600_000)],
            billedItems: 1,
        });
        x.timeline.mockResolvedValue(page([rawPost('1', 1)]));
        expect(await getXPosts('005930.KS', MEMBER)).toMatchObject({
            status: 'ok',
            accounts: [{ handle: 'Samsung', role: 'company' }],
        });
        expect(wikidata.fetch).not.toHaveBeenCalled();
        expect(cache.writes).toContainEqual({
            key: 'x:accounts:v2:005930.KS',
            ttl: 604_800,
        });
    });

    it('같은 회사의 다른 주식 종류는 한 계정 묶음을 쓴다(우선주·GOOG), 두 번째 종류는 X 사용자 조회를 다시 하지 않는다', async () => {
        x.users.mockResolvedValue({
            users: [user('9', 'Samsung', 600_000)],
            billedItems: 1,
        });
        x.timeline.mockResolvedValue(page([rawPost('1', 1)]));
        await getXPosts('005930.KS', MEMBER);
        expect(await getXPosts('005935.ks', MEMBER)).toMatchObject({
            status: 'ok',
            accounts: [{ handle: 'Samsung' }],
        });
        expect(x.users).toHaveBeenCalledTimes(1);

        wikidata.fetch.mockResolvedValue({
            companyHandles: [],
            executives: [],
        });
        x.users.mockResolvedValue({
            users: [user('10', 'Google', 30_000_000)],
            billedItems: 1,
        });
        expect(await getXPosts('GOOG', MEMBER)).toMatchObject({
            status: 'ok',
            accounts: [{ handle: 'Google' }],
        });
        expect(wikidata.fetch).toHaveBeenCalledWith('GOOGL');
        expect(cache.store.has('x:accounts:v2:GOOGL')).toBe(true);
        expect(cache.store.has('x:accounts:v2:GOOG')).toBe(false);
    });

    it('하이픈 클래스 표기는 앱 표기로 바꿔 위키데이터에 묻는다(BRK-B → BRK.B)', async () => {
        wikidata.fetch.mockResolvedValue({
            companyHandles: [],
            executives: [],
        });
        expect(await getXPosts('BRK-B', MEMBER)).toEqual({
            status: 'no_known_account',
        });
        expect(wikidata.fetch).toHaveBeenCalledWith('BRK.B');
    });

    it('표에 없는 한국 주식·키 없음은 X·위키데이터·예산·캐시를 건드리지 않는다', async () => {
        expect(await getXPosts('999990.KS', MEMBER)).toEqual({
            status: 'no_known_account',
        });
        // 보통주가 표에 없는 우선주도 같다.
        expect(await getXPosts('999995.KS', MEMBER)).toEqual({
            status: 'no_known_account',
        });
        expect(wikidata.fetch).not.toHaveBeenCalled();
        expect(cache.writes).toEqual([]);
        x.token = null;
        expect(await getXPosts('TSLA', MEMBER)).toEqual({
            status: 'provider_failed',
        });
        expect(x.users).not.toHaveBeenCalled();
        expect(budget.reserve).not.toHaveBeenCalled();
    });

    it(`합쳐서 최대 ${AGENT_X_POSTS_MAX}건, asOf는 가장 먼저 읽은 타임라인 시각`, async () => {
        teslaUsers();
        x.timeline.mockImplementation(async (userId: string) =>
            page(
                Array.from({ length: PAGE }, (_, i) =>
                    rawPost(`${userId.slice(0, 2)}${i}`, i)
                ),
                true
            )
        );
        const before = Date.now();
        const result = await getXPosts('TSLA', MEMBER);
        if (result.status !== 'ok') throw new Error('expected ok');
        expect(result.posts).toHaveLength(AGENT_X_POSTS_MAX);
        expect(result.posts.filter(p => p.role === 'company')).toHaveLength(
            AGENT_X_POSTS_MAX / 2
        );
        expect(Date.parse(result.asOf)).toBeGreaterThanOrEqual(before - 1_000);
    });
});

describe('getXPosts: 회사 계정 검색', () => {
    const DOMAIN = 'acme.com';
    const ACME_ID = '501';
    const SEARCH_KEY = 'x:company-search:v1:ZZZZ';
    const ACCOUNTS_KEY = 'x:accounts:v2:ZZZZ';
    const THIRTY_DAYS = 30 * 86_400;
    const SEVEN_DAYS = 7 * 86_400;
    const ONE_DAY = 86_400;
    const TEN_MINUTES = 600;

    /** X 조회 결과 한 줄(검색 후보를 가리는 칸 포함). 기본은 회사 이름을 쓰고 회사 도메인을 건 계정이다. */
    const found = (
        id: string,
        username: string,
        overrides: Partial<{
            name: string;
            followers: number;
            verifiedType: string | null;
            profileUrl: string | null;
        }> = {}
    ) => ({
        id,
        username,
        name: overrides.name ?? 'Acme',
        followers: overrides.followers ?? 80_000,
        verifiedType: overrides.verifiedType ?? null,
        profileUrl:
            overrides.profileUrl === undefined
                ? `https://www.${DOMAIN}`
                : overrides.profileUrl,
    });
    const lead = (overrides: Partial<XCompanyLead> = {}): XCompanyLead => ({
        handles: ['Acme'],
        domain: DOMAIN,
        siteLinkedHandles: [],
        siteRead: true,
        companyNames: ['Acme'],
        ...overrides,
    });
    /** 검색할 수 있는 종목의 준비기: `search`가 `value`를 돌려준다(`null`은 지금은 검색하지 못했다는 뜻). */
    const ready = (value: XCompanyLead | null) => {
        const search = vi.fn(async () => value);
        const plan = vi.fn(async (_symbol: string) => ({
            status: 'ready' as const,
            search,
        }));
        return { plan, search };
    };
    const planOf = (status: 'not_searchable' | 'unavailable') =>
        vi.fn(async (_symbol: string) => ({ status }));
    const noWikidata = () =>
        wikidata.fetch.mockResolvedValue({
            companyHandles: [],
            executives: [],
        });
    /** X에 있는 사용자들. 조회는 물어본 핸들에 해당하는 사용자만 돌려준다(회사 검색과 CEO 조회가 따로 묻는다). */
    const xKnows = (...users: ReturnType<typeof found>[]) =>
        x.users.mockImplementation(async (handles: readonly string[]) => {
            const asked = new Set(handles.map(handle => handle.toLowerCase()));
            const matched = users.filter(u =>
                asked.has(u.username.toLowerCase())
            );
            return { users: matched, billedItems: matched.length };
        });
    const reserved = () => budget.reserve.mock.calls.map(call => call[0]);
    const ttlOf = (key: string) =>
        cache.writes.find(write => write.key === key)?.ttl;

    it('조직 인증 계정을 받아들여 글을 읽고, 계정 행에 출처와 근거를 싣는다', async () => {
        noWikidata();
        xKnows(found(ACME_ID, 'Acme', { verifiedType: 'business' }));
        x.timeline.mockResolvedValue(page([rawPost('1', 1)]));
        const { plan, search } = ready(lead());
        const result = await getXPosts('ZZZZ', {
            ...MEMBER,
            planCompanySearch: plan,
        });
        if (result.status !== 'ok') throw new Error('expected ok');
        expect(result.accounts).toEqual([
            {
                handle: 'Acme',
                name: 'Acme',
                role: 'company',
                followers: 80_000,
                source: 'search',
                acceptedBy: 'business_verified',
                loaded: true,
                postsInWindow: 1,
                moreInWindow: false,
            },
        ]);
        expect(plan).toHaveBeenCalledWith('ZZZZ');
        expect(search).toHaveBeenCalledTimes(1);
        expect(x.users).toHaveBeenCalledWith(['Acme']);
        // 검색의 결론은 한 달, 계정 묶음은 7일.
        expect(ttlOf(SEARCH_KEY)).toBe(THIRTY_DAYS);
        expect(ttlOf(ACCOUNTS_KEY)).toBe(SEVEN_DAYS);
    });

    it('회사 홈페이지가 링크를 건 계정을 받아들인다(site_linked)', async () => {
        noWikidata();
        xKnows(found(ACME_ID, 'Acme'));
        x.timeline.mockResolvedValue(page([rawPost('1', 1)]));
        const result = await getXPosts('ZZZZ', {
            ...MEMBER,
            planCompanySearch: ready(lead({ siteLinkedHandles: ['acme'] }))
                .plan,
        });
        expect(result).toMatchObject({
            status: 'ok',
            accounts: [
                { handle: 'Acme', source: 'search', acceptedBy: 'site_linked' },
            ],
        });
    });

    it('검색에 나오지 않았어도 회사 홈페이지가 건 핸들은 X에 물어 확인한다(홈페이지 핸들이 먼저, 합쳐서 상한까지)', async () => {
        noWikidata();
        xKnows(found(ACME_ID, 'AcmeHQ'));
        x.timeline.mockResolvedValue(page([rawPost('1', 1)]));
        const result = await getXPosts('ZZZZ', {
            ...MEMBER,
            planCompanySearch: ready(
                lead({
                    handles: ['fan1', 'AcmeHQ', 'fan2', 'fan3', 'fan4', 'fan5'],
                    siteLinkedHandles: ['acmehq'],
                })
            ).plan,
        });
        expect(result).toMatchObject({
            status: 'ok',
            accounts: [{ handle: 'AcmeHQ', acceptedBy: 'site_linked' }],
        });
        // 홈페이지 핸들이 맨 앞, 같은 핸들은 한 번, 다섯 개까지.
        expect(x.users).toHaveBeenCalledWith([
            'acmehq',
            'fan1',
            'fan2',
            'fan3',
            'fan4',
        ]);

        // 검색 결과가 비었어도 홈페이지 핸들만으로 묻는다.
        cache.store.clear();
        x.users.mockClear();
        const again = await getXPosts('ZZZZ', {
            ...MEMBER,
            planCompanySearch: ready(
                lead({ handles: [], siteLinkedHandles: ['acmehq'] })
            ).plan,
        });
        expect(again).toMatchObject({ status: 'ok' });
        expect(x.users).toHaveBeenCalledWith(['acmehq']);
    });

    it('인증도 홈페이지 링크도 없는 계정은 이름이 같아도 받지 않는다 — 계정 없음, 타임라인을 읽지 않는다', async () => {
        noWikidata();
        xKnows(found('9', 'AcmeOfficial', { followers: 900_000 }));
        const result = await getXPosts('ZZZZ', {
            ...MEMBER,
            planCompanySearch: ready(lead({ handles: ['AcmeOfficial'] })).plan,
        });
        expect(result).toEqual({ status: 'no_known_account' });
        expect(x.timeline).not.toHaveBeenCalled();
        // "없음"이라는 결론도 한 달 둔다. 빈 묶음은 하루(위키데이터에 새로 실릴 수 있다).
        expect(ttlOf(SEARCH_KEY)).toBe(THIRTY_DAYS);
        expect(ttlOf(ACCOUNTS_KEY)).toBe(ONE_DAY);
    });

    it('검색의 결론은 계정 묶음이 만료돼도 남아, 다시 검색하지도 X에 묻지도 않는다', async () => {
        noWikidata();
        xKnows(found('9', 'AcmeOfficial'));
        const { plan, search } = ready(lead({ handles: ['AcmeOfficial'] }));
        const options = { ...MEMBER, planCompanySearch: plan };
        await getXPosts('ZZZZ', options);
        // 같은 묶음을 다시 읽는다.
        expect(await getXPosts('ZZZZ', options)).toEqual({
            status: 'no_known_account',
        });
        expect(wikidata.fetch).toHaveBeenCalledTimes(1);
        // 묶음만 만료됐다(하루 뒤): 위키데이터는 다시 묻지만 검색과 X 조회는 하지 않는다.
        cache.store.delete(ACCOUNTS_KEY);
        expect(await getXPosts('ZZZZ', options)).toEqual({
            status: 'no_known_account',
        });
        expect(wikidata.fetch).toHaveBeenCalledTimes(2);
        expect(plan).toHaveBeenCalledTimes(1);
        expect(search).toHaveBeenCalledTimes(1);
        expect(x.users).toHaveBeenCalledTimes(1);
        expect(reserved()).toEqual([5]);
    });

    it('물어볼 후보가 없으면 X를 부르지 않고 예약 전부를 돌려준다 — 홈페이지를 읽었으면 결론, 못 읽었으면 미룬다', async () => {
        noWikidata();
        const settled = await getXPosts('ZZZZ', {
            ...MEMBER,
            planCompanySearch: ready(lead({ handles: [] })).plan,
        });
        expect(settled).toEqual({ status: 'no_known_account' });
        expect(x.users).not.toHaveBeenCalled();
        expect(reserved()).toEqual([5]);
        expect(refunds()).toEqual([5]);
        expect(ttlOf(SEARCH_KEY)).toBe(THIRTY_DAYS);

        cache.store.clear();
        cache.writes.length = 0;
        await getXPosts('ZZZZ', {
            ...MEMBER,
            planCompanySearch: ready(lead({ handles: [], siteRead: false }))
                .plan,
        });
        expect(ttlOf(SEARCH_KEY)).toBe(ONE_DAY);
    });

    describe('검색 대상이 아닌 종목(not_searchable)', () => {
        it('X 예산을 예약하지 않고 계정 없음으로 답한다 — 하루 예산이 찬 날에도', async () => {
            noWikidata();
            // 예약을 시도하면 quota로 끝나는 날이다.
            budget.reserve.mockResolvedValue('exhausted');
            const plan = planOf('not_searchable');
            expect(
                await getXPosts('ZZZZ', { ...MEMBER, planCompanySearch: plan })
            ).toEqual({ status: 'no_known_account' });
            expect(budget.reserve).not.toHaveBeenCalled();
            expect(budget.refund).not.toHaveBeenCalled();
            expect(x.users).not.toHaveBeenCalled();
        });

        it('예산 저장소가 내려가 있어도 계정 없음이다(provider_failed가 아니다)', async () => {
            noWikidata();
            budget.reserve.mockResolvedValue('unavailable');
            expect(
                await getXPosts('ZZZZ', {
                    ...MEMBER,
                    planCompanySearch: planOf('not_searchable'),
                })
            ).toEqual({ status: 'no_known_account' });
            expect(budget.reserve).not.toHaveBeenCalled();
        });

        it('그 판단은 하루 둔다', async () => {
            noWikidata();
            const plan = planOf('not_searchable');
            await getXPosts('ZZZZ', { ...MEMBER, planCompanySearch: plan });
            expect(ttlOf(SEARCH_KEY)).toBe(ONE_DAY);
            expect(ttlOf(ACCOUNTS_KEY)).toBe(ONE_DAY);
        });
    });

    describe('지금은 검색하지 못한 경우(일시 실패)', () => {
        it.each([
            ['준비 단계가 판단하지 못했다', () => planOf('unavailable')],
            [
                '검색이 실패했다(예산 거절·Brave 오류·시간 초과)',
                () => ready(null).plan,
            ],
            [
                '준비기가 던졌다',
                () =>
                    vi.fn(async (_symbol: string) => {
                        throw new Error('boom');
                    }),
            ],
        ])(
            '%s → "계정 없음"이 아니라 provider_failed이고, 결론으로 캐시하지 않는다',
            async (_label, makePlan) => {
                noWikidata();
                const result = await getXPosts('ZZZZ', {
                    ...MEMBER,
                    planCompanySearch: makePlan(),
                });
                expect(result).toEqual({ status: 'provider_failed' });
                expect(x.users).not.toHaveBeenCalled();
                // 검색의 결론은 남기지 않고, 묶음은 10분만 둔다(그 뒤 다시 시도한다).
                expect(cache.store.has(SEARCH_KEY)).toBe(false);
                expect(cache.writes).toEqual([
                    { key: ACCOUNTS_KEY, ttl: TEN_MINUTES },
                ]);
            }
        );

        it('검색이 실패하면 X 조회용으로 예약한 예산을 전부 돌려준다', async () => {
            noWikidata();
            await getXPosts('ZZZZ', {
                ...MEMBER,
                planCompanySearch: ready(null).plan,
            });
            expect(reserved()).toEqual([5]);
            expect(refunds()).toEqual([5]);
        });

        it('준비 단계의 실패는 예산을 건드리지 않는다', async () => {
            noWikidata();
            await getXPosts('ZZZZ', {
                ...MEMBER,
                planCompanySearch: planOf('unavailable'),
            });
            expect(budget.reserve).not.toHaveBeenCalled();
        });

        it('10분 뒤 다시 시도해 성공하면 그때 결론을 캐시한다', async () => {
            noWikidata();
            xKnows(found(ACME_ID, 'Acme', { verifiedType: 'business' }));
            x.timeline.mockResolvedValue(page([rawPost('1', 1)]));
            await getXPosts('ZZZZ', {
                ...MEMBER,
                planCompanySearch: ready(null).plan,
            });
            cache.store.delete(ACCOUNTS_KEY);
            expect(
                await getXPosts('ZZZZ', {
                    ...MEMBER,
                    planCompanySearch: ready(lead()).plan,
                })
            ).toMatchObject({ status: 'ok' });
            expect(cache.store.has(SEARCH_KEY)).toBe(true);
        });

        it('위키데이터의 CEO 계정이 있으면 그 계정만으로 답하고, 묶음은 10분만 둔다', async () => {
            wikidata.fetch.mockResolvedValue({
                companyHandles: [],
                executives: [{ name: 'Jane Doe', handles: ['janedoe'] }],
            });
            xKnows(found('601', 'janedoe', { name: 'Jane Doe' }));
            x.timeline.mockResolvedValue(page([rawPost('1', 1)]));
            const result = await getXPosts('ZZZZ', {
                ...MEMBER,
                planCompanySearch: ready(null).plan,
            });
            expect(result).toMatchObject({
                status: 'ok',
                accounts: [{ handle: 'janedoe', role: 'ceo' }],
            });
            expect(ttlOf(ACCOUNTS_KEY)).toBe(TEN_MINUTES);
        });
    });

    describe('묶음의 TTL은 든 사정 가운데 가장 짧은 것', () => {
        const withCeo = () =>
            wikidata.fetch.mockResolvedValue({
                companyHandles: [],
                executives: [{ name: 'Jane Doe', handles: ['janedoe'] }],
            });

        it('검색으로 찾은 회사 계정 + 위키데이터 CEO: 묶음은 7일(한 달로 늘지 않는다), 검색의 결론은 한 달', async () => {
            withCeo();
            xKnows(
                found('601', 'janedoe', { name: 'Jane Doe' }),
                found(ACME_ID, 'Acme', { verifiedType: 'business' })
            );
            x.timeline.mockResolvedValue(page([rawPost('1', 1)]));
            await getXPosts('ZZZZ', {
                ...MEMBER,
                planCompanySearch: ready(lead()).plan,
            });
            expect(ttlOf(ACCOUNTS_KEY)).toBe(SEVEN_DAYS);
            expect(ttlOf(SEARCH_KEY)).toBe(THIRTY_DAYS);
        });

        it('결론을 미룬 검색(홈페이지를 읽지 못한 채 후보를 물리쳤다)은 하루 — CEO 계정이 있어도', async () => {
            withCeo();
            xKnows(
                found('601', 'janedoe', { name: 'Jane Doe' }),
                found(ACME_ID, 'Acme')
            );
            x.timeline.mockResolvedValue(page([rawPost('1', 1)]));
            const result = await getXPosts('ZZZZ', {
                ...MEMBER,
                planCompanySearch: ready(lead({ siteRead: false })).plan,
            });
            expect(result).toMatchObject({
                status: 'ok',
                accounts: [{ handle: 'janedoe' }],
            });
            expect(ttlOf(SEARCH_KEY)).toBe(ONE_DAY);
            expect(ttlOf(ACCOUNTS_KEY)).toBe(ONE_DAY);
        });

        it('결론이 "없음"이고 CEO 계정이 있으면 묶음은 7일', async () => {
            withCeo();
            xKnows(
                found('601', 'janedoe', { name: 'Jane Doe' }),
                found('9', 'AcmeFans')
            );
            x.timeline.mockResolvedValue(page([rawPost('1', 1)]));
            await getXPosts('ZZZZ', {
                ...MEMBER,
                planCompanySearch: ready(lead({ handles: ['AcmeFans'] })).plan,
            });
            expect(ttlOf(SEARCH_KEY)).toBe(THIRTY_DAYS);
            expect(ttlOf(ACCOUNTS_KEY)).toBe(SEVEN_DAYS);
        });
    });

    describe('미룬 결론은 종목당 세 번까지', () => {
        /** 하루가 지나 캐시가 만료된 뒤 다시 검색하는 한 번. 검색의 결론을 얼마나 두는지 돌려준다. */
        const searchAgain = async (value: XCompanyLead) => {
            cache.store.clear();
            cache.writes.length = 0;
            await getXPosts('ZZZZ', {
                ...MEMBER,
                planCompanySearch: ready(value).plan,
            });
            return ttlOf(SEARCH_KEY);
        };
        const unreadable = () => lead({ siteRead: false });

        it('홈페이지를 끝내 읽지 못하는 종목은 세 번째에 "받아들일 계정이 없다"로 결론을 낸다(한 달)', async () => {
            noWikidata();
            xKnows(found(ACME_ID, 'Acme'));
            expect(await searchAgain(unreadable())).toBe(ONE_DAY);
            expect(await searchAgain(unreadable())).toBe(ONE_DAY);
            expect(await searchAgain(unreadable())).toBe(THIRTY_DAYS);
            // 결론을 냈으면 횟수를 지운다 — 한 달 뒤에는 처음부터 다시 센다.
            expect(deferrals.counts.has('ZZZZ')).toBe(false);
        });

        it('후보가 하나도 없는 채로 미룬 것도 같이 센다', async () => {
            noWikidata();
            const none = () => lead({ handles: [], siteRead: false });
            expect(await searchAgain(none())).toBe(ONE_DAY);
            expect(await searchAgain(none())).toBe(ONE_DAY);
            expect(await searchAgain(none())).toBe(THIRTY_DAYS);
        });

        it('그 사이에 결론이 나면 횟수를 지운다 — 연속으로 세 번이어야 한다', async () => {
            noWikidata();
            xKnows(found(ACME_ID, 'Acme'));
            expect(await searchAgain(unreadable())).toBe(ONE_DAY);
            expect(await searchAgain(unreadable())).toBe(ONE_DAY);
            // 홈페이지가 읽혀 결론이 났다.
            expect(await searchAgain(lead())).toBe(THIRTY_DAYS);
            expect(deferrals.counts.has('ZZZZ')).toBe(false);
            expect(await searchAgain(unreadable())).toBe(ONE_DAY);
            expect(await searchAgain(unreadable())).toBe(ONE_DAY);
        });

        it('종목마다 따로 센다', async () => {
            noWikidata();
            xKnows(found(ACME_ID, 'Acme'));
            await searchAgain(unreadable());
            await searchAgain(unreadable());
            cache.store.clear();
            cache.writes.length = 0;
            await getXPosts('YYYY', {
                ...MEMBER,
                planCompanySearch: ready(unreadable()).plan,
            });
            expect(ttlOf('x:company-search:v1:YYYY')).toBe(ONE_DAY);
        });

        it('일시 실패(검색하지 못함)는 미룬 횟수에 넣지 않는다', async () => {
            noWikidata();
            await getXPosts('ZZZZ', {
                ...MEMBER,
                planCompanySearch: ready(null).plan,
            });
            expect(deferrals.counts.has('ZZZZ')).toBe(false);
        });
    });

    it('예산: 검색 후보 상한까지 먼저 예약하고, X가 돌려준 수만큼만 쓴다(게스트 몫 포함)', async () => {
        noWikidata();
        xKnows(
            found(ACME_ID, 'Acme', { verifiedType: 'business' }),
            found('502', 'AcmeFans')
        );
        x.timeline.mockResolvedValue(page([rawPost('1', 1)]));
        const { plan } = ready(lead({ handles: ['Acme', 'AcmeFans', 'gone'] }));
        await getXPosts('ZZZZ', { guest: true, planCompanySearch: plan });
        // 계정 조회 예약 5(후보 상한) → 3명 물어 2명 과금 → 3 환불. 그다음 타임라인 한 페이지.
        expect(reserved()).toEqual([5, PAGE]);
        expect(refunds()).toContain(3);
        expect(budget.reserve).toHaveBeenCalledWith(
            5,
            expect.objectContaining({ guest: true })
        );
        expect(x.users).toHaveBeenCalledWith(['Acme', 'AcmeFans', 'gone']);
    });

    it('검색할 수 있는 종목인데 하루 예산이 찼으면 검색하지 않고 quota다', async () => {
        noWikidata();
        budget.reserve.mockResolvedValue('exhausted');
        const { plan, search } = ready(lead());
        expect(
            await getXPosts('ZZZZ', { ...MEMBER, planCompanySearch: plan })
        ).toEqual({ status: 'quota' });
        // 준비(예산 없음)는 했지만 검색 단위는 쓰지 않았다.
        expect(plan).toHaveBeenCalledTimes(1);
        expect(search).not.toHaveBeenCalled();
        expect(cache.store.size).toBe(0);
    });

    it('표나 위키데이터에 회사 계정 후보가 있으면 검색하지 않는다', async () => {
        const { plan } = ready(lead());
        teslaUsers();
        x.timeline.mockResolvedValue(page([rawPost('1', 1)]));
        await getXPosts('TSLA', { ...MEMBER, planCompanySearch: plan });
        wikidata.fetch.mockResolvedValue({
            companyHandles: ['WikiCo'],
            executives: [],
        });
        xKnows(found('77', 'WikiCo'));
        expect(
            await getXPosts('ZZZZ', { ...MEMBER, planCompanySearch: plan })
        ).toMatchObject({
            status: 'ok',
            accounts: [{ handle: 'WikiCo', source: 'wikidata' }],
        });
        expect(plan).not.toHaveBeenCalled();
        expect(cache.store.has(SEARCH_KEY)).toBe(false);
    });

    it('CEO 후보와 검색 후보는 따로 묻고, CEO 개인 계정은 회사 계정으로 받지 않는다', async () => {
        wikidata.fetch.mockResolvedValue({
            companyHandles: [],
            executives: [{ name: 'Jane Doe', handles: ['janedoe'] }],
        });
        xKnows(
            // 회사 이름을 쓰고 조직 인증까지 받은 CEO 계정이라도, 이미 CEO 후보다.
            found('601', 'janedoe', { verifiedType: 'business' }),
            found(ACME_ID, 'Acme', { verifiedType: 'business' })
        );
        x.timeline.mockResolvedValue(page([rawPost('1', 1)]));
        const result = await getXPosts('ZZZZ', {
            ...MEMBER,
            planCompanySearch: ready(lead({ handles: ['JaneDoe', 'Acme'] }))
                .plan,
        });
        expect(x.users).toHaveBeenCalledWith(['janedoe']);
        expect(x.users).toHaveBeenCalledWith(['Acme']);
        expect(x.users).toHaveBeenCalledTimes(2);
        expect(result).toMatchObject({
            status: 'ok',
            accounts: [
                { handle: 'Acme', role: 'company', source: 'search' },
                {
                    handle: 'janedoe',
                    name: 'Jane Doe',
                    role: 'ceo',
                    source: 'wikidata',
                },
            ],
        });
    });

    it('표시 이름이 회사 이름이 아닌 계정(창업자 개인 계정)은 받지 않는다', async () => {
        noWikidata();
        xKnows(
            found('700', 'acme_founder', {
                name: 'Sam Founder',
                verifiedType: 'business',
            })
        );
        const result = await getXPosts('ZZZZ', {
            ...MEMBER,
            planCompanySearch: ready(
                lead({
                    handles: ['acme_founder'],
                    siteLinkedHandles: ['acme_founder'],
                })
            ).plan,
        });
        expect(result).toEqual({ status: 'no_known_account' });
    });

    it('한국 종목: 표에 없으면 위키데이터 없이 검색으로 찾는다', async () => {
        xKnows(found(ACME_ID, 'AcmeKorea', { verifiedType: 'business' }));
        x.timeline.mockResolvedValue(page([rawPost('1', 1)]));
        const { plan } = ready(lead({ handles: ['AcmeKorea'] }));
        const result = await getXPosts('999990.KS', {
            ...MEMBER,
            planCompanySearch: plan,
        });
        expect(result).toMatchObject({
            status: 'ok',
            accounts: [{ handle: 'AcmeKorea', source: 'search' }],
        });
        expect(wikidata.fetch).not.toHaveBeenCalled();
        expect(plan).toHaveBeenCalledWith('999990.KS');
        expect(ttlOf('x:company-search:v1:999990.KS')).toBe(THIRTY_DAYS);
    });

    it('한국 종목: 표에 있으면 검색하지 않는다', async () => {
        const { plan } = ready(lead());
        xKnows(found('9', 'Samsung'));
        x.timeline.mockResolvedValue(page([rawPost('1', 1)]));
        await getXPosts('005930.KS', { ...MEMBER, planCompanySearch: plan });
        expect(plan).not.toHaveBeenCalled();
    });

    it('위키데이터가 실패한 묶음에서는 검색하지 않는다(10분 뒤 위키데이터부터 다시)', async () => {
        // CEO만 표에 없는 종목에서 위키데이터가 실패한 경우.
        wikidata.fetch.mockRejectedValue(new Error('down'));
        xKnows(found('1', 'Meta', { followers: 5_000_000 }));
        x.timeline.mockResolvedValue(page([rawPost('1', 1)]));
        const { plan } = ready(lead());
        await getXPosts('META', { ...MEMBER, planCompanySearch: plan });
        expect(plan).not.toHaveBeenCalled();
        expect(cache.writes).toContainEqual({
            key: 'x:accounts:v2:META',
            ttl: TEN_MINUTES,
        });
    });
});
