import { describe, expect, it } from 'vitest';
import { classifyAsset, classifyAssetStrict } from '../assetClassification';

describe('classifyAssetStrict', () => {
    it('ETF 목록에 있는 티커는 etf, 지수 접두사는 index다', () => {
        expect(classifyAssetStrict('SPY')).toBe('etf');
        expect(classifyAssetStrict('qqq')).toBe('etf');
        expect(classifyAssetStrict('SPX', '^SPX')).toBe('index');
    });

    /**
     * 이름 휴리스틱은 탭을 숨기는 판정에 쓰지 않는다. `classifyAsset`은 이름 끝 토큰으로 펀드를 잡지만(JSON-LD용),
     * 엄격 판정은 목록 밖이면 주식이다.
     */
    it.each([
        ['ZZIX', 'Zeta Global Index'],
        ['ZZFD', 'Acme Growth Fund'],
        ['ACET', 'ACE TECHNOLOGIES CORP'],
    ])('이름만 닮은 %s는 주식이다', (symbol, name) => {
        expect(classifyAssetStrict(symbol)).toBe('stock');
        // 대조: 느슨한 판정은 이름 끝 토큰으로 ETF라고 본다(ACE는 한국 접미사가 아니라 해당 없음).
        if (name.endsWith('Index') || name.endsWith('Fund')) {
            expect(classifyAsset(symbol, undefined, name)).toBe('etf');
        }
    });
});
