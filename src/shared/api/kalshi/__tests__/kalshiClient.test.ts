vi.mock('server-only', () => ({}));

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KALSHI_RETRY_BACKOFF_MS } from '@/shared/config/marketExpectations';
import { fetchSeriesEvents, mapKalshiEvents } from '../kalshiClient';
import fedDecision from './fixtures/kxfeddecision.json';
import treasury10yMonthly from './fixtures/kxust10am.json';

/** Deny-by-default fetch: any request not stubbed by the test fails it. */
const fetchSpy = vi.fn(
    async (input: unknown, _init?: RequestInit): Promise<Response> => {
        throw new Error(`unexpected fetch: ${String(input)}`);
    }
);

const jsonOk = (body: unknown): Response =>
    new Response(JSON.stringify(body), { status: 200 });

beforeEach(() => {
    fetchSpy.mockClear();
    vi.stubGlobal('fetch', fetchSpy);
});

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('mapKalshiEvents (2026-12-10 실응답 KXFEDDECISION)', () => {
    it('문자열 가격을 숫자로, 이벤트 필드를 좁힌 형태로 바꾼다', () => {
        const result = mapKalshiEvents(fedDecision);
        if (!result.ok) throw new Error(`expected ok, got ${result.reason}`);

        const [jan, mar] = result.data;
        expect(result.data).toHaveLength(2);
        expect(jan).toMatchObject({
            ticker: 'KXFEDDECISION-27JAN',
            seriesTicker: 'KXFEDDECISION',
            mutuallyExclusive: true,
            strikeDate: '2027-01-27T19:00:00Z',
        });
        expect(mar?.ticker).toBe('KXFEDDECISION-27MAR');
        const hike25 = jan?.markets.find(
            m => m.ticker === 'KXFEDDECISION-27JAN-H25'
        );
        expect(hike25).toMatchObject({
            yesSubTitle: 'Hike 25bps',
            strikeType: 'custom',
            yesBid: 0.66,
            yesAsk: 0.67,
            lastPrice: 0.67,
            volume24h: 150058.84,
            openInterest: 347686.63,
            status: 'active',
        });
        expect(typeof hike25?.yesBid).toBe('number');
    });

    it('체결이 없는 시장(last_price_dollars 0.0000)의 마지막 체결가는 null이다', () => {
        const result = mapKalshiEvents(treasury10yMonthly);
        if (!result.ok) throw new Error(`expected ok, got ${result.reason}`);

        const [event] = result.data;
        expect(event?.mutuallyExclusive).toBe(false);
        const noTrade = event?.markets.find(m => m.ticker.endsWith('-T4.80'));
        expect(noTrade).toMatchObject({
            strikeType: 'greater',
            floorStrike: 4.8,
            capStrike: null,
            yesBid: 0.73,
            yesAsk: 0.81,
            lastPrice: null,
        });
        const traded = event?.markets.find(m => m.ticker.endsWith('-T4.82'));
        expect(traded?.lastPrice).toBe(0.86);
    });

    it('이벤트가 없으면 empty, 모양이 다르면 parse다', () => {
        expect(
            mapKalshiEvents({ cursor: '', events: [], milestones: [] })
        ).toEqual({ ok: false, reason: 'empty' });
        expect(mapKalshiEvents({ events: 'nope' })).toEqual({
            ok: false,
            reason: 'parse',
        });
        expect(mapKalshiEvents(null)).toEqual({ ok: false, reason: 'parse' });
        expect(
            mapKalshiEvents({ events: [{ event_ticker: 'X', markets: [] }] })
        ).toEqual({ ok: false, reason: 'parse' });
    });

    it('가격 문자열이 비었거나 깨진 필드는 0이 아니라 null이다', () => {
        const result = mapKalshiEvents({
            events: [
                {
                    event_ticker: 'KXX-26DEC',
                    markets: [
                        {
                            ticker: 'KXX-26DEC-T1',
                            yes_bid_dollars: '',
                            yes_ask_dollars: 'abc',
                            last_price_dollars: '0.5000',
                        },
                    ],
                },
            ],
        });
        if (!result.ok) throw new Error(`expected ok, got ${result.reason}`);

        expect(result.data[0]?.markets[0]).toMatchObject({
            yesBid: null,
            yesAsk: null,
            lastPrice: 0.5,
        });
    });
});

describe('fetchSeriesEvents', () => {
    it('시리즈의 열린 이벤트를 중첩 시장과 함께 요청한다', async () => {
        fetchSpy.mockResolvedValueOnce(jsonOk(fedDecision));

        const result = await fetchSeriesEvents('KXFEDDECISION');

        expect(result.ok).toBe(true);
        expect(fetchSpy).toHaveBeenCalledWith(
            'https://api.elections.kalshi.com/trade-api/v2/events?series_ticker=KXFEDDECISION&status=open&with_nested_markets=true&limit=200',
            expect.objectContaining({ cache: 'no-store' })
        );
    });

    it('열린 이벤트가 없는 시리즈는 empty다(정상 상태를 호출부가 구분한다)', async () => {
        fetchSpy.mockResolvedValueOnce(
            jsonOk({ cursor: '', events: [], milestones: [] })
        );

        expect(await fetchSeriesEvents('KXINXWD')).toEqual({
            ok: false,
            reason: 'empty',
        });
    });

    it('HTTP 오류와 시간 초과를 던지지 않고 사유로 돌려준다', async () => {
        fetchSpy.mockResolvedValueOnce(new Response('', { status: 404 }));
        fetchSpy.mockRejectedValueOnce(new DOMException('t', 'TimeoutError'));

        expect(await fetchSeriesEvents('KXCPI')).toEqual({
            ok: false,
            reason: 'http',
            status: 404,
        });
        expect(await fetchSeriesEvents('KXCPI')).toEqual({
            ok: false,
            reason: 'timeout',
        });
        expect(fetchSpy).toHaveBeenCalledTimes(2);
    });

    describe('429·5xx는 기다렸다가 한 번만 다시 부른다', () => {
        beforeEach(() => {
            vi.useFakeTimers();
        });
        afterEach(() => {
            vi.useRealTimers();
        });

        it('429 다음 성공이면 두 번째 응답을 쓴다', async () => {
            fetchSpy.mockResolvedValueOnce(new Response('', { status: 429 }));
            fetchSpy.mockResolvedValueOnce(jsonOk(fedDecision));

            const pending = fetchSeriesEvents('KXFEDDECISION');
            await vi.advanceTimersByTimeAsync(KALSHI_RETRY_BACKOFF_MS);

            expect((await pending).ok).toBe(true);
            expect(fetchSpy).toHaveBeenCalledTimes(2);
        });

        it('다시 불러도 503이면 세 번째는 없이 http로 끝난다', async () => {
            fetchSpy.mockResolvedValue(new Response('', { status: 503 }));

            const pending = fetchSeriesEvents('KXCPI');
            await vi.advanceTimersByTimeAsync(KALSHI_RETRY_BACKOFF_MS * 3);

            expect(await pending).toEqual({
                ok: false,
                reason: 'http',
                status: 503,
            });
            expect(fetchSpy).toHaveBeenCalledTimes(2);
        });
    });

    it('시리즈 티커가 영문 대문자·숫자가 아니면 요청 없이 parse다', async () => {
        expect(await fetchSeriesEvents('KXCPI&status=closed')).toEqual({
            ok: false,
            reason: 'parse',
        });
        expect(fetchSpy).not.toHaveBeenCalled();
    });
});
