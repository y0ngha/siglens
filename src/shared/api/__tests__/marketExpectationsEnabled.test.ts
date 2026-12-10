import { afterEach, describe, expect, it, vi } from 'vitest';
import { isMarketExpectationsEnabled } from '../marketExpectationsEnabled';

afterEach(() => {
    vi.unstubAllEnvs();
});

describe('isMarketExpectationsEnabled', () => {
    it('미설정·빈 값·true는 켜짐이다', () => {
        vi.stubEnv('MARKET_EXPECTATIONS_ENABLED', undefined);
        expect(isMarketExpectationsEnabled()).toBe(true);
        vi.stubEnv('MARKET_EXPECTATIONS_ENABLED', '');
        expect(isMarketExpectationsEnabled()).toBe(true);
        vi.stubEnv('MARKET_EXPECTATIONS_ENABLED', 'true');
        expect(isMarketExpectationsEnabled()).toBe(true);
    });

    it.each(['false', '0', 'off', 'no', ' FALSE '])(
        '%j는 끈다(대소문자·공백 무관)',
        value => {
            vi.stubEnv('MARKET_EXPECTATIONS_ENABLED', value);
            expect(isMarketExpectationsEnabled()).toBe(false);
        }
    );
});
