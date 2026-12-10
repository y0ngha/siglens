import { afterEach, describe, expect, it, vi } from 'vitest';
import {
    isMarketPulseEnabled,
    isMarketPulseNewsEnabled,
} from '../marketPulseEnabled';

afterEach(() => {
    vi.unstubAllEnvs();
});

describe.each([
    ['MARKET_PULSE_ENABLED', isMarketPulseEnabled],
    ['MARKET_PULSE_NEWS_ENABLED', isMarketPulseNewsEnabled],
] as const)('%s', (name, isEnabled) => {
    it('미설정·빈 값·true는 켜짐이다', () => {
        vi.stubEnv(name, undefined);
        expect(isEnabled()).toBe(true);
        vi.stubEnv(name, '');
        expect(isEnabled()).toBe(true);
        vi.stubEnv(name, 'true');
        expect(isEnabled()).toBe(true);
    });

    it.each(['false', '0', 'off', 'no', ' FALSE '])(
        '%j는 끈다(대소문자·공백 무관)',
        value => {
            vi.stubEnv(name, value);
            expect(isEnabled()).toBe(false);
        }
    );
});

describe('두 플래그는 서로 독립이다', () => {
    it('뉴스만 꺼도 크론 본체는 켜져 있다', () => {
        vi.stubEnv('MARKET_PULSE_NEWS_ENABLED', 'false');
        expect(isMarketPulseEnabled()).toBe(true);
        expect(isMarketPulseNewsEnabled()).toBe(false);
    });

    it('크론 본체만 꺼도 뉴스 플래그 값은 따로 읽힌다', () => {
        vi.stubEnv('MARKET_PULSE_ENABLED', 'off');
        expect(isMarketPulseEnabled()).toBe(false);
        expect(isMarketPulseNewsEnabled()).toBe(true);
    });
});
