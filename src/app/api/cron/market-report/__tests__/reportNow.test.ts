import { resolveReportNow } from '../reportNow';

const REAL = new Date('2026-12-09T21:24:00Z');

describe('resolveReportNow', () => {
    afterEach(() => vi.unstubAllEnvs());

    it('고정 시각이 없으면 실제 시각이다', () => {
        vi.stubEnv('NODE_ENV', 'test');
        vi.stubEnv('MARKET_REPORT_FAKE_NOW', '');

        expect(resolveReportNow(REAL)).toBe(REAL);
    });

    it('개발·테스트에서는 고정 시각을 쓴다', () => {
        vi.stubEnv('NODE_ENV', 'development');
        vi.stubEnv('MARKET_REPORT_FAKE_NOW', '2026-11-20T21:30:00Z');

        expect(resolveReportNow(REAL).toISOString()).toBe(
            '2026-11-20T21:30:00.000Z'
        );
    });

    it('운영에서는 고정 시각을 무시한다', () => {
        vi.stubEnv('NODE_ENV', 'production');
        vi.stubEnv('MARKET_REPORT_FAKE_NOW', '2026-11-20T21:30:00Z');

        expect(resolveReportNow(REAL)).toBe(REAL);
    });

    it('읽을 수 없는 값은 무시한다', () => {
        vi.stubEnv('NODE_ENV', 'development');
        vi.stubEnv('MARKET_REPORT_FAKE_NOW', 'not-a-date');

        expect(resolveReportNow(REAL)).toBe(REAL);
    });
});
