import {
    searchNaverNews,
    searchNaverNewsOrThrow,
    searchNaverWeb,
} from '@/shared/api/naver/naverSearch';
import { defined } from '@/shared/test-utils/defined';

const mockFetch = vi.fn<typeof fetch>();
const CREDS = { id: 'ai-id', secret: 'ai-secret' };

/** 요청한 `start`·`display`대로 `total`건 중 그 구간을 돌려주는 네이버. */
function naverWith(total: number) {
    return async (input: Parameters<typeof fetch>[0]) => {
        const params = new URL(String(input)).searchParams;
        const start = Number(params.get('start'));
        const last = Math.min(total, start + Number(params.get('display')) - 1);
        const items = Array.from(
            { length: Math.max(0, last - start + 1) },
            (_, index) => ({ title: `기사 ${start + index}` })
        );
        return Response.json({ items });
    };
}

/** 보낸 호출들의 [start, display]. */
const sentPages = () =>
    mockFetch.mock.calls.map(([input]) => {
        const params = new URL(String(input)).searchParams;
        return [Number(params.get('start')), Number(params.get('display'))];
    });

const titles = (items: readonly { title?: string }[]) =>
    items.map(({ title }) => title);

const firstTitles = (count: number) =>
    Array.from({ length: count }, (_, index) => `기사 ${index + 1}`);

/** 호출 간격을 기다리지 않고 검색을 끝까지 돌린다. */
async function settle<T>(search: Promise<T>): Promise<T> {
    const [result] = await Promise.allSettled([search, vi.runAllTimersAsync()]);
    if (result.status === 'rejected') throw result.reason;
    return result.value;
}

describe('네이버 검색 나눠 받기', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.stubGlobal('fetch', mockFetch.mockReset());
        vi.stubEnv('NAVER_CLIENT_ID', 'id');
        vi.stubEnv('NAVER_CLIENT_SECRET', 'secret');
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
        vi.unstubAllEnvs();
        vi.restoreAllMocks();
    });

    it.each([
        [3, [[1, 3]]],
        [20, [[1, 20]]],
        [
            30,
            [
                [1, 20],
                [21, 10],
            ],
        ],
        [
            100,
            [
                [1, 20],
                [21, 20],
                [41, 20],
                [61, 20],
                [81, 20],
            ],
        ],
    ])('%i건은 20건 이하로 나눠 순서대로 받는다', async (count, pages) => {
        mockFetch.mockImplementation(naverWith(500));
        const items = await settle(searchNaverNews('코스피', count, '[test]'));
        expect(sentPages()).toEqual(pages);
        expect(titles(items)).toEqual(firstTitles(count));
    });

    it('200건을 넘게 달라고 해도 start는 181을 넘지 않는다', async () => {
        mockFetch.mockImplementation(naverWith(500));
        await expect(
            settle(searchNaverNews('코스피', 1000, '[test]'))
        ).resolves.toHaveLength(200);
        expect(sentPages().at(-1)).toEqual([181, 20]);
    });

    it('덜 찬 페이지에서 멈춰 호출을 아낀다', async () => {
        mockFetch.mockImplementation(naverWith(25));
        await expect(
            settle(searchNaverNews('드문 종목', 100, '[test]'))
        ).resolves.toHaveLength(25);
        expect(sentPages()).toEqual([
            [1, 20],
            [21, 20],
        ]);
    });

    it('없어지는 최신순 정렬을 보내지 않는다', async () => {
        mockFetch.mockImplementation(naverWith(500));
        await settle(searchNaverNews('코스피', 40, '[test]'));
        for (const [input] of mockFetch.mock.calls)
            expect(new URL(String(input)).searchParams.get('sort')).toBe('sim');
    });

    describe('뒤쪽 페이지가 실패하면', () => {
        beforeEach(() => {
            mockFetch
                .mockImplementationOnce(naverWith(500))
                .mockResolvedValue(new Response('quota', { status: 429 }));
        });

        it('뉴스는 앞에서 받은 기사를 주고, 알람이 세는 로그를 남긴다', async () => {
            const error = vi
                .spyOn(console, 'error')
                .mockImplementation(() => undefined);
            const items = await settle(
                searchNaverNews('코스피', 100, '[test]')
            );
            expect(titles(items)).toEqual(firstTitles(20));
            expect(mockFetch).toHaveBeenCalledTimes(2);
            expect(error).toHaveBeenCalledWith(
                '[test] non-OK response',
                '코스피',
                429
            );
        });

        it('던지는 뉴스 검색은 일부만 받은 목록을 주지 않고 던진다', async () => {
            await expect(
                settle(searchNaverNewsOrThrow('삼성전자', 100))
            ).rejects.toThrow('naver news non_ok 429');
        });

        it('웹문서는 앞에서 받은 문서를 주고 경고만 남긴다', async () => {
            const warn = vi
                .spyOn(console, 'warn')
                .mockImplementation(() => undefined);
            const items = await settle(
                searchNaverWeb('금리', 40, '[test]', CREDS)
            );
            expect(titles(items)).toEqual(firstTitles(20));
            expect(warn).toHaveBeenCalledWith(
                '[test] webkr request rejected',
                429
            );
        });
    });

    it('다 받았으면 실패 로그를 남기지 않는다', async () => {
        const error = vi.spyOn(console, 'error');
        const warn = vi.spyOn(console, 'warn');
        mockFetch.mockImplementation(naverWith(500));
        await settle(searchNaverNews('코스피', 40, '[test]'));
        await settle(searchNaverNewsOrThrow('코스피', 40));
        await settle(searchNaverWeb('금리', 40, '[test]', CREDS));
        expect(error).not.toHaveBeenCalled();
        expect(warn).not.toHaveBeenCalled();
    });

    it('나눠 받는 호출 전부가 제한 시간 하나를 나눠 쓴다', async () => {
        mockFetch.mockImplementation(naverWith(500));
        await settle(searchNaverNews('코스피', 60, '[test]'));
        const signals = mockFetch.mock.calls.map(([, init]) => init?.signal);
        expect(signals).toHaveLength(3);
        expect(signals[0]).toBeInstanceOf(AbortSignal);
        expect(new Set(signals).size).toBe(1);
    });

    describe('호출 간격', () => {
        /** 보낸 호출마다 검색어와 보낸 시각(첫 호출 기준 ms). */
        const recordCalls = () => {
            const calls: { query: string | null; at: number }[] = [];
            const respond = naverWith(500);
            mockFetch.mockImplementation(async input => {
                calls.push({
                    query: new URL(String(input)).searchParams.get('query'),
                    at: performance.now(),
                });
                return respond(input);
            });
            return calls;
        };

        it('같은 키로 동시에 찾아도 호출을 100ms 간격으로 내보낸다', async () => {
            const calls = recordCalls();
            await settle(
                Promise.all([
                    searchNaverNews('코스피', 60, '[test]'),
                    searchNaverNews('코스닥', 60, '[test]'),
                ])
            );
            const first = defined(calls[0]).at;
            expect(calls.map(({ at }) => Math.round(at - first))).toEqual([
                0, 100, 200, 300, 400, 500,
            ]);
        });

        it('다른 애플리케이션 키는 기다리게 하지 않는다', async () => {
            // 앞 테스트가 잡아 둔 순서가 없는 키 둘.
            vi.stubEnv('NAVER_CLIENT_ID', 'untouched-news-id');
            const calls = recordCalls();
            await settle(
                Promise.all([
                    searchNaverNews('코스피', 60, '[test]'),
                    searchNaverWeb('금리', 20, '[test]', {
                        id: 'untouched-ai-id',
                        secret: 'ai-secret',
                    }),
                ])
            );
            const atOf = (query: string) =>
                defined(calls.find(call => call.query === query)).at;
            expect(atOf('금리')).toBe(atOf('코스피'));
        });
    });
});
