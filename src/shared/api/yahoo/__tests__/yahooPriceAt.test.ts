const mocks = vi.hoisted(() => ({
    chart: vi.fn(),
    isE2EFakeMode: vi.fn(() => false),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/shared/api/e2eEnv', () => ({
    isE2EFakeMode: mocks.isE2EFakeMode,
}));
vi.mock('@/shared/api/yahoo/createYahooClient', () => ({
    getYahooClient: () => ({ chart: mocks.chart }),
}));

import { getYahooPriceAt } from '@/shared/api/yahoo/yahooPriceAt';

const CLOSE = new Date('2026-12-15T06:30:00Z');
const bar = (iso: string, open: number | null) => ({
    date: new Date(iso),
    open,
    close: 1,
});

describe('getYahooPriceAt', () => {
    const warn = vi.fn();

    beforeEach(() => {
        vi.clearAllMocks();
        vi.spyOn(console, 'warn').mockImplementation(warn);
        mocks.isE2EFakeMode.mockReturnValue(false);
    });

    afterEach(() => vi.restoreAllMocks());

    it('그 시각부터 30분을 5분봉으로 읽어 첫 봉의 시가를 낸다', async () => {
        mocks.chart.mockResolvedValue({
            quotes: [
                bar('2026-12-15T06:25:00Z', 1344.28),
                bar('2026-12-15T06:30:00Z', 1344.38),
                bar('2026-12-15T06:35:00Z', 1342.1),
            ],
        });

        expect(await getYahooPriceAt('KRW=X', CLOSE)).toBe(1344.38);
        expect(mocks.chart).toHaveBeenCalledWith(
            'KRW=X',
            {
                period1: CLOSE,
                period2: new Date('2026-12-15T07:00:00Z'),
                interval: '5m',
            },
            { validateResult: false }
        );
    });

    it('시가가 비었거나 0인 봉은 건너뛴다', async () => {
        mocks.chart.mockResolvedValue({
            quotes: [
                bar('2026-12-15T06:30:00Z', null),
                bar('2026-12-15T06:35:00Z', 0),
                null,
                { date: 'x', open: 5 },
                bar('2026-12-15T06:40:00Z', 1342.5),
            ],
        });

        expect(await getYahooPriceAt('KRW=X', CLOSE)).toBe(1342.5);
    });

    it.each([
        ['봉이 없으면', { quotes: [] }],
        ['그 시각 전의 봉뿐이면', { quotes: [bar('2026-12-15T06:25:00Z', 5)] }],
        ['응답이 이상하면', null],
        ['봉 목록이 없으면', {}],
    ])('%s 경고하고 null이다', async (_label, raw) => {
        mocks.chart.mockResolvedValue(raw);

        expect(await getYahooPriceAt('KRW=X', CLOSE)).toBeNull();
        expect(warn).toHaveBeenCalledWith(
            '[yahooPriceAt] no bar for KRW=X at 2026-12-15T06:30:00.000Z'
        );
    });

    it('읽기가 던지면 경고하고 null이다', async () => {
        mocks.chart.mockRejectedValue(new Error('yahoo'));

        expect(await getYahooPriceAt('KRW=X', CLOSE)).toBeNull();
        expect(warn).toHaveBeenCalledTimes(1);
    });

    it('E2E 가짜 모드는 Yahoo를 부르지 않는다', async () => {
        mocks.isE2EFakeMode.mockReturnValue(true);

        expect(await getYahooPriceAt('KRW=X', CLOSE)).toBeNull();
        expect(mocks.chart).not.toHaveBeenCalled();
    });
});
