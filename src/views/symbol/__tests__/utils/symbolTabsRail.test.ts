import {
    railEntriesFor,
    railEntryOf,
    symbolTabKeys,
} from '@/views/symbol/utils/symbolTabsConfig';

/** 칸 → 구성원 키 목록(묶음 순서). */
function railShape(
    entries: ReturnType<typeof railEntriesFor>
): [string, string[]][] {
    return entries.map(entry => [entry.key, entry.tabs.map(tab => tab.key)]);
}

const US_STOCK = { symbol: 'NFLX', name: 'Netflix, Inc.' };
const US_ETF = { symbol: 'SPY', name: 'SPDR S&P 500 ETF Trust' };
const KR_STOCK = { symbol: '005930.KS', name: 'Samsung Electronics' };

describe('railEntriesFor', () => {
    it('미국 주식은 여섯 칸이고 기업·수급 칸이 구성원을 묶는다', () => {
        expect(
            railShape(
                railEntriesFor(symbolTabKeys('us-equity', US_STOCK, undefined))
            )
        ).toEqual([
            ['chart', ['chart']],
            ['overall', ['overall']],
            ['news', ['news']],
            ['fear-greed', ['fear-greed']],
            ['company', ['fundamental', 'financials']],
            ['flowGroup', ['flows', 'options', 'congress']],
        ]);
    });

    it('미국 ETF의 기업 칸은 펀더멘털 하나뿐이다(재무제표 없음)', () => {
        const company = railEntriesFor(
            symbolTabKeys('us-equity', US_ETF, undefined)
        ).find(entry => entry.key === 'company');
        expect(company?.tabs.map(tab => tab.key)).toEqual(['fundamental']);
    });

    it('한국 주식의 수급 칸은 투자자 수급 하나뿐이다(옵션·의회 거래 없음)', () => {
        expect(
            railShape(
                railEntriesFor(symbolTabKeys('kr-equity', KR_STOCK, undefined))
            )
        ).toEqual([
            ['chart', ['chart']],
            ['overall', ['overall']],
            ['news', ['news']],
            ['fear-greed', ['fear-greed']],
            ['company', ['fundamental', 'financials']],
            ['flowGroup', ['flows']],
        ]);
    });

    it('코인은 기업·수급 칸이 없다', () => {
        expect(
            railEntriesFor(symbolTabKeys('crypto', null, undefined)).map(
                entry => entry.key
            )
        ).toEqual(['chart', 'overall', 'news', 'fear-greed']);
    });

    it('내 위치(position)는 보이는 탭이어도 어느 칸에도 없다', () => {
        const keys = symbolTabKeys('us-equity', US_STOCK, undefined);
        expect(keys).toContain('position');
        expect(
            railEntriesFor(keys).flatMap(entry =>
                entry.tabs.map(tab => tab.key)
            )
        ).not.toContain('position');
    });

    it('칸의 목적지는 이 종목에서 보이는 첫 구성원이다', () => {
        // 펀더멘털이 없는 목록이면 기업 칸은 재무제표로 간다.
        const company = railEntriesFor(['chart', 'financials']).find(
            entry => entry.key === 'company'
        );
        expect(company?.target.key).toBe('financials');
        expect(company?.target.hrefBuilder('AAPL')).toBe('/AAPL/financials');

        const flows = railEntriesFor(['options', 'congress', 'flows']).find(
            entry => entry.key === 'flowGroup'
        );
        // 입력 순서가 아니라 묶음 순서다.
        expect(flows?.target.key).toBe('flows');
        expect(flows?.tabs.map(tab => tab.key)).toEqual([
            'flows',
            'options',
            'congress',
        ]);
    });
});

describe('railEntryOf', () => {
    const usKeys = symbolTabKeys('us-equity', US_STOCK, undefined);

    it('구성원 탭이면 그 탭이 든 칸을 돌려준다', () => {
        expect(railEntryOf(usKeys, 'congress')?.key).toBe('flowGroup');
        expect(railEntryOf(usKeys, 'financials')?.key).toBe('company');
    });

    it('어느 칸에도 없는 탭(position)이면 undefined다', () => {
        expect(railEntryOf(usKeys, 'position')).toBeUndefined();
    });

    it('이 종목에서 보이지 않는 탭이면 undefined다', () => {
        expect(
            railEntryOf(
                symbolTabKeys('kr-equity', KR_STOCK, undefined),
                'options'
            )
        ).toBeUndefined();
    });
});
