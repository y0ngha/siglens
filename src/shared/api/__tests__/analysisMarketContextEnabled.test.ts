import { afterEach, describe, expect, it, vi } from 'vitest';
import { isAnalysisMarketContextEnabled } from '../analysisMarketContextEnabled';

afterEach(() => {
    vi.unstubAllEnvs();
});

describe('isAnalysisMarketContextEnabled', () => {
    it('미설정·빈 값·알 수 없는 값은 꺼짐이다(기본 꺼짐)', () => {
        vi.stubEnv('ANALYSIS_MARKET_CONTEXT_ENABLED', undefined);
        expect(isAnalysisMarketContextEnabled()).toBe(false);
        vi.stubEnv('ANALYSIS_MARKET_CONTEXT_ENABLED', '');
        expect(isAnalysisMarketContextEnabled()).toBe(false);
        vi.stubEnv('ANALYSIS_MARKET_CONTEXT_ENABLED', 'enabled');
        expect(isAnalysisMarketContextEnabled()).toBe(false);
    });

    it.each(['false', '0', 'off', 'no'])('%j는 꺼짐이다', value => {
        vi.stubEnv('ANALYSIS_MARKET_CONTEXT_ENABLED', value);
        expect(isAnalysisMarketContextEnabled()).toBe(false);
    });

    it.each(['true', '1', 'on', 'yes', ' TRUE ', 'Yes'])('%j는 켠다', value => {
        vi.stubEnv('ANALYSIS_MARKET_CONTEXT_ENABLED', value);
        expect(isAnalysisMarketContextEnabled()).toBe(true);
    });
});
