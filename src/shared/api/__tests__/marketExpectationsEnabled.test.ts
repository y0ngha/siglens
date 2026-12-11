import { afterEach, describe, expect, it, vi } from 'vitest';
import { isMarketExpectationsEnabled } from '../marketExpectationsEnabled';

afterEach(() => {
    vi.unstubAllEnvs();
});

describe('isMarketExpectationsEnabled', () => {
    it('미설정·빈 값은 꺼짐이다(기본 꺼짐)', () => {
        vi.stubEnv('MARKET_EXPECTATIONS_ENABLED', undefined);
        expect(isMarketExpectationsEnabled()).toBe(false);
        vi.stubEnv('MARKET_EXPECTATIONS_ENABLED', '');
        expect(isMarketExpectationsEnabled()).toBe(false);
    });

    it.each(['true', '1', 'on', 'yes', ' TRUE '])(
        '%j는 켠다(대소문자·공백 무관)',
        value => {
            vi.stubEnv('MARKET_EXPECTATIONS_ENABLED', value);
            expect(isMarketExpectationsEnabled()).toBe(true);
        }
    );

    it.each(['false', '0', 'off', 'no'])('%j는 켜지 않는다', value => {
        vi.stubEnv('MARKET_EXPECTATIONS_ENABLED', value);
        expect(isMarketExpectationsEnabled()).toBe(false);
    });
});
