import { describe, expect, it } from 'vitest';
import {
    MACRO_FMP_INSTRUMENTS,
    MACRO_INSTRUMENTS,
    MACRO_YAHOO_INSTRUMENTS,
    macroChangeUnit,
} from '../macroPulse';

describe('macroPulse 설정', () => {
    it('FMP와 Yahoo 목록은 겹치지 않고 합쳐서 전체 목록이 된다', () => {
        const overlap = MACRO_FMP_INSTRUMENTS.filter(i =>
            (MACRO_YAHOO_INSTRUMENTS as readonly string[]).includes(i)
        );
        expect(overlap).toEqual([]);
        expect(new Set(MACRO_INSTRUMENTS).size).toBe(
            MACRO_FMP_INSTRUMENTS.length + MACRO_YAHOO_INSTRUMENTS.length
        );
    });

    it('금리 두 개만 bp이고 나머지는 %이다', () => {
        const bp = MACRO_INSTRUMENTS.filter(i => macroChangeUnit(i) === 'bp');
        expect(bp).toEqual(['^TNX', '2YY=F']);
    });
});
