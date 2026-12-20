vi.mock('server-only', () => ({}));

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    fetchEventBySlug,
    fetchEventsByTag,
    mapPolymarketEvents,
} from '../gammaClient';
import fedDecisionJanuary from './fixtures/fedDecisionJanuary.json';
import fedEmergencyCut from './fixtures/fedEmergencyCut.json';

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

describe('mapPolymarketEvents (2026-12-10 실응답)', () => {
    it('outcomes·outcomePrices JSON 문자열을 두 번 파싱해 배열·숫자로 둔다', () => {
        const result = mapPolymarketEvents(fedDecisionJanuary);
        if (!result.ok) throw new Error(`expected ok, got ${result.reason}`);

        const [event] = result.data;
        expect(event).toMatchObject({
            slug: 'fed-decision-in-january-20260729233815502',
            title: 'Fed Decision in January?',
            endDate: '2027-01-28T04:59:00Z',
            negRisk: true,
        });
        expect(event?.markets).toHaveLength(5);
        const raw = fedDecisionJanuary[0]?.markets[0];
        const first = event?.markets[0];
        expect(typeof raw?.outcomes).toBe('string');
        expect(typeof raw?.outcomePrices).toBe('string');
        expect(first?.outcomes).toEqual(JSON.parse(String(raw?.outcomes)));
        expect(first?.outcomePrices).toEqual(
            JSON.parse(String(raw?.outcomePrices)).map(Number)
        );
        expect(
            first?.outcomePrices.every(price => typeof price === 'number')
        ).toBe(true);
    });

    it('거래액·유동성·호가·1주 변화를 숫자로 싣는다', () => {
        const result = mapPolymarketEvents(fedDecisionJanuary);
        if (!result.ok) throw new Error(`expected ok, got ${result.reason}`);

        const [event] = result.data;
        const raw = fedDecisionJanuary[0];
        expect(event?.volume24hr).toBe(raw?.volume24hr);
        expect(event?.openInterest).toBe(raw?.openInterest);
        const market = event?.markets[0];
        const rawMarket = raw?.markets[0];
        expect(market).toMatchObject({
            id: rawMarket?.id,
            groupItemTitle: rawMarket?.groupItemTitle,
            bestBid: rawMarket?.bestBid,
            bestAsk: rawMarket?.bestAsk,
            spread: rawMarket?.spread,
            volume24hr: rawMarket?.volume24hr,
            liquidity: rawMarket?.liquidityNum,
            oneWeekPriceChange: rawMarket?.oneWeekPriceChange,
        });
    });

    it('단일 시장 이벤트도 같은 모양이다', () => {
        const result = mapPolymarketEvents(fedEmergencyCut);
        if (!result.ok) throw new Error(`expected ok, got ${result.reason}`);

        const [event] = result.data;
        expect(event?.markets).toHaveLength(1);
        expect(event?.markets[0]?.outcomes).toEqual(['Yes', 'No']);
    });

    it('결과와 가격의 길이가 어긋나거나 가격이 깨진 시장은 버린다', () => {
        const broken = structuredClone(fedDecisionJanuary);
        const markets = broken[0]?.markets;
        if (
            markets === undefined ||
            markets[0] === undefined ||
            markets[1] === undefined
        ) {
            throw new Error('fixture shape changed');
        }
        markets[0].outcomePrices = '["0.5"]';
        markets[1].outcomePrices = '["x","y"]';

        const result = mapPolymarketEvents(broken);
        if (!result.ok) throw new Error(`expected ok, got ${result.reason}`);

        expect(result.data[0]?.markets).toHaveLength(3);
    });

    it('빈 배열은 empty, 배열이 아니거나 쓸 시장이 없으면 parse다', () => {
        expect(mapPolymarketEvents([])).toEqual({ ok: false, reason: 'empty' });
        expect(mapPolymarketEvents({ error: 'x' })).toEqual({
            ok: false,
            reason: 'parse',
        });
        expect(
            mapPolymarketEvents([
                { id: '1', slug: 's', markets: [{ id: 'm', outcomes: 'x' }] },
            ])
        ).toEqual({ ok: false, reason: 'parse' });
    });
});

describe('fetchEventsByTag / fetchEventBySlug', () => {
    it('태그의 열린 이벤트를 24시간 거래액 순으로 요청한다', async () => {
        fetchSpy.mockResolvedValueOnce(jsonOk(fedDecisionJanuary));

        const result = await fetchEventsByTag('fed');

        expect(result.ok).toBe(true);
        expect(fetchSpy).toHaveBeenCalledWith(
            'https://gamma-api.polymarket.com/events?tag_slug=fed&closed=false&limit=100&order=volume24hr&ascending=false',
            expect.objectContaining({ cache: 'no-store' })
        );
    });

    it('슬러그로 이벤트 하나를 돌려주고, 없는 슬러그(빈 배열)는 empty다', async () => {
        fetchSpy.mockResolvedValueOnce(jsonOk(fedEmergencyCut));
        fetchSpy.mockResolvedValueOnce(jsonOk([]));

        const found = await fetchEventBySlug(
            'fed-emergency-rate-cut-before-2027'
        );
        const missing = await fetchEventBySlug('no-such-event');

        expect(found.ok && found.data.slug).toBe(
            'fed-emergency-rate-cut-before-2027'
        );
        expect(missing).toEqual({ ok: false, reason: 'empty' });
        expect(fetchSpy).toHaveBeenCalledWith(
            'https://gamma-api.polymarket.com/events?slug=fed-emergency-rate-cut-before-2027',
            expect.anything()
        );
    });

    it('HTTP 오류는 던지지 않고 http다', async () => {
        fetchSpy.mockResolvedValueOnce(new Response('', { status: 502 }));

        expect(await fetchEventsByTag('fed')).toEqual({
            ok: false,
            reason: 'http',
            status: 502,
        });
    });

    it('슬러그·태그에 허용 밖 문자가 있으면 요청 없이 parse다', async () => {
        expect(await fetchEventsByTag('fed&closed=true')).toEqual({
            ok: false,
            reason: 'parse',
        });
        expect(await fetchEventBySlug('A B')).toEqual({
            ok: false,
            reason: 'parse',
        });
        expect(fetchSpy).not.toHaveBeenCalled();
    });
});
