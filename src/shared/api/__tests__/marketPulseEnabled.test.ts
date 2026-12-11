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
    it('미설정·빈 값은 꺼짐이다(기본 꺼짐)', () => {
        vi.stubEnv(name, undefined);
        expect(isEnabled()).toBe(false);
        vi.stubEnv(name, '');
        expect(isEnabled()).toBe(false);
    });

    it.each(['true', '1', 'on', 'yes', ' TRUE '])(
        '%j는 켠다(대소문자·공백 무관)',
        value => {
            vi.stubEnv(name, value);
            expect(isEnabled()).toBe(true);
        }
    );

    it.each(['false', '0', 'off', 'no'])('%j는 켜지 않는다', value => {
        vi.stubEnv(name, value);
        expect(isEnabled()).toBe(false);
    });
});

describe('두 플래그는 서로 독립이다', () => {
    it('본체만 켜면 뉴스 단계는 꺼져 있다', () => {
        vi.stubEnv('MARKET_PULSE_ENABLED', 'true');
        expect(isMarketPulseEnabled()).toBe(true);
        expect(isMarketPulseNewsEnabled()).toBe(false);
    });

    it('뉴스 플래그만 켜도 크론 본체 값은 따로 읽힌다', () => {
        vi.stubEnv('MARKET_PULSE_NEWS_ENABLED', 'true');
        expect(isMarketPulseEnabled()).toBe(false);
        expect(isMarketPulseNewsEnabled()).toBe(true);
    });
});
