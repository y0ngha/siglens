vi.mock('server-only', () => ({}));

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    ECOS_KR_TREASURY_ITEM,
    fetchEcosMarketRate,
    isEcosEnabled,
    parseEcosStatisticSearch,
} from '../ecosClient';

const KEY = 'TESTKEY123';

/** Deny-by-default fetch: any request not stubbed by the test fails it. */
const fetchSpy = vi.fn(
    async (input: unknown, _init?: RequestInit): Promise<Response> => {
        throw new Error(`unexpected fetch: ${String(input)}`);
    }
);

beforeEach(() => {
    fetchSpy.mockClear();
    vi.stubGlobal('fetch', fetchSpy);
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
});

const row = (time: string, value: string) => ({
    STAT_CODE: '817Y002',
    ITEM_CODE1: '010200000',
    ITEM_NAME1: '국고채(3년)',
    UNIT_NAME: '연%',
    TIME: time,
    DATA_VALUE: value,
});

describe('parseEcosStatisticSearch', () => {
    it('행을 날짜 오름차순 관측으로 바꾼다', () => {
        const result = parseEcosStatisticSearch({
            StatisticSearch: {
                list_total_count: 2,
                row: [row('20261112', '3.741'), row('20261111', '3.729')],
            },
        });
        expect(result).toEqual({
            ok: true,
            data: [
                { date: '2026-11-11', value: 3.729 },
                { date: '2026-11-12', value: 3.741 },
            ],
        });
    });

    it('INFO-200(해당 데이터 없음)은 empty다', () => {
        expect(
            parseEcosStatisticSearch({
                RESULT: {
                    CODE: 'INFO-200',
                    MESSAGE: '해당하는 데이터가 없습니다.',
                },
            })
        ).toEqual({ ok: false, reason: 'empty' });
    });

    it('그 밖의 RESULT(키 오류 등)는 http다', () => {
        expect(
            parseEcosStatisticSearch({
                RESULT: {
                    CODE: 'INFO-100',
                    MESSAGE: '인증키가 유효하지 않습니다.',
                },
            })
        ).toEqual({ ok: false, reason: 'http' });
    });

    it('깨진 행이 하나라도 있으면 parse다', () => {
        expect(
            parseEcosStatisticSearch({
                StatisticSearch: {
                    row: [row('20261111', '3.729'), row('2026-11-12', '3.7')],
                },
            })
        ).toEqual({ ok: false, reason: 'parse' });
        expect(
            parseEcosStatisticSearch({
                StatisticSearch: { row: [row('20261111', '')] },
            })
        ).toEqual({ ok: false, reason: 'parse' });
    });

    it('모양이 다르면 parse, 빈 목록이면 empty다', () => {
        expect(parseEcosStatisticSearch('<html>')).toEqual({
            ok: false,
            reason: 'parse',
        });
        expect(parseEcosStatisticSearch({ StatisticSearch: {} })).toEqual({
            ok: false,
            reason: 'parse',
        });
        expect(
            parseEcosStatisticSearch({ StatisticSearch: { row: [] } })
        ).toEqual({ ok: false, reason: 'empty' });
    });
});

describe('isEcosEnabled', () => {
    it('키가 있으면 켜져 있다', () => {
        vi.stubEnv('ECOS_API_KEY', KEY);
        expect(isEcosEnabled()).toBe(true);
    });

    it('키가 비었거나 공백뿐이면 꺼져 있다', () => {
        vi.stubEnv('ECOS_API_KEY', '   ');
        expect(isEcosEnabled()).toBe(false);
        vi.stubEnv('ECOS_API_KEY', '');
        expect(isEcosEnabled()).toBe(false);
    });
});

describe('fetchEcosMarketRate', () => {
    it('키가 없으면 요청하지 않고 http 실패다', async () => {
        vi.stubEnv('ECOS_API_KEY', '');
        const result = await fetchEcosMarketRate(
            ECOS_KR_TREASURY_ITEM.year3,
            '2026-12-01',
            '2026-12-17'
        );
        expect(result).toEqual({ ok: false, reason: 'http' });
        expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('시장금리 표·일별 주기·항목 코드로 부르고 관측을 돌려준다', async () => {
        vi.stubEnv('ECOS_API_KEY', KEY);
        fetchSpy.mockResolvedValueOnce(
            new Response(
                JSON.stringify({
                    StatisticSearch: { row: [row('20261216', '3.05')] },
                }),
                { status: 200 }
            )
        );
        const result = await fetchEcosMarketRate(
            ECOS_KR_TREASURY_ITEM.year10,
            '2026-12-01',
            '2026-12-17'
        );
        expect(result).toEqual({
            ok: true,
            data: [{ date: '2026-12-16', value: 3.05 }],
        });
        expect(fetchSpy).toHaveBeenCalledWith(
            `https://ecos.bok.or.kr/api/StatisticSearch/${KEY}/json/kr/1/100/817Y002/D/20261201/20261217/010210000`,
            expect.anything()
        );
    });

    it('날짜 형식이 틀리면 요청하지 않고 parse다', async () => {
        vi.stubEnv('ECOS_API_KEY', KEY);
        const result = await fetchEcosMarketRate(
            ECOS_KR_TREASURY_ITEM.year3,
            '20261201',
            '2026-12-17'
        );
        expect(result).toEqual({ ok: false, reason: 'parse' });
        expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('HTTP 오류는 http 실패로 돌려준다(던지지 않는다)', async () => {
        vi.stubEnv('ECOS_API_KEY', KEY);
        fetchSpy.mockResolvedValueOnce(new Response('', { status: 500 }));
        const result = await fetchEcosMarketRate(
            ECOS_KR_TREASURY_ITEM.year3,
            '2026-12-01',
            '2026-12-17'
        );
        expect(result).toEqual({ ok: false, reason: 'http', status: 500 });
    });
});
