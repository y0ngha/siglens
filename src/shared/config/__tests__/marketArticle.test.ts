import { afterEach, describe, expect, it, vi } from 'vitest';
import { MARKET_INDICES, RUSSELL_2000 } from '../dashboard-tickers';
import {
    isMarketReportEnabled,
    isMarketReportNarrativeEnabled,
} from '../marketArticle';

describe('RUSSELL_2000', () => {
    it('대시보드 지수 항목과 같은 모양이고 FMP 심볼은 ^RUT다', () => {
        expect(RUSSELL_2000).toEqual({
            symbol: 'RUT',
            fmpSymbol: '^RUT',
            displayName: 'Russell 2000',
            koreanName: '러셀 2000',
        });
        expect(Object.keys(RUSSELL_2000).toSorted()).toEqual(
            Object.keys(MARKET_INDICES[0] ?? {}).toSorted()
        );
    });

    it('대시보드 지수와 심볼이 겹치지 않는다(글 쪽에서만 더하는 항목)', () => {
        const dashboard = new Set(MARKET_INDICES.map(index => index.symbol));
        expect(dashboard.has(RUSSELL_2000.symbol)).toBe(false);
    });
});

describe('isMarketReportEnabled', () => {
    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it('미설정이면 켜짐(기본 켜짐)', () => {
        vi.stubEnv('MARKET_REPORT_ENABLED', undefined);
        expect(isMarketReportEnabled()).toBe(true);
    });

    it.each(['', 'true', '1', 'TRUE'])('%j는 켜짐', value => {
        vi.stubEnv('MARKET_REPORT_ENABLED', value);
        expect(isMarketReportEnabled()).toBe(true);
    });

    it.each(['false', '0', 'off', 'No', ' false '])('%j는 꺼짐', value => {
        vi.stubEnv('MARKET_REPORT_ENABLED', value);
        expect(isMarketReportEnabled()).toBe(false);
    });

    it('호출 시점에 env를 읽는다', () => {
        vi.stubEnv('MARKET_REPORT_ENABLED', 'false');
        expect(isMarketReportEnabled()).toBe(false);
        vi.stubEnv('MARKET_REPORT_ENABLED', 'true');
        expect(isMarketReportEnabled()).toBe(true);
    });
});

describe('isMarketReportNarrativeEnabled', () => {
    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it('미설정이면 켜짐(기본 켜짐)', () => {
        vi.stubEnv('MARKET_REPORT_NARRATIVE_ENABLED', undefined);
        expect(isMarketReportNarrativeEnabled()).toBe(true);
    });

    it.each(['false', '0', 'off', 'No', ' false '])('%j는 꺼짐', value => {
        vi.stubEnv('MARKET_REPORT_NARRATIVE_ENABLED', value);
        expect(isMarketReportNarrativeEnabled()).toBe(false);
    });

    it('글 발행 킬 스위치와 따로 읽는다', () => {
        vi.stubEnv('MARKET_REPORT_ENABLED', 'false');
        vi.stubEnv('MARKET_REPORT_NARRATIVE_ENABLED', undefined);
        expect(isMarketReportNarrativeEnabled()).toBe(true);
    });
});
