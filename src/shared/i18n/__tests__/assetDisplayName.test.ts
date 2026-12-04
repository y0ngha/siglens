import {
    assetDisplayName,
    type AssetLabelLookup,
} from '@/shared/i18n/assetLabel';

const catalog: Readonly<Record<string, string>> = { AAPL: '애플' };
const assetLabel: AssetLabelLookup = (symbol, fallback) =>
    catalog[symbol] ?? fallback;

// 관심종목 행·정렬, 보유종목 행·위치 카드, 저장·삭제 안내가 모두 이 규칙 하나를 쓴다.
describe('assetDisplayName', () => {
    it('카탈로그 이름이 있으면 저장된 회사명보다 앞선다', () => {
        expect(
            assetDisplayName(
                { symbol: 'AAPL', companyName: 'Apple Inc.' },
                assetLabel
            )
        ).toBe('애플');
    });

    it('카탈로그에 없으면 저장된 회사명', () => {
        expect(
            assetDisplayName(
                { symbol: 'MSFT', companyName: 'Microsoft Corp.' },
                assetLabel
            )
        ).toBe('Microsoft Corp.');
    });

    it('회사명도 없으면 심볼', () => {
        expect(
            assetDisplayName({ symbol: 'ZZZQ', companyName: null }, assetLabel)
        ).toBe('ZZZQ');
    });
});
