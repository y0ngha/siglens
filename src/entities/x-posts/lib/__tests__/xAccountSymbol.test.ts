import { describe, expect, it } from 'vitest';
import { CURATED_X_ACCOUNTS } from '../curatedXAccounts';
import { SHARE_CLASS_ALIASES, xAccountSymbol } from '../xAccountSymbol';

describe('xAccountSymbol', () => {
    it('대문자로 맞추고 앞뒤 공백을 뗀다', () => {
        expect(xAccountSymbol(' tsla ')).toBe('TSLA');
        expect(xAccountSymbol('005930.ks')).toBe('005930.KS');
    });

    it('검증된 하이픈 클래스 표기만 앱 표기로 바꾼다', () => {
        expect(xAccountSymbol('BRK-B')).toBe('BRK.B');
        expect(xAccountSymbol('brk-a')).toBe('BRK.A');
        expect(xAccountSymbol('BRK.B')).toBe('BRK.B');
        // 하이픈이 정식 표기인 티커는 그대로 둔다(별칭 표에 없다).
        expect(xAccountSymbol('PBR-A')).toBe('PBR-A');
    });

    it('같은 회사의 다른 클래스는 표의 키로 모은다', () => {
        expect(xAccountSymbol('GOOG')).toBe('GOOGL');
        expect(xAccountSymbol('GOOGL')).toBe('GOOGL');
        expect(xAccountSymbol('nws')).toBe('NWSA');
        expect(xAccountSymbol('NWSA')).toBe('NWSA');
        expect(xAccountSymbol('LEN.B')).toBe('LEN');
    });

    it('별칭은 모두 표에 있는 키를 가리키고, 출발 심볼은 표에 따로 없다', () => {
        const aliases = Object.entries(SHARE_CLASS_ALIASES);
        expect(aliases.length).toBeGreaterThan(0);
        for (const [from, to] of aliases) {
            expect(CURATED_X_ACCOUNTS[to], `${from} → ${to}`).toBeDefined();
            // 출발 심볼을 표에도 두면 한쪽만 고쳐진다.
            expect(CURATED_X_ACCOUNTS[from], from).toBeUndefined();
            // 별칭을 한 번 더 타지 않는다(사슬 없음).
            expect(SHARE_CLASS_ALIASES[to], to).toBeUndefined();
        }
    });

    it('한국 우선주는 표에 있는 보통주로 바꾼다', () => {
        expect(xAccountSymbol('005935.KS')).toBe('005930.KS');
        expect(xAccountSymbol('005385.KS')).toBe('005380.KS');
        expect(xAccountSymbol('005387.KS')).toBe('005380.KS');
        expect(xAccountSymbol('005930.KS')).toBe('005930.KS');
    });

    it('신형 우선주 끝자리(K·L·M)도 표에 있는 보통주로 바꾼다', () => {
        // 한화3우B → 한화.
        expect(xAccountSymbol('00088K.KS')).toBe('000880.KS');
        // 아래는 실제 상장 여부와 무관하게 규칙만 본다: 발행사(앞 다섯 자리)가 표의 삼성전자다.
        expect(xAccountSymbol('00593K.KS')).toBe('005930.KS');
        expect(xAccountSymbol('00593L.KS')).toBe('005930.KS');
        expect(xAccountSymbol('00593M.KS')).toBe('005930.KS');
    });

    it('끝자리가 0이 아니어도 우선주 끝자리가 아니면 바꾸지 않는다(보통주가 표에 있어도)', () => {
        expect(CURATED_X_ACCOUNTS['005930.KS']).toBeDefined();
        for (const last of ['1', '2', '3', '4', '6', '8', 'A', 'S', 'W'])
            expect(xAccountSymbol(`00593${last}.KS`)).toBe(`00593${last}.KS`);
    });

    it('보통주가 표에 없으면 우선주 심볼을 바꾸지 않는다', () => {
        // 실제로 없는 발행사 코드 — 표가 넓어져도 이 테스트의 전제가 바뀌지 않는다.
        expect(CURATED_X_ACCOUNTS['999990.KS']).toBeUndefined();
        expect(xAccountSymbol('999995.KS')).toBe('999995.KS');
        // 영문이 섞인 단축코드도 같은 규칙이다.
        expect(xAccountSymbol('99999K.KS')).toBe('99999K.KS');
    });

    it('거래소 접미사가 다르면 다른 심볼이다(보통주와 같은 시장의 우선주만 모은다)', () => {
        expect(xAccountSymbol('005935.KQ')).toBe('005935.KQ');
    });

    it('한국 종목 모양이 아닌 심볼은 끝자리 규칙을 타지 않는다', () => {
        expect(xAccountSymbol('BTCUSD')).toBe('BTCUSD');
        expect(xAccountSymbol('QQQ')).toBe('QQQ');
    });
});
