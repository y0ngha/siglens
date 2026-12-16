import { describe, expect, it } from 'vitest';
import { FIXTURE_INDICES } from '@/entities/market-article/__tests__/fixtures/usCloseSnapshot';
import { toIndexCardData } from '../lib/toIndexCardData';

describe('toIndexCardData', () => {
    it('캐럿 없는 스냅샷 심볼을 공급자 심볼(^GSPC)과 영문 이름으로 잇는다', () => {
        const [spx] = FIXTURE_INDICES;
        if (spx === undefined) throw new Error('fixture');

        expect(toIndexCardData(spx)).toEqual({
            symbol: 'GSPC',
            fmpSymbol: '^GSPC',
            displayName: 'S&P 500',
            koreanName: '미국 대형주 500',
            price: 6071.1700000000001,
            changesPercentage: 0.0312000000000001,
        });
    });

    it('러셀 2000도 안다(대시보드 범위에 없어 글이 따로 더한 지수다)', () => {
        const rut = FIXTURE_INDICES.find(row => row.symbol === 'RUT');
        if (rut === undefined) throw new Error('fixture');

        expect(toIndexCardData(rut)).toMatchObject({
            fmpSymbol: '^RUT',
            displayName: 'Russell 2000',
        });
    });

    it('모르는 지수는 캐럿을 붙이고 저장된 한국어 이름을 쓴다', () => {
        expect(
            toIndexCardData({
                symbol: 'NDX',
                nameKo: '나스닥 100',
                price: 21000,
                changePct: 0.5,
                asOf: null,
            })
        ).toMatchObject({
            fmpSymbol: '^NDX',
            displayName: '나스닥 100',
            koreanName: '나스닥 100',
        });
    });

    it('간밤 미국 장의 반도체 지수는 캐럿을, ETF·종목은 캐럿 없는 심볼을 받는다(카드가 달러 기호를 붙인다)', () => {
        const row = (symbol: string) => ({
            symbol,
            nameKo: symbol,
            price: 1,
            changePct: 0,
            asOf: null,
        });

        expect(
            ['SOX', 'EWY', 'NVDA', 'MU'].map(
                symbol => toIndexCardData(row(symbol)).fmpSymbol
            )
        ).toEqual(['^SOX', 'EWY', 'NVDA', 'MU']);
    });
});
