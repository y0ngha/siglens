vi.mock('server-only', () => ({}));

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    fetchDisaggregated,
    fetchTff,
    mapDisaggregatedRows,
    mapTffRows,
} from '../cftcClient';
import disaggregated from './fixtures/disaggregated.json';
import tff from './fixtures/tff.json';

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

describe('mapTffRows (gpe5-46if 실응답)', () => {
    it('레버리지 펀드 롱·숏을 숫자로, 순포지션을 계산해 싣는다', () => {
        const result = mapTffRows(tff);
        if (!result.ok) throw new Error(`expected ok, got ${result.reason}`);

        const nasdaq = result.data.find(
            row => row.code === '209742' && row.reportDate === '2026-12-01'
        );
        expect(nasdaq).toEqual({
            reportDate: '2026-12-01',
            code: '209742',
            name: 'NASDAQ MINI',
            openInterest: 311327,
            speculatorLong: 52709,
            speculatorShort: 70770,
            speculatorNet: 52709 - 70770,
            changeLong: -5327,
            changeShort: 3797,
        });
    });

    it('네 계약 코드가 모두 들어온다', () => {
        const result = mapTffRows(tff);
        if (!result.ok) throw new Error(`expected ok, got ${result.reason}`);

        expect(new Set(result.data.map(row => row.code))).toEqual(
            new Set(['13874A', '209742', '043602', '098662'])
        );
    });

    it('빈 배열은 empty, 배열이 아니면(Socrata 오류 객체) parse다', () => {
        expect(mapTffRows([])).toEqual({ ok: false, reason: 'empty' });
        expect(mapTffRows({ error: true, message: 'bad query' })).toEqual({
            ok: false,
            reason: 'parse',
        });
    });

    it('필수 숫자가 깨진 행은 버리고, 전부 깨지면 parse다', () => {
        const broken = tff.map(row => ({
            ...row,
            lev_money_positions_long: 'n/a',
        }));

        expect(mapTffRows(broken)).toEqual({ ok: false, reason: 'parse' });
    });
});

describe('mapDisaggregatedRows (72hh-3qpy 실응답)', () => {
    it('운용역 포지션을 같은 모양으로 싣는다', () => {
        const result = mapDisaggregatedRows(disaggregated);
        if (!result.ok) throw new Error(`expected ok, got ${result.reason}`);

        const gold = result.data.find(
            row => row.code === '088691' && row.reportDate === '2026-12-01'
        );
        expect(gold).toEqual({
            reportDate: '2026-12-01',
            code: '088691',
            name: 'GOLD',
            openInterest: 349733,
            speculatorLong: 120824,
            speculatorShort: 28530,
            speculatorNet: 120824 - 28530,
            changeLong: -2058,
            changeShort: 7059,
        });
    });

    it('TFF 열 이름으로는 읽히지 않는다(데이터셋마다 열이 다르다)', () => {
        expect(mapTffRows(disaggregated)).toEqual({
            ok: false,
            reason: 'parse',
        });
    });
});

describe('fetchTff / fetchDisaggregated', () => {
    /** 데이터셋 ID로 호출을 찾는다(호출 순서에 기대지 않는다). */
    function requestedUrl(dataset: string): URL {
        const call = fetchSpy.mock.calls.find(([input]) =>
            String(input).includes(`/${dataset}.json?`)
        );
        if (call === undefined) throw new Error(`no request to ${dataset}`);
        return new URL(String(call[0]));
    }

    it('TFF 데이터셋에 코드·기준일 필터와 필요한 열만 요청한다', async () => {
        fetchSpy.mockResolvedValueOnce(jsonOk(tff));

        const result = await fetchTff(['13874A', '209742'], '2026-11-10');

        expect(result.ok).toBe(true);
        const url = requestedUrl('gpe5-46if').toString();
        expect(
            url.startsWith(
                'https://publicreporting.cftc.gov/resource/gpe5-46if.json?'
            )
        ).toBe(true);
        const params = requestedUrl('gpe5-46if').searchParams;
        expect(params.get('$where')).toBe(
            "cftc_contract_market_code in('13874A','209742') AND report_date_as_yyyy_mm_dd >= '2026-11-10T00:00:00.000'"
        );
        expect(params.get('$select')).toContain('lev_money_positions_long');
        expect(params.get('$select')).not.toContain('m_money');
        expect(params.get('$order')).toBe(
            'report_date_as_yyyy_mm_dd DESC,cftc_contract_market_code'
        );
    });

    it('Disaggregated 데이터셋은 운용역 열을 요청한다', async () => {
        fetchSpy.mockResolvedValueOnce(jsonOk(disaggregated));

        const result = await fetchDisaggregated(
            ['088691', '067651'],
            '2026-11-10'
        );

        expect(result.ok).toBe(true);
        expect(requestedUrl('72hh-3qpy').searchParams.get('$select')).toContain(
            'm_money_positions_long_all'
        );
    });

    it('HTTP 오류(Socrata 400)는 던지지 않고 http다', async () => {
        fetchSpy.mockResolvedValueOnce(
            new Response('{"error":true}', { status: 400 })
        );

        expect(await fetchTff(['13874A'], '2026-11-10')).toEqual({
            ok: false,
            reason: 'http',
            status: 400,
        });
    });

    it('코드·날짜가 허용 형식이 아니면 요청 없이 parse다(필터 주입 방지)', async () => {
        expect(await fetchTff(["13874A') OR 1=1 --"], '2026-11-10')).toEqual({
            ok: false,
            reason: 'parse',
        });
        expect(await fetchTff(['13874A'], "2026-11-10' OR '1")).toEqual({
            ok: false,
            reason: 'parse',
        });
        expect(await fetchDisaggregated([], '2026-11-10')).toEqual({
            ok: false,
            reason: 'parse',
        });
        expect(fetchSpy).not.toHaveBeenCalled();
    });
});
