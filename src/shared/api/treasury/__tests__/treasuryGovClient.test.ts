import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BoundedBodyTooLargeError } from '@/shared/lib/readBoundedBody';
import { runWithRenderBudget } from '@/shared/lib/renderBudget';
import {
    fetchTreasuryGovCurve,
    fetchTreasuryGovRowBefore,
    fetchTreasuryGovSnapshot,
    parseTreasuryGovCsv,
    parseTreasuryGovCurve,
    TREASURY_GOV_MAX_BODY_BYTES,
    TREASURY_GOV_RENDER_TIMEOUT_MS,
    TREASURY_GOV_REQUEST_TIMEOUT_MS,
    TreasuryGovHttpError,
    TreasuryGovNotCsvError,
    treasuryGovCsvUrl,
} from '../treasuryGovClient';

vi.mock('server-only', () => ({}));

/** Deny-by-default fetch: any request not stubbed by the test fails it. */
const fetchSpy = vi.fn(
    async (input: unknown, _init?: RequestInit): Promise<Response> => {
        throw new Error(`unexpected fetch: ${String(input)}`);
    }
);

// 2026-10-23 실측 CSV의 앞 세 줄(열 이름·순서 그대로)
const CSV_HEADERS = { 'content-type': 'text/csv; charset=UTF-8' };
const OCT = new Date('2026-10-23T01:38:00Z');
const JAN_2027 = new Date('2027-01-02T15:00:00Z');

const HEADER =
    'Date,"1 Mo","1.5 Month","2 Mo","3 Mo","4 Mo","6 Mo","1 Yr","2 Yr","3 Yr","5 Yr","7 Yr","10 Yr","20 Yr","30 Yr"';
const CSV_2026 = [
    HEADER,
    '10/22/2026,4.11,4.10,4.16,4.22,4.29,4.29,4.41,4.65,4.72,4.78,4.86,4.96,5.32,5.29',
    '10/21/2026,4.09,4.12,4.16,4.25,4.34,4.35,4.52,4.81,4.89,4.95,5.03,5.13,5.47,5.42',
].join('\n');

describe('parseTreasuryGovCsv', () => {
    it('가장 최근 날짜 행의 2년·10년물을 ISO 날짜로 낸다', () => {
        expect(parseTreasuryGovCsv(CSV_2026)).toEqual({
            date: '2026-10-22',
            year2: 4.65,
            year10: 4.96,
        });
    });

    it('행 순서가 아니라 날짜로 최근 행을 고른다', () => {
        const [h, a, b] = CSV_2026.split('\n');
        expect(parseTreasuryGovCsv([h, b, a].join('\r\n'))?.date).toBe(
            '2026-10-22'
        );
    });

    it('10년물이 빈 행은 건너뛰고, 열 위치가 아니라 이름으로 찾는다', () => {
        const csv = [
            'Date,"10 Yr","2 Yr"',
            '10/23/2026,,4.70',
            '10/22/2026,4.96,4.65',
        ].join('\n');
        expect(parseTreasuryGovCsv(csv)).toEqual({
            date: '2026-10-22',
            year2: 4.65,
            year10: 4.96,
        });
    });

    it('날짜 형식이 다른 행은 건너뛴다', () => {
        const csv = [
            HEADER,
            '2026-10-23,4.1,4.1,4.1,4.2,4.2,4.2,4.4,4.7,4.7,4.8,4.9,4.99,5.3,5.3',
            '10/22/2026,4.11,4.10,4.16,4.22,4.29,4.29,4.41,4.65,4.72,4.78,4.86,4.96,5.32,5.29',
        ].join('\n');
        expect(parseTreasuryGovCsv(csv)?.date).toBe('2026-10-22');
    });

    it('헤더만 있거나 10년물 열이 없으면 null', () => {
        expect(parseTreasuryGovCsv(HEADER)).toBeNull();
        expect(parseTreasuryGovCsv('Date,"2 Yr"\n10/22/2026,4.65')).toBeNull();
        expect(parseTreasuryGovCsv('')).toBeNull();
    });
});

describe('fetchTreasuryGovSnapshot', () => {
    let warn: ReturnType<typeof vi.spyOn>;
    beforeEach(() => {
        fetchSpy.mockClear();
        vi.stubGlobal('fetch', fetchSpy);
        warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    });
    afterEach(() => {
        vi.unstubAllGlobals();
        vi.unstubAllEnvs();
        vi.restoreAllMocks();
    });

    const PRIOR_YEAR_CSV = `${HEADER}\n12/31/2026,4.0,4.0,4.0,4.0,4.0,4.0,4.0,4.2,4.3,4.4,4.5,4.6,4.9,4.8`;

    it('그 해 CSV를 캐시 없이, 시간 제한을 걸어 읽는다', async () => {
        const timeout = vi.spyOn(AbortSignal, 'timeout');
        fetchSpy.mockResolvedValueOnce(
            new Response(CSV_2026, { status: 200, headers: CSV_HEADERS })
        );
        expect((await fetchTreasuryGovSnapshot(OCT))?.year10).toBe(4.96);
        expect(fetchSpy).toHaveBeenCalledWith(
            treasuryGovCsvUrl(2026),
            expect.objectContaining({
                cache: 'no-store',
                signal: expect.any(AbortSignal),
            })
        );
        expect(timeout).toHaveBeenCalledWith(TREASURY_GOV_REQUEST_TIMEOUT_MS);
    });

    it('페이지 렌더 중에는 짧은 시간 제한을 쓴다', async () => {
        const timeout = vi.spyOn(AbortSignal, 'timeout');
        fetchSpy.mockResolvedValueOnce(
            new Response(CSV_2026, { status: 200, headers: CSV_HEADERS })
        );
        await runWithRenderBudget(() => fetchTreasuryGovSnapshot(OCT));
        expect(timeout).toHaveBeenCalledWith(TREASURY_GOV_RENDER_TIMEOUT_MS);
    });

    it('next build 중에도 짧은 시간 제한을 쓴다', async () => {
        vi.stubEnv('NEXT_PHASE', 'phase-production-build');
        const timeout = vi.spyOn(AbortSignal, 'timeout');
        fetchSpy.mockResolvedValueOnce(
            new Response(CSV_2026, { status: 200, headers: CSV_HEADERS })
        );
        await fetchTreasuryGovSnapshot(OCT);
        expect(timeout).toHaveBeenCalledWith(TREASURY_GOV_RENDER_TIMEOUT_MS);
    });

    it('오프라인 빌드(SIGLENS_OFFLINE_BUILD=1)에서는 요청하지 않고 던진다', async () => {
        vi.stubEnv('SIGLENS_OFFLINE_BUILD', '1');
        await expect(fetchTreasuryGovSnapshot(OCT)).rejects.toThrow(
            '[offline-build] blocked Treasury request'
        );
        expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('본문이 상한을 넘으면 읽기를 끊고 BoundedBodyTooLargeError를 그대로 던진다', async () => {
        fetchSpy.mockResolvedValueOnce(
            new Response('x'.repeat(TREASURY_GOV_MAX_BODY_BYTES + 1), {
                status: 200,
                headers: CSV_HEADERS,
            })
        );
        await expect(fetchTreasuryGovSnapshot(OCT)).rejects.toBeInstanceOf(
            BoundedBodyTooLargeError
        );
    });

    it('200이어도 CSV가 아니면(안내·차단 HTML) 던지고, 1월에도 전년도로 넘어가지 않는다', async () => {
        fetchSpy.mockResolvedValueOnce(
            new Response('<html>maintenance</html>', {
                status: 200,
                headers: { 'content-type': 'text/html' },
            })
        );
        await expect(fetchTreasuryGovSnapshot(JAN_2027)).rejects.toBeInstanceOf(
            TreasuryGovNotCsvError
        );
        expect(fetchSpy).toHaveBeenCalledTimes(1);
    });

    it('오류 응답은 본문을 취소해 연결을 놓는다', async () => {
        const res = new Response('blocked', { status: 403 });
        const cancel = vi.spyOn(res.body!, 'cancel');
        fetchSpy.mockResolvedValueOnce(res);
        await expect(fetchTreasuryGovSnapshot(OCT)).rejects.toBeInstanceOf(
            TreasuryGovHttpError
        );
        expect(cancel).toHaveBeenCalled();
    });

    it('5xx·네트워크 오류는 재시도하지 않고 던진다(호출부가 FMP로 물러난다)', async () => {
        fetchSpy.mockResolvedValueOnce(new Response('down', { status: 503 }));
        await expect(fetchTreasuryGovSnapshot(OCT)).rejects.toBeInstanceOf(
            TreasuryGovHttpError
        );
        fetchSpy.mockRejectedValueOnce(new TypeError('fetch failed'));
        await expect(fetchTreasuryGovSnapshot(OCT)).rejects.toBeInstanceOf(
            TypeError
        );
        expect(fetchSpy).toHaveBeenCalledTimes(2);
    });

    it('1월에 올해 CSV에 행이 없으면 전년도 CSV를 본다', async () => {
        fetchSpy
            .mockResolvedValueOnce(
                new Response(HEADER, { status: 200, headers: CSV_HEADERS })
            )
            .mockResolvedValueOnce(
                new Response(PRIOR_YEAR_CSV, {
                    status: 200,
                    headers: CSV_HEADERS,
                })
            );
        expect((await fetchTreasuryGovSnapshot(JAN_2027))?.date).toBe(
            '2026-12-31'
        );
        expect(
            fetchSpy.mock.calls.some(([url]) => url === treasuryGovCsvUrl(2026))
        ).toBe(true);
    });

    it('1월에는 올해 CSV가 404여도 전년도 CSV를 본다', async () => {
        fetchSpy
            .mockResolvedValueOnce(new Response('nf', { status: 404 }))
            .mockResolvedValueOnce(
                new Response(PRIOR_YEAR_CSV, {
                    status: 200,
                    headers: CSV_HEADERS,
                })
            );
        expect((await fetchTreasuryGovSnapshot(JAN_2027))?.date).toBe(
            '2026-12-31'
        );
    });

    it('1월이 아니면 올해 CSV가 비어도 전년도 값으로 가리지 않고, 404는 던진다', async () => {
        fetchSpy.mockResolvedValueOnce(
            new Response(HEADER, { status: 200, headers: CSV_HEADERS })
        );
        expect(await fetchTreasuryGovSnapshot(OCT)).toBeNull();
        fetchSpy.mockResolvedValueOnce(new Response('nf', { status: 404 }));
        await expect(fetchTreasuryGovSnapshot(OCT)).rejects.toBeInstanceOf(
            TreasuryGovHttpError
        );
        expect(fetchSpy).toHaveBeenCalledTimes(2);
    });

    it('ET 기준으로 연도를 정한다(UTC 1월 1일 새벽은 아직 전년도 12월)', async () => {
        fetchSpy.mockResolvedValueOnce(
            new Response(CSV_2026, { status: 200, headers: CSV_HEADERS })
        );
        await fetchTreasuryGovSnapshot(new Date('2027-01-01T03:00:00Z'));
        expect(fetchSpy).toHaveBeenCalledWith(
            treasuryGovCsvUrl(2026),
            expect.anything()
        );
    });

    it('2년물이 비어 있으면 값은 내되 경고를 남긴다', async () => {
        fetchSpy.mockResolvedValueOnce(
            new Response('Date,"10 Yr"\n10/22/2026,4.96', {
                status: 200,
                headers: CSV_HEADERS,
            })
        );
        expect(await fetchTreasuryGovSnapshot(OCT)).toEqual({
            date: '2026-10-22',
            year2: null,
            year10: 4.96,
        });
        expect(warn).toHaveBeenCalledWith(
            '[economy] treasury.gov row has no 2Y yield'
        );
    });
});

describe('parseTreasuryGovCurve', () => {
    it('가장 최근 행과 그 앞 행의 3개월물·30년물을 낸다', () => {
        expect(parseTreasuryGovCurve(CSV_2026)).toEqual({
            date: '2026-10-22',
            month3: 4.22,
            year30: 5.29,
            prevMonth3: 4.25,
            prevYear30: 5.42,
        });
    });

    it('행 순서를 믿지 않고 날짜로 고르며, 두 만기가 모두 빈 행은 건너뛴다', () => {
        const csv = [
            'Date,"3 Mo","30 Yr"',
            '10/20/2026,4.30,5.50',
            '10/22/2026,,',
            '10/21/2026,4.25,',
        ].join('\n');

        expect(parseTreasuryGovCurve(csv)).toEqual({
            date: '2026-10-21',
            month3: 4.25,
            year30: null,
            prevMonth3: 4.3,
            prevYear30: 5.5,
        });
    });

    it('행이 하나면 앞 행 값은 null이다', () => {
        const csv = ['Date,"3 Mo"', '01/02/2027,3.90'].join('\n');

        expect(parseTreasuryGovCurve(csv)).toEqual({
            date: '2027-01-02',
            month3: 3.9,
            year30: null,
            prevMonth3: null,
            prevYear30: null,
        });
    });

    it.each([
        ['헤더만 있다', HEADER],
        ['두 만기 열이 없다', 'Date,"2 Yr"\n10/22/2026,4.65'],
        ['날짜 열이 없다', '"3 Mo","30 Yr"\n4.22,5.29'],
    ])('%s면 null이다', (_label, csv) => {
        expect(parseTreasuryGovCurve(csv)).toBeNull();
    });
});

describe('fetchTreasuryGovCurve', () => {
    beforeEach(() => {
        fetchSpy.mockClear();
        vi.stubGlobal('fetch', fetchSpy);
    });
    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it('그 해 CSV에서 곡선 양끝을 읽는다', async () => {
        fetchSpy.mockResolvedValueOnce(
            new Response(CSV_2026, { status: 200, headers: CSV_HEADERS })
        );

        expect(await fetchTreasuryGovCurve(OCT)).toMatchObject({
            date: '2026-10-22',
            month3: 4.22,
        });
        expect(fetchSpy).toHaveBeenCalledWith(
            treasuryGovCsvUrl(2026),
            expect.anything()
        );
    });

    it('1월에 올해 CSV가 404면 전년도 CSV를 본다', async () => {
        fetchSpy
            .mockResolvedValueOnce(new Response('', { status: 404 }))
            .mockResolvedValueOnce(
                new Response(CSV_2026, { status: 200, headers: CSV_HEADERS })
            );

        expect((await fetchTreasuryGovCurve(JAN_2027))?.date).toBe(
            '2026-10-22'
        );
        expect(fetchSpy.mock.calls.map(([url]) => url)).toEqual([
            treasuryGovCsvUrl(2027),
            treasuryGovCsvUrl(2026),
        ]);
    });

    it('1월이 아니면 404를 그대로 던진다', async () => {
        fetchSpy.mockResolvedValueOnce(new Response('', { status: 404 }));

        await expect(fetchTreasuryGovCurve(OCT)).rejects.toBeInstanceOf(
            TreasuryGovHttpError
        );
    });
});

describe('fetchTreasuryGovRowBefore', () => {
    beforeEach(() => {
        fetchSpy.mockClear();
        vi.stubGlobal('fetch', fetchSpy);
    });
    afterEach(() => vi.unstubAllGlobals());

    const csv = (...rows: string[]) =>
        new Response(['Date,"2 Yr","10 Yr"', ...rows].join('\n'), {
            status: 200,
            headers: CSV_HEADERS,
        });

    it('날짜보다 앞선 행 중 가장 최근 것이다(그날 행은 빼고 행 순서는 믿지 않는다)', async () => {
        fetchSpy.mockResolvedValueOnce(
            csv(
                '12/07/2026,4.0,4.3',
                '12/09/2026,4.2,4.5',
                '12/08/2026,4.1,4.4'
            )
        );

        expect(await fetchTreasuryGovRowBefore('2026-12-09')).toEqual({
            date: '2026-12-08',
            year2: 4.1,
            year10: 4.4,
        });
        expect(fetchSpy).toHaveBeenCalledTimes(1);
        expect(fetchSpy.mock.calls.map(([url]) => url)).toContain(
            treasuryGovCsvUrl(2026)
        );
    });

    it('1월 첫 행의 앞 행은 전년도 CSV에서 읽는다', async () => {
        fetchSpy
            .mockResolvedValueOnce(csv('01/04/2027,4.2,4.6'))
            .mockResolvedValueOnce(
                csv('12/31/2026,4.1,4.5', '12/30/2026,4.0,4.4')
            );

        expect((await fetchTreasuryGovRowBefore('2027-01-04'))?.date).toBe(
            '2026-12-31'
        );
        expect(fetchSpy).toHaveBeenLastCalledWith(
            treasuryGovCsvUrl(2026),
            expect.anything()
        );
    });

    it('1월이 아닌데 앞선 행이 없으면 전년도로 가리지 않고 null', async () => {
        fetchSpy.mockResolvedValueOnce(csv('03/02/2026,4.0,4.3'));

        expect(await fetchTreasuryGovRowBefore('2026-03-02')).toBeNull();
        expect(fetchSpy).toHaveBeenCalledTimes(1);
    });
});
