import { afterEach, describe, expect, it, vi } from 'vitest';
import {
    isMarketIssuesEnabled,
    isMarketIssuesKrEnabled,
} from '../marketIssuesEnabled';

afterEach(() => {
    vi.unstubAllEnvs();
});

describe('isMarketIssuesEnabled', () => {
    it('미설정이면 꺼짐이다(기본 꺼짐)', () => {
        vi.stubEnv('MARKET_ISSUES_ENABLED', undefined);

        expect(isMarketIssuesEnabled()).toBe(false);
    });

    it('빈 값은 꺼짐이다', () => {
        vi.stubEnv('MARKET_ISSUES_ENABLED', '');

        expect(isMarketIssuesEnabled()).toBe(false);
    });

    it.each(['true', '1', 'on', 'yes', ' TRUE ', 'Yes'])(
        '%j는 켠다(대소문자·공백 무관)',
        value => {
            vi.stubEnv('MARKET_ISSUES_ENABLED', value);

            expect(isMarketIssuesEnabled()).toBe(true);
        }
    );

    it.each(['false', '0', 'off', 'no', 'enabled', 'y'])(
        '%j처럼 켜는 값이 아니면 꺼짐이다',
        value => {
            vi.stubEnv('MARKET_ISSUES_ENABLED', value);

            expect(isMarketIssuesEnabled()).toBe(false);
        }
    );
});

describe('isMarketIssuesKrEnabled', () => {
    it('미설정이면 꺼짐이다(기본 꺼짐)', () => {
        vi.stubEnv('MARKET_ISSUES_ENABLED', 'true');
        vi.stubEnv('MARKET_ISSUES_KR_ENABLED', undefined);

        expect(isMarketIssuesKrEnabled()).toBe(false);
    });

    it.each(['true', '1', 'on', 'yes', ' TRUE '])(
        '미국 단계가 켜져 있을 때 %j는 켠다',
        value => {
            vi.stubEnv('MARKET_ISSUES_ENABLED', 'true');
            vi.stubEnv('MARKET_ISSUES_KR_ENABLED', value);

            expect(isMarketIssuesKrEnabled()).toBe(true);
        }
    );

    it.each(['false', '0', '', 'enabled'])(
        '%j처럼 켜는 값이 아니면 꺼짐이다',
        value => {
            vi.stubEnv('MARKET_ISSUES_ENABLED', 'true');
            vi.stubEnv('MARKET_ISSUES_KR_ENABLED', value);

            expect(isMarketIssuesKrEnabled()).toBe(false);
        }
    );

    it('미국 단계가 꺼져 있으면 한국 스위치가 켜져 있어도 꺼짐이다', () => {
        vi.stubEnv('MARKET_ISSUES_ENABLED', undefined);
        vi.stubEnv('MARKET_ISSUES_KR_ENABLED', 'true');

        expect(isMarketIssuesKrEnabled()).toBe(false);
    });
});
