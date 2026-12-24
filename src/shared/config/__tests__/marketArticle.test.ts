import { afterEach, describe, expect, it, vi } from 'vitest';
import { MARKET_INDICES, RUSSELL_2000 } from '../dashboard-tickers';
import {
    MARKET_ARTICLE_MIN_NARRATIVE_CHARS,
    MARKET_PREOPEN_MIN_NARRATIVE_CHARS,
    articleIndexLabel,
    isMarketPreopenEnabled,
    isMarketReportEnabled,
    isMarketReportKrEnabled,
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

describe('articleIndexLabel', () => {
    it.each([
        ['GSPC', '미국 대형주 500', 'S&P 500'],
        ['^GSPC', '미국 대형주 500', 'S&P 500'],
        ['IXIC', '나스닥 종합', '나스닥'],
        ['DJI', '다우 산업지수', '다우'],
    ])('%s는 저장된 이름 대신 글에 쓰는 이름이다', (symbol, stored, label) => {
        expect(articleIndexLabel(symbol, stored)).toBe(label);
    });

    it.each(['SOX', '^SOX', 'constructor'])(
        '이름을 정하지 않은 심볼 %s는 저장된 이름 그대로다',
        symbol => {
            expect(articleIndexLabel(symbol, '저장된 이름')).toBe(
                '저장된 이름'
            );
        }
    );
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

describe('isMarketPreopenEnabled', () => {
    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it('미설정이면 꺼짐(기본 꺼짐)', () => {
        vi.stubEnv('MARKET_PREOPEN_ENABLED', undefined);
        expect(isMarketPreopenEnabled()).toBe(false);
    });

    it.each(['', 'false', '0', 'off', 'no', 'enabled', 'y'])(
        '%j는 꺼짐(켜는 값이 아니다)',
        value => {
            vi.stubEnv('MARKET_PREOPEN_ENABLED', value);
            expect(isMarketPreopenEnabled()).toBe(false);
        }
    );

    it.each(['true', '1', 'on', 'yes', ' TRUE ', 'Yes'])(
        '%j는 켜짐(대소문자·공백 무관)',
        value => {
            vi.stubEnv('MARKET_PREOPEN_ENABLED', value);
            expect(isMarketPreopenEnabled()).toBe(true);
        }
    );
});

describe('isMarketReportKrEnabled', () => {
    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it('미설정이면 꺼짐(기본 꺼짐)', () => {
        vi.stubEnv('MARKET_REPORT_KR_ENABLED', undefined);
        expect(isMarketReportKrEnabled()).toBe(false);
    });

    it.each(['', 'false', '0', 'off', 'no', 'enabled', 'y'])(
        '%j는 꺼짐(켜는 값이 아니다)',
        value => {
            vi.stubEnv('MARKET_REPORT_KR_ENABLED', value);
            expect(isMarketReportKrEnabled()).toBe(false);
        }
    );

    it.each(['true', '1', 'on', 'yes', ' TRUE ', 'Yes'])(
        '%j는 켜짐(대소문자·공백 무관)',
        value => {
            vi.stubEnv('MARKET_REPORT_KR_ENABLED', value);
            expect(isMarketReportKrEnabled()).toBe(true);
        }
    );

    it('미국 글 스위치와 독립이다(미국 킬 스위치가 꺼져도 한국 스위치는 따로 읽는다)', () => {
        vi.stubEnv('MARKET_REPORT_ENABLED', 'false');
        vi.stubEnv('MARKET_REPORT_KR_ENABLED', 'true');

        expect({
            us: isMarketReportEnabled(),
            kr: isMarketReportKrEnabled(),
        }).toEqual({ us: false, kr: true });
    });
});

describe('MARKET_PREOPEN_MIN_NARRATIVE_CHARS', () => {
    it('짧은 판이라 마감 글 하한보다 낮다', () => {
        expect(MARKET_PREOPEN_MIN_NARRATIVE_CHARS).toBeLessThan(
            MARKET_ARTICLE_MIN_NARRATIVE_CHARS
        );
    });
});
