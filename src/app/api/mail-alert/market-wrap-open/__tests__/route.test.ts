const launched = vi.hoisted(() => ({ value: true }));
vi.mock(
    '@/entities/mail-alert/lib/mailAlertConstants',
    async importOriginal => ({
        ...(await importOriginal<
            typeof import('@/entities/mail-alert/lib/mailAlertConstants')
        >()),
        isMailAlertLaunched: () => launched.value,
    })
);

import { GET } from '../route';

const EFFECTIVE_AT = '2026-12-15T00:00:00+09:00';
const BEFORE = new Date('2026-12-14T14:59:59Z');
const AT = new Date('2026-12-14T15:00:00Z');

beforeEach(() => {
    launched.value = true;
    vi.useFakeTimers();
    vi.stubEnv('MARKET_WRAP_MAIL_ENABLED', undefined);
    vi.stubEnv('MARKET_WRAP_MAIL_POLICY_EFFECTIVE_AT', EFFECTIVE_AT);
});

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
});

describe('GET /api/mail-alert/market-wrap-open', () => {
    it('시행일 전에는 닫혀 있고, 시행 시각부터 열린다(호출 때마다 지금 시각으로 판정한다)', async () => {
        vi.setSystemTime(BEFORE);
        expect(await GET().json()).toEqual({ open: false });

        vi.setSystemTime(AT);
        expect(await GET().json()).toEqual({ open: true });
    });

    it('시행일 값이 없거나 읽을 수 없으면 닫힌다', async () => {
        vi.setSystemTime(AT);
        vi.stubEnv('MARKET_WRAP_MAIL_POLICY_EFFECTIVE_AT', undefined);
        expect(await GET().json()).toEqual({ open: false });

        vi.stubEnv('MARKET_WRAP_MAIL_POLICY_EFFECTIVE_AT', 'not-a-date');
        expect(await GET().json()).toEqual({ open: false });
    });

    it('킬 스위치가 꺼지면 시행일이 지나도 닫힌다', async () => {
        vi.setSystemTime(AT);
        vi.stubEnv('MARKET_WRAP_MAIL_ENABLED', 'false');

        expect(await GET().json()).toEqual({ open: false });
    });

    it('알림 공개 스위치가 꺼져 있으면 닫힌다', async () => {
        vi.setSystemTime(AT);
        launched.value = false;

        expect(await GET().json()).toEqual({ open: false });
    });

    it('열림·닫힘 모두 CDN이 공유 캐시할 수 있게 s-maxage와 stale-while-revalidate를 단다', () => {
        vi.setSystemTime(AT);
        const open = GET();
        vi.setSystemTime(BEFORE);
        const closed = GET();

        for (const res of [open, closed]) {
            expect(res.status).toBe(200);
            expect(res.headers.get('Cache-Control')).toBe(
                'public, s-maxage=60, stale-while-revalidate=60'
            );
        }
    });
});
