import type { InstrumentNotice } from '@y0ngha/siglens-core';
import { pickInstrumentNotice } from '@/entities/ticker/lib/instrumentNotice';

describe('pickInstrumentNotice', () => {
    it.each<
        [
            InstrumentNotice | null | undefined,
            InstrumentNotice | null | undefined,
            InstrumentNotice | null,
        ]
    >([
        // 결과에 값이 없으면 페이지의 값이다.
        [undefined, 'etf', 'etf'],
        [null, 'inverse_etf', 'inverse_etf'],
        [null, null, null],
        [undefined, undefined, null],
        // 결과의 값이 있으면 그 값이다.
        ['inverse_etf', 'etf', 'inverse_etf'],
        ['leveraged_etf', null, 'leveraged_etf'],
        ['leveraged_etf', 'inverse_etf', 'leveraged_etf'],
        ['etf', 'etf', 'etf'],
        ['etf', null, 'etf'],
        // 결과가 일반 펀드인데 페이지가 더 구체적으로 알면 페이지의 값이다.
        ['etf', 'inverse_etf', 'inverse_etf'],
        ['etf', 'leveraged_etf', 'leveraged_etf'],
    ])('결과 %s, 페이지 %s → %s', (fromResult, fromPage, expected) => {
        expect(pickInstrumentNotice(fromResult, fromPage)).toBe(expected);
    });
});
