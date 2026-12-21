vi.mock('server-only', () => ({}));

const mocks = vi.hoisted(() => ({
    fetchFredApiSeries: vi.fn(),
    fetchFredCsvSeries: vi.fn(),
}));

vi.mock('@/shared/api/fred/fredApi', () => ({
    fetchFredApiSeries: mocks.fetchFredApiSeries,
}));
vi.mock('@/shared/api/fred/fredCsv', () => ({
    fetchFredCsvSeries: mocks.fetchFredCsvSeries,
}));

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { __resetFredKeyWarningForTests, fetchFredSeries } from '../fredClient';

const KEY = 'abcdefghijklmnopqrstuvwxyz012345';
const RESULT = { ok: false, reason: 'http', status: 403 } as const;

beforeEach(() => {
    mocks.fetchFredApiSeries.mockReset().mockResolvedValue(RESULT);
    mocks.fetchFredCsvSeries.mockReset().mockResolvedValue(RESULT);
    __resetFredKeyWarningForTests();
});

afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
});

describe('fetchFredSeries', () => {
    describe('키가 있을 때', () => {
        it('공식 API로 받고 실패해도 CSV로 다시 부르지 않는다', async () => {
            vi.stubEnv('FRED_API_KEY', ` ${KEY} `);

            expect(await fetchFredSeries('T10YIE', '2026-12-15')).toBe(RESULT);
            expect(mocks.fetchFredApiSeries).toHaveBeenCalledWith(
                'T10YIE',
                '2026-12-15',
                KEY
            );
            expect(mocks.fetchFredCsvSeries).not.toHaveBeenCalled();
        });
    });

    describe('키가 없거나 형식이 틀릴 때', () => {
        it('키가 없으면 CSV로 받고 경고는 한 번만 남긴다', async () => {
            vi.stubEnv('FRED_API_KEY', '');
            const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

            await fetchFredSeries('EFFR', '2026-12-15');
            await fetchFredSeries('T10YIE', '2026-12-15');

            expect(mocks.fetchFredCsvSeries).toHaveBeenCalledTimes(2);
            expect(mocks.fetchFredApiSeries).not.toHaveBeenCalled();
            expect(warn).toHaveBeenCalledTimes(1);
            expect(warn).toHaveBeenCalledWith(
                expect.stringContaining('not set')
            );
        });

        it('형식이 틀린 키는 쓰지 않고, 경고에 키 값을 싣지 않는다', async () => {
            const badKey = 'NOT-A-REAL-KEY';
            vi.stubEnv('FRED_API_KEY', badKey);
            const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

            await fetchFredSeries('EFFR', '2026-12-15');

            expect(mocks.fetchFredApiSeries).not.toHaveBeenCalled();
            expect(mocks.fetchFredCsvSeries).toHaveBeenCalledTimes(1);
            expect(warn).toHaveBeenCalledWith(
                expect.stringContaining('malformed')
            );
            expect(warn).not.toHaveBeenCalledWith(
                expect.stringContaining(badKey)
            );
        });
    });
});
