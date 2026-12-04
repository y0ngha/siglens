import {
    parseReportSymbolInput,
    parseReportSymbolModeInput,
} from '@/entities/email-report/lib/parseReportSymbolInput';

describe('parseReportSymbolInput', () => {
    it('공백을 제거하고 대문자로 정규화한다', () => {
        expect(parseReportSymbolInput({ symbol: ' aapl ' })).toEqual({
            ok: true,
            symbol: 'AAPL',
        });
    });

    it.each([
        ['null', null],
        ['객체가 아님', 'AAPL'],
        ['symbol 누락', {}],
        ['symbol이 숫자', { symbol: 1 }],
        ['빈 문자열', { symbol: '  ' }],
        ['허용되지 않는 형상', { symbol: 'A B/C;' }],
    ])('잘못된 입력(%s)은 ok:false', (_, input) => {
        expect(parseReportSymbolInput(input)).toEqual({ ok: false });
    });
});

describe('parseReportSymbolModeInput', () => {
    it.each(['detail', 'summary'] as const)(
        '심볼을 정규화하고 보기(%s)를 그대로 돌려준다',
        mode => {
            expect(
                parseReportSymbolModeInput({ symbol: ' nvda ', mode })
            ).toEqual({ ok: true, symbol: 'NVDA', mode });
        }
    );

    it.each([
        ['보기 누락', { symbol: 'NVDA' }],
        ['모르는 보기', { symbol: 'NVDA', mode: 'full' }],
        ['보기가 문자열이 아님', { symbol: 'NVDA', mode: true }],
        ['심볼이 틀림', { symbol: 'A B/C;', mode: 'detail' }],
        ['null', null],
    ])('잘못된 입력(%s)은 ok:false', (_, input) => {
        expect(parseReportSymbolModeInput(input)).toEqual({ ok: false });
    });
});
