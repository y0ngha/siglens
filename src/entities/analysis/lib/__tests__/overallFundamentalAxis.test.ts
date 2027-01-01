import { describe, expect, it } from 'vitest';
import { overallFundamentalAxisOption } from '../overallFundamentalAxis';

describe('overallFundamentalAxisOption', () => {
    it.each(['etf', 'leveraged_etf', 'inverse_etf', 'etn'] as const)(
        '%s는 펀더멘털 축을 뺀다',
        kind => {
            expect(overallFundamentalAxisOption(kind, 'equity')).toEqual({
                skipFundamental: true,
            });
            // 자산군을 읽지 않는 엿보기도 같은 답이어야 쓰는 쪽과 키가 맞는다.
            expect(overallFundamentalAxisOption(kind, undefined)).toEqual({
                skipFundamental: true,
            });
        }
    );

    it.each([
        ['회사', 'stock', 'equity'],
        ['코인', 'crypto', 'crypto'],
        ['자산군을 모르는 코인', 'crypto', undefined],
        ['자산군이 코인인 펀드 종류', 'etf', 'crypto'],
        ['종류를 모르는 종목', undefined, 'equity'],
    ] as const)('%s는 옵션을 싣지 않는다', (_label, kind, assetClass) => {
        expect(
            Object.keys(overallFundamentalAxisOption(kind, assetClass))
        ).toEqual([]);
    });
});
