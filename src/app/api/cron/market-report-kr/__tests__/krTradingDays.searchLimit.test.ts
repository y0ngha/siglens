const mocks = vi.hoisted(() => ({
    isTradingDate: vi.fn(),
}));

vi.mock('@/shared/lib/marketSessionDate', async importOriginal => ({
    ...(await importOriginal<
        typeof import('@/shared/lib/marketSessionDate')
    >()),
    isTradingDate: mocks.isTradingDate,
}));

import { addUtcIsoDays } from '@/shared/lib/isoDate';
import { MAX_SEARCH_DAYS, nextKrTradingDate } from '../krTradingDays';

/**
 * 거래일 판정을 직접 정해 탐색 상한(`MAX_SEARCH_DAYS`일)의 경계를 잰다. 실제 캘린더에는 14일 넘게 휴장이 이어지는 구간이 없어 이 경계를
 * 실데이터로는 밟을 수 없다.
 */
describe('nextKrTradingDate: 탐색 상한', () => {
    const START = '2026-12-10';

    const onlyOn = (target: string) =>
        mocks.isTradingDate.mockImplementation(
            (_spec: unknown, isoDate: string) => isoDate === target
        );

    afterEach(() => {
        mocks.isTradingDate.mockReset();
    });

    it('시작일로부터 상한일째에 거래일이면 그 날짜를 돌려준다', () => {
        const limitDate = addUtcIsoDays(START, MAX_SEARCH_DAYS);
        onlyOn(limitDate);

        expect(nextKrTradingDate(START)).toBe(limitDate);
    });

    it('상한 다음 날에야 거래일이면 상한을 넘었으므로 null이다', () => {
        onlyOn(addUtcIsoDays(START, MAX_SEARCH_DAYS + 1));

        expect(nextKrTradingDate(START)).toBeNull();
    });

    it('시작일 자체는 후보가 아니다(다음 날부터 본다)', () => {
        onlyOn(START);

        expect(nextKrTradingDate(START)).toBeNull();
    });
});
