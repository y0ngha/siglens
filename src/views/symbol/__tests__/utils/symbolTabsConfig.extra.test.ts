import { describe, it, expect } from 'vitest';
import {
    SYMBOL_SUB_TAB_KEYS,
    TABS,
    assetCategoryOf,
    subTabOfSegment,
    symbolTabKeys,
    tabsFor,
} from '@/views/symbol/utils/symbolTabsConfig';

describe('tabsFor', () => {
    it('returns all tabs for us-equity', () => {
        expect(tabsFor('us-equity', 'stock').map(t => t.key)).toEqual(
            TABS.map(t => t.key)
        );
    });

    it('ETF와 지수는 회사 전용인 재무제표 탭을 뺀다', () => {
        const stockKeys = tabsFor('us-equity', 'stock').map(t => t.key);
        for (const category of ['etf', 'index'] as const) {
            const keys = tabsFor('us-equity', category).map(t => t.key);
            expect(keys).not.toContain('financials');
            expect(keys).toEqual(stockKeys.filter(k => k !== 'financials'));
        }
    });

    it('returns only crypto-applicable tabs for crypto', () => {
        expect(tabsFor('crypto', 'stock').map(t => t.key)).toEqual([
            'chart',
            'overall',
            'news',
            'fear-greed',
            'position',
        ]);
    });
});

describe('assetCategoryOf', () => {
    it('자산 정보가 없으면 주식으로 본다', () => {
        expect(assetCategoryOf(null, undefined)).toBe('stock');
        expect(assetCategoryOf(undefined, undefined)).toBe('stock');
    });

    /**
     * 탭을 숨기는 판정이라 이름 휴리스틱을 쓰지 않는다. 이름만 ETF·지수·펀드처럼 보이는 회사는 재무제표 탭을 지킨다.
     */
    it.each([
        ['ACET', 'ACE TECHNOLOGIES CORP'],
        ['ZZIX', 'Zeta Global Index'],
        ['ZZFD', 'Acme Growth Fund'],
        ['ZZET', 'Some Sector ETF'],
    ])(
        '이름만 닮은 %s(%s)는 주식으로 보고 재무제표 탭을 남긴다',
        (symbol, name) => {
            expect(assetCategoryOf({ symbol, name }, undefined)).toBe('stock');
            expect(
                symbolTabKeys('us-equity', { symbol, name }, undefined)
            ).toContain('financials');
        }
    );

    it('ETF 목록·지수 접두사·주식을 가른다', () => {
        expect(
            assetCategoryOf(
                { symbol: 'SPY', name: 'SPDR S&P 500 ETF Trust' },
                undefined
            )
        ).toBe('etf');
        expect(
            assetCategoryOf(
                {
                    symbol: 'SPX',
                    name: 'S&P 500',
                    fmpSymbol: '^SPX',
                },
                undefined
            )
        ).toBe('index');
        expect(
            assetCategoryOf(
                { symbol: 'NFLX', name: 'Netflix, Inc.' },
                undefined
            )
        ).toBe('stock');
    });
});

describe('symbolTabKeys', () => {
    it('레일과 같은 탭 키를 돌려준다: ETF는 재무제표가 빠지고 주식은 그대로다', () => {
        expect(
            symbolTabKeys(
                'us-equity',
                {
                    symbol: 'SPY',
                    name: 'SPDR S&P 500 ETF Trust',
                },
                undefined
            )
        ).not.toContain('financials');
        expect(
            symbolTabKeys(
                'us-equity',
                {
                    symbol: 'NFLX',
                    name: 'Netflix, Inc.',
                },
                undefined
            )
        ).toContain('financials');
        expect(symbolTabKeys('us-equity', null, undefined)).toContain(
            'financials'
        );
    });
});

describe('subTabOfSegment', () => {
    it('차트 세그먼트(null)는 하위 탭이 아니다', () => {
        expect(subTabOfSegment(null)).toBeNull();
    });

    it('하위 탭 세그먼트는 그 키를 돌려준다', () => {
        expect(subTabOfSegment('fear-greed')).toBe('fear-greed');
    });

    it('알 수 없는 세그먼트와 차트 키 문자열은 null이다', () => {
        expect(subTabOfSegment('unknown')).toBeNull();
        expect(subTabOfSegment('chart')).toBeNull();
    });

    it('SYMBOL_SUB_TAB_KEYS의 모든 키를 하위 탭으로 인정한다', () => {
        expect(SYMBOL_SUB_TAB_KEYS.map(subTabOfSegment)).toEqual([
            ...SYMBOL_SUB_TAB_KEYS,
        ]);
    });
});

describe('상품 종류로 가르는 탭', () => {
    const KR_FUND = { symbol: '100000.KS', name: 'KODEX 200' };

    it.each(['etf', 'leveraged_etf', 'inverse_etf', 'etn'] as const)(
        '%s면 목록에 없는 종목도 재무제표 탭을 빼고, 한국 상장이면 데이터가 없는 펀드 탭도 뺀다',
        kind => {
            expect(assetCategoryOf(KR_FUND, kind)).toBe('etf');
            expect(symbolTabKeys('kr-equity', KR_FUND, kind)).toEqual(
                symbolTabKeys('kr-equity', KR_FUND, 'stock').filter(
                    key => key !== 'financials' && key !== 'fundamental'
                )
            );

            const US_FUND = { symbol: 'ZZTP', name: 'Sample Fund' };
            expect(symbolTabKeys('us-equity', US_FUND, kind)).toEqual(
                symbolTabKeys('us-equity', US_FUND, 'stock').filter(
                    key => key !== 'financials'
                )
            );
        }
    );

    it('주식이거나 종류를 모르면 재무제표 탭과 펀더멘털 탭을 둔다', () => {
        expect(symbolTabKeys('kr-equity', KR_FUND, 'stock')).toContain(
            'fundamental'
        );
        expect(symbolTabKeys('kr-equity', KR_FUND, 'stock')).toContain(
            'financials'
        );
        expect(symbolTabKeys('kr-equity', KR_FUND, undefined)).toContain(
            'financials'
        );
    });

    it('지수 접두사는 상품 종류보다 먼저다', () => {
        expect(
            assetCategoryOf(
                { symbol: 'GSPC', name: 'S&P 500', fmpSymbol: '^GSPC' },
                'etf'
            )
        ).toBe('index');
    });
});
