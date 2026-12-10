import { afterEach, describe, expect, it, vi } from 'vitest';
import { isChatQualityDigestEnabled } from '../chatQualityDigestEnabled';

afterEach(() => {
    vi.unstubAllEnvs();
});

describe('isChatQualityDigestEnabled', () => {
    it('미설정·빈 값·true는 켜짐이다', () => {
        vi.stubEnv('CHAT_QUALITY_DIGEST_ENABLED', undefined);
        expect(isChatQualityDigestEnabled()).toBe(true);
        vi.stubEnv('CHAT_QUALITY_DIGEST_ENABLED', '');
        expect(isChatQualityDigestEnabled()).toBe(true);
        vi.stubEnv('CHAT_QUALITY_DIGEST_ENABLED', 'true');
        expect(isChatQualityDigestEnabled()).toBe(true);
    });

    it.each(['false', '0', 'off', 'no', ' FALSE '])('%j는 끈다', value => {
        vi.stubEnv('CHAT_QUALITY_DIGEST_ENABLED', value);
        expect(isChatQualityDigestEnabled()).toBe(false);
    });
});
