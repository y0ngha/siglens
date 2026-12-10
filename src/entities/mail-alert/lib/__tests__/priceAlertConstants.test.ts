import { SECONDS_PER_HOUR } from '@/shared/config/time';
import {
    PRICE_ALERT_LAUNCHED,
    PRICE_ALERT_RATE_LIMIT,
    PRICE_ALERT_SCALE_GUARD,
    isPriceAlertLaunched,
} from '../priceAlertConstants';

describe('priceAlertConstants', () => {
    it('만들기 한도는 IP당 시간당 20회다', () => {
        expect(PRICE_ALERT_RATE_LIMIT.createPerIp).toEqual({
            limit: 20,
            windowSeconds: SECONDS_PER_HOUR,
        });
    });

    it('분할 가드는 처음 판정하는 종가가 만들 때 가격의 0.6배에서 1/0.6배(1.67)까지만 받는다', () => {
        expect(PRICE_ALERT_SCALE_GUARD).toEqual({ min: 0.6, max: 1.67 });
        expect(PRICE_ALERT_SCALE_GUARD.max).toBeCloseTo(
            1 / PRICE_ALERT_SCALE_GUARD.min,
            1
        );
    });

    it('공개되어 켜져 있다', () => {
        expect(PRICE_ALERT_LAUNCHED).toBe(true);
        expect(isPriceAlertLaunched()).toBe(true);
    });
});
