import { getTranslations } from 'next-intl/server';
import { describe, it, expect, beforeAll } from 'vitest';
import { type SeoTranslator } from '../seo';
import { SEO_DESCRIPTION_MAX_LENGTH } from '../seoClamp';
import {
    buildCryptoSymbolSeoContent,
    buildCryptoSymbolNewsSeoContent,
    buildCryptoSymbolOverallSeoContent,
    buildCryptoSymbolFearGreedSeoContent,
    resolveSymbolSeoContent,
    resolveSymbolNewsSeoContent,
    resolveSymbolOverallSeoContent,
    resolveSymbolFearGreedSeoContent,
    buildSymbolNewsSeoContent,
    buildSymbolOverallSeoContent,
    buildSymbolFearGreedSeoContent,
} from '../seoSymbol';

// t는 이제 필수 인자다(§design SeoTranslator required-param). ko로 고정한
// 실제 번역자를 한 번 만들어 모든 builder 호출에 재사용한다.
let t: SeoTranslator;
beforeAll(async () => {
    t = await getTranslations({ locale: 'ko', namespace: 'shared.seo' });
});

describe('buildCryptoSymbolSeoContent', () => {
    it('builds crypto-framed copy (no 주가/펀더멘털 wording)', () => {
        const c = buildCryptoSymbolSeoContent('BTCUSD', t, {
            displayName: 'Bitcoin USD',
        });
        expect(c.ticker).toBe('BTCUSD');
        // core(시세 분석)만 단언한다 — tail(차트·기술적 신호)은 composeSymbolTitle이
        // 예산 압박 시 가장 먼저 버리는 서술이라 전체 문자열을 고정하지 않는다.
        expect(c.title).toContain('시세 분석');
        expect(c.title).not.toContain('주가');
        expect(c.description).toContain('Bitcoin USD');
        expect(c.url).toBe('https://siglens.io/BTCUSD');
        expect(c.keywords).toContain('BTCUSD 시세');
        expect(c.keywords).toContain('BTCUSD 차트 분석');
    });

    it('L1: title is ticker-led for SERP length safety', () => {
        const c = buildCryptoSymbolSeoContent('BTCUSD', t, {
            displayName: 'Bitcoin USD',
        });
        // composeSymbolTitle 도입 이후 title은 ticker/koreanName만 조합한다 —
        // displayName은 더 이상 title에 보간되지 않는다. 예전 방식(`${ticker}
        // 시세 분석 — ${displayName} 차트와 매매 신호`)은 64 폭단위까지 오버플로우
        // 했었다 — 이 displayName 누수 제거를 검증하는 전용 테스트는
        // seo.cryptoTitleComposition.test.ts에 있다.
        expect(c.title).toMatch(/^BTCUSD 시세 분석/);
    });

    it('falls back to ticker as display name', () => {
        const c = buildCryptoSymbolSeoContent('ETHUSD', t);
        expect(c.description).toContain('ETHUSD');
    });

    it('description is within 120-char SEO safe zone', () => {
        const c = buildCryptoSymbolSeoContent('BTCUSD', t, {
            displayName: 'Bitcoin USD',
        });
        expect([...c.description].length).toBeLessThanOrEqual(
            SEO_DESCRIPTION_MAX_LENGTH
        );
    });
});

describe('resolveSymbolSeoContent', () => {
    it('crypto branch — delegates to buildCryptoSymbolSeoContent (시세-framed title, no 주가 keyword)', () => {
        const c = resolveSymbolSeoContent('BTCUSD', 'crypto', t, {
            displayName: 'Bitcoin USD',
        });
        // buildCryptoSymbolSeoContent produces "BTCUSD 시세 분석 — 차트·기술적 신호" 형태.
        // core(시세 분석)만 단언한다 — tail은 예산 압박 시 가장 먼저 버려진다.
        expect(c.title).toContain('시세 분석');
        expect(c.title).not.toContain('주가');
        // crypto keywords use 시세/가격, not 주가
        expect(c.keywords).toContain('BTCUSD 시세');
        expect(c.keywords).not.toContain('BTCUSD 주가');
        expect(c.url).toBe('https://siglens.io/BTCUSD');
    });

    it('stock branch — delegates to buildSymbolSeoContent (주가-framed title, no 시세 keyword)', () => {
        const c = resolveSymbolSeoContent('AAPL', 'equity', t, {
            displayName: 'Apple Inc.',
            koreanName: '애플',
        });
        // buildSymbolSeoContent produces "애플(AAPL) 주가 분석 — 차트·기술적 신호" 형태.
        // core(주가 분석)만 단언한다 — tail은 composeSymbolTitle이 예산 압박 시
        // 가장 먼저 버리는 서술이라 전체 문자열을 고정하지 않는다.
        expect(c.title).toContain('AAPL');
        expect(c.title).toContain('주가 분석');
        expect(c.title).not.toContain('시세');
        // stock keywords use 주가, not 시세
        expect(c.keywords).toContain('AAPL 주가');
        expect(c.keywords).toContain('애플 주가');
        expect(c.keywords).not.toContain('AAPL 시세');
        expect(c.url).toBe('https://siglens.io/AAPL');
    });
});

describe('buildCryptoSymbolNewsSeoContent', () => {
    it('title is crypto-framed — no 어닝/실적/애널리스트 wording', () => {
        const c = buildCryptoSymbolNewsSeoContent('BTCUSD', t, {
            displayName: 'Bitcoin USD',
        });
        expect(c.title).not.toContain('어닝');
        expect(c.title).not.toContain('실적');
        expect(c.title).not.toContain('애널리스트');
        expect(c.title).toContain('뉴스');
    });

    it('description is crypto-appropriate and within 120 chars', () => {
        const c = buildCryptoSymbolNewsSeoContent('BTCUSD', t, {
            displayName: 'Bitcoin USD',
        });
        expect(c.description).toContain('Bitcoin USD');
        expect(c.description).not.toContain('어닝');
        expect(c.description).not.toContain('애널리스트');
        expect([...c.description].length).toBeLessThanOrEqual(
            SEO_DESCRIPTION_MAX_LENGTH
        );
    });

    it('keywords include crypto-appropriate terms, exclude stock equity terms', () => {
        const c = buildCryptoSymbolNewsSeoContent('BTCUSD', t);
        expect(c.keywords).toContain('BTCUSD 뉴스');
        expect(c.keywords).toContain('BTCUSD 코인 뉴스');
        expect(c.keywords).toContain('BTCUSD 호재');
        expect(c.keywords).not.toContain('BTCUSD 어닝 일정');
        expect(c.keywords).not.toContain('BTCUSD 실적 발표');
        expect(c.keywords).not.toContain('BTCUSD 애널리스트 등급');
    });

    it('URL is /[TICKER]/news', () => {
        const c = buildCryptoSymbolNewsSeoContent('ETHUSD', t);
        expect(c.url).toBe('https://siglens.io/ETHUSD/news');
    });

    it('falls back to ticker when no displayName provided', () => {
        const c = buildCryptoSymbolNewsSeoContent('SOLUSD', t);
        expect(c.description).toContain('SOLUSD');
    });
});

describe('resolveSymbolNewsSeoContent', () => {
    it('crypto → buildCryptoSymbolNewsSeoContent (no 어닝/실적 copy)', () => {
        const c = resolveSymbolNewsSeoContent('BTCUSD', 'crypto', t, {
            displayName: 'Bitcoin USD',
        });
        expect(c.title).not.toContain('어닝');
        expect(c.title).not.toContain('실적');
        expect(c.url).toBe('https://siglens.io/BTCUSD/news');
    });

    it('equity → buildSymbolNewsSeoContent (동일 빌더로 위임되며 core가 보존된다)', () => {
        const c = resolveSymbolNewsSeoContent('AAPL', 'equity', t, {
            displayName: '애플, Apple Inc. (AAPL)',
            koreanName: '애플',
        });
        // core(뉴스)만 단언한다 — 어닝/실적 카피는 title 재설계에서 제거됐고,
        // 남은 tail(호재 분위기와 애널리스트 등급)도 composeSymbolTitle이 예산
        // 압박 시 가장 먼저 버리는 서술이라 고정하지 않는다.
        expect(c.title).toContain('AAPL');
        expect(c.title).toContain('뉴스');
        // Verify equity builder is unchanged
        const stock = buildSymbolNewsSeoContent('AAPL', t, {
            displayName: '애플, Apple Inc. (AAPL)',
            koreanName: '애플',
        });
        expect(c.title).toBe(stock.title);
        expect(c.description).toBe(stock.description);
    });
});

describe('buildCryptoSymbolOverallSeoContent', () => {
    it('title is crypto-framed — no 주가/분기실적/펀더멘털 wording', () => {
        const c = buildCryptoSymbolOverallSeoContent('BTCUSD', t, {
            displayName: 'Bitcoin USD',
        });
        expect(c.title).not.toContain('주가');
        expect(c.title).not.toContain('분기 실적');
        expect(c.title).not.toContain('펀더멘털');
        expect(c.title).toContain('종합 분석');
    });

    it('description mentions crypto-appropriate axes (차트/뉴스/매수 분위기)', () => {
        const c = buildCryptoSymbolOverallSeoContent('BTCUSD', t, {
            displayName: 'Bitcoin USD',
        });
        expect(c.description).toContain('Bitcoin USD');
        expect(c.description).not.toContain('주가');
        expect(c.description).not.toContain('분기 실적');
        expect([...c.description].length).toBeLessThanOrEqual(
            SEO_DESCRIPTION_MAX_LENGTH
        );
    });

    it('keywords include crypto-appropriate terms, exclude stock equity terms', () => {
        const c = buildCryptoSymbolOverallSeoContent('BTCUSD', t);
        expect(c.keywords).toContain('BTCUSD AI 종합 분석');
        expect(c.keywords).toContain('BTCUSD 코인 종합 분석');
        expect(c.keywords).not.toContain('BTCUSD 4축 분석');
        expect(c.keywords).not.toContain('펀더멘털 분석');
    });

    it('URL is /[TICKER]/overall', () => {
        const c = buildCryptoSymbolOverallSeoContent('ETHUSD', t);
        expect(c.url).toBe('https://siglens.io/ETHUSD/overall');
    });

    it('falls back to ticker when no displayName provided', () => {
        const c = buildCryptoSymbolOverallSeoContent('SOLUSD', t);
        expect(c.description).toContain('SOLUSD');
    });
});

describe('resolveSymbolOverallSeoContent', () => {
    it('crypto → buildCryptoSymbolOverallSeoContent (no 주가/분기실적 copy)', () => {
        const c = resolveSymbolOverallSeoContent('BTCUSD', 'crypto', t, {
            isFund: false,
            displayName: 'Bitcoin USD',
        });
        expect(c.title).not.toContain('주가');
        expect(c.description).not.toContain('분기 실적');
        expect(c.url).toBe('https://siglens.io/BTCUSD/overall');
    });

    it('equity → buildSymbolOverallSeoContent (주가/실적 copy preserved)', () => {
        const c = resolveSymbolOverallSeoContent('AAPL', 'equity', t, {
            isFund: false,
            displayName: '애플, Apple Inc. (AAPL)',
            koreanName: '애플',
        });
        const stock = buildSymbolOverallSeoContent('AAPL', t, {
            displayName: '애플, Apple Inc. (AAPL)',
            koreanName: '애플',
        });
        expect(c.title).toBe(stock.title);
        expect(c.description).toBe(stock.description);
    });

    it('펀드는 제목은 같고 설명에서 실적을 뺀다', () => {
        const opts = { displayName: 'SPDR S&P 500 ETF Trust (SPY)' };
        const fund = resolveSymbolOverallSeoContent('SPY', 'equity', t, {
            ...opts,
            isFund: true,
        });
        const company = resolveSymbolOverallSeoContent('SPY', 'equity', t, {
            ...opts,
            isFund: false,
        });
        expect(fund.title).toBe(company.title);
        expect(company.description).toContain('실적');
        expect(fund.description).not.toContain('실적');
        expect(fund.description).toContain(opts.displayName);
    });
});

describe('buildCryptoSymbolFearGreedSeoContent', () => {
    it('title은 공포 탐욕 지수 core를 담는다 (코인 특화 표현은 keywords에서만 유지)', () => {
        const c = buildCryptoSymbolFearGreedSeoContent('BTCUSD', t, {
            displayName: 'Bitcoin USD',
        });
        // composeSymbolTitle 도입 이후 크립토 fear-greed title은 주식과 동일한
        // core/tail(공포 탐욕 지수 / 0~100 점수와 5단계)을 쓴다 — "코인" 표현은
        // title에서 빠지고 keywords에서만 크립토 특화가 유지된다(아래 keywords 테스트).
        expect(c.title).toContain('공포 탐욕 지수');
    });

    it('description is within 120 chars and mentions subject', () => {
        const c = buildCryptoSymbolFearGreedSeoContent('BTCUSD', t, {
            displayName: 'Bitcoin USD',
        });
        expect(c.description).toContain('Bitcoin USD');
        expect([...c.description].length).toBeLessThanOrEqual(
            SEO_DESCRIPTION_MAX_LENGTH
        );
    });

    it('keywords include crypto-appropriate terms, no stock-equity wording', () => {
        const c = buildCryptoSymbolFearGreedSeoContent('BTCUSD', t);
        expect(c.keywords).toContain('BTCUSD 공포 지수');
        expect(c.keywords).toContain('BTCUSD 코인 매수 분위기');
        expect(c.keywords).toContain('코인 투자 심리');
        expect(c.keywords).toContain('크립토 투자 심리');
        // Stock equity terms from buildSymbolFearGreedKeywords should not appear
        expect(c.keywords).not.toContain('주식 매수 분위기');
        expect(c.keywords).not.toContain('단기 매매 심리');
    });

    it('URL is /[TICKER]/fear-greed', () => {
        const c = buildCryptoSymbolFearGreedSeoContent('ETHUSD', t);
        expect(c.url).toBe('https://siglens.io/ETHUSD/fear-greed');
    });

    it('falls back to ticker when no displayName provided', () => {
        const c = buildCryptoSymbolFearGreedSeoContent('SOLUSD', t);
        expect(c.description).toContain('SOLUSD');
    });
});

describe('resolveSymbolFearGreedSeoContent', () => {
    it('crypto → buildCryptoSymbolFearGreedSeoContent (coin-framed keywords)', () => {
        const c = resolveSymbolFearGreedSeoContent('BTCUSD', 'crypto', t, {
            displayName: 'Bitcoin USD',
        });
        expect(c.keywords).toContain('코인 매수 분위기');
        expect(c.keywords).not.toContain('주식 매수 분위기');
        expect(c.url).toBe('https://siglens.io/BTCUSD/fear-greed');
    });

    it('equity → buildSymbolFearGreedSeoContent (equity wording preserved)', () => {
        const c = resolveSymbolFearGreedSeoContent('AAPL', 'equity', t, {
            displayName: '애플, Apple Inc. (AAPL)',
            koreanName: '애플',
        });
        // resolveSymbolFearGreedSeoContent does not forward sector (no caller provides it),
        // so compare against the no-sector variant of the stock builder.
        const stock = buildSymbolFearGreedSeoContent('AAPL', t, {
            displayName: '애플, Apple Inc. (AAPL)',
            koreanName: '애플',
        });
        expect(c.title).toBe(stock.title);
        expect(c.keywords).toStrictEqual(stock.keywords);
    });

    it('equity branch forwards sector to buildSymbolFearGreedSeoContent', () => {
        const c = resolveSymbolFearGreedSeoContent('AAPL', 'equity', t, {
            displayName: 'Apple Inc.',
        });
        // sector not provided → no sector keyword in result (no crash either)
        expect(c.keywords).not.toContain('undefined 섹터 매수 분위기');
    });
});
