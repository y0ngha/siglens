import { afterEach, describe, expect, it, vi } from 'vitest';
import { supersededHubSurfaces } from '@/app/api/rss/_lib/supersededHubSurfaces';
import { rssMarketSurface } from '@/entities/rss-feed/model';

afterEach(() => {
    vi.unstubAllEnvs();
});

describe('supersededHubSurfaces', () => {
    it('미국은 기본 켜짐이라 기본 상태에서 미국 허브만 빠진다', () => {
        expect([...supersededHubSurfaces()]).toEqual([rssMarketSurface('us')]);
    });

    it.each([
        ['false', 'false', []],
        ['true', 'false', ['us']],
        ['false', 'true', ['kr']],
        ['true', 'true', ['us', 'kr']],
    ])(
        '미국 스위치 %s, 한국 스위치 %s이면 켜진 시장만 뺀다',
        (us, kr, expected) => {
            vi.stubEnv('MARKET_REPORT_ENABLED', us);
            vi.stubEnv('MARKET_REPORT_KR_ENABLED', kr);

            expect([...supersededHubSurfaces()]).toEqual(
                expected.map(id => rssMarketSurface(id))
            );
        }
    );
});
