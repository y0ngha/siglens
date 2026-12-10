import { afterEach, describe, expect, it, vi } from 'vitest';
import {
    isMarketWrapMailEnabled,
    isMarketWrapMailOpen,
} from '../marketWrapMailEnabled';

afterEach(() => {
    vi.unstubAllEnvs();
});

describe('isMarketWrapMailEnabled', () => {
    it('미설정·빈 값·true는 켜짐이다', () => {
        vi.stubEnv('MARKET_WRAP_MAIL_ENABLED', undefined);
        expect(isMarketWrapMailEnabled()).toBe(true);
        vi.stubEnv('MARKET_WRAP_MAIL_ENABLED', '');
        expect(isMarketWrapMailEnabled()).toBe(true);
        vi.stubEnv('MARKET_WRAP_MAIL_ENABLED', 'true');
        expect(isMarketWrapMailEnabled()).toBe(true);
    });

    it.each(['false', '0', 'off', 'no', ' FALSE '])(
        '%j는 끈다(대소문자·공백 무관)',
        value => {
            vi.stubEnv('MARKET_WRAP_MAIL_ENABLED', value);
            expect(isMarketWrapMailEnabled()).toBe(false);
        }
    );
});

describe('isMarketWrapMailOpen', () => {
    const EFFECTIVE = '2026-12-20T00:00:00+09:00';
    const AT = new Date(EFFECTIVE).getTime();

    it('값이 없으면 닫혀 있다(기본)', () => {
        vi.stubEnv('MARKET_WRAP_MAIL_POLICY_EFFECTIVE_AT', undefined);
        expect(isMarketWrapMailOpen(new Date('2099-01-01T00:00:00Z'))).toBe(
            false
        );
        vi.stubEnv('MARKET_WRAP_MAIL_POLICY_EFFECTIVE_AT', '');
        expect(isMarketWrapMailOpen(new Date('2099-01-01T00:00:00Z'))).toBe(
            false
        );
        vi.stubEnv('MARKET_WRAP_MAIL_POLICY_EFFECTIVE_AT', '   ');
        expect(isMarketWrapMailOpen(new Date('2099-01-01T00:00:00Z'))).toBe(
            false
        );
    });

    it('읽을 수 없는 값은 닫혀 있다(설정이 틀리면 열리지 않는 쪽으로 실패한다)', () => {
        vi.stubEnv('MARKET_WRAP_MAIL_POLICY_EFFECTIVE_AT', 'soon');
        expect(isMarketWrapMailOpen(new Date('2099-01-01T00:00:00Z'))).toBe(
            false
        );
    });

    it('시행 시각 전은 닫히고 그 순간부터 열린다', () => {
        vi.stubEnv('MARKET_WRAP_MAIL_POLICY_EFFECTIVE_AT', EFFECTIVE);
        expect(isMarketWrapMailOpen(new Date(AT - 1))).toBe(false);
        expect(isMarketWrapMailOpen(new Date(AT))).toBe(true);
        expect(isMarketWrapMailOpen(new Date(AT + 1))).toBe(true);
    });

    it('날짜만 적어도 읽는다(그날 00:00 UTC부터)', () => {
        vi.stubEnv('MARKET_WRAP_MAIL_POLICY_EFFECTIVE_AT', '2026-12-20');
        expect(isMarketWrapMailOpen(new Date('2026-12-19T23:59:59Z'))).toBe(
            false
        );
        expect(isMarketWrapMailOpen(new Date('2026-12-20T00:00:00Z'))).toBe(
            true
        );
    });

    it('킬 스위치와 독립이다: 문이 열려 있어도 스위치가 꺼질 수 있다', () => {
        vi.stubEnv('MARKET_WRAP_MAIL_POLICY_EFFECTIVE_AT', EFFECTIVE);
        vi.stubEnv('MARKET_WRAP_MAIL_ENABLED', 'off');
        expect(isMarketWrapMailOpen(new Date(AT + 1))).toBe(true);
        expect(isMarketWrapMailEnabled()).toBe(false);
    });
});
