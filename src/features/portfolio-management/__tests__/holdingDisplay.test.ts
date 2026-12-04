import { formatHoldingPrice, holdingDisplayName } from '../lib/holdingDisplay';

describe('formatHoldingPrice', () => {
    it('미국 종목은 통화 기호와 센트 두 자리를 붙인다(ko는 US$)', () => {
        expect(formatHoldingPrice('95.50000000', 'NFLX', 'ko')).toBe(
            'US$95.50'
        );
        expect(formatHoldingPrice('95.5', 'NFLX', 'en')).toBe('$95.50');
    });

    it('한국 종목은 원화 기호와 자릿수 쉼표를 붙이고 $를 쓰지 않는다', () => {
        expect(formatHoldingPrice('71000.00000000', '005930.KS', 'ko')).toBe(
            '₩71,000'
        );
    });

    it('달러 정수 평단도 센트 두 자리를 채운다', () => {
        expect(formatHoldingPrice('150', 'AAPL', 'ko')).toBe('US$150.00');
        expect(formatHoldingPrice('150.00000000', 'AAPL', 'ko')).toBe(
            'US$150.00'
        );
    });

    it('원화 정수 평단은 소수점을 붙이지 않는다', () => {
        expect(formatHoldingPrice('71000', '005930.KS', 'ko')).toBe('₩71,000');
    });

    it.each([
        ['ja', '$95.50', '₩71,000'],
        ['zh', 'US$95.50', '₩71,000'],
    ] as const)(
        '%s 로케일도 그 로케일의 통화 기호를 쓴다',
        (locale, usd, krw) => {
            expect(formatHoldingPrice('95.5', 'NFLX', locale)).toBe(usd);
            expect(formatHoldingPrice('71000', '005930.KS', locale)).toBe(krw);
        }
    );

    it('1센트 미만 평단을 반올림하지 않는다(숫자로 바꾸지 않는다)', () => {
        expect(formatHoldingPrice('0.00012345', 'PEPEUSD', 'ko')).toBe(
            'US$0.00012345'
        );
    });

    it('큰 달러 금액에도 자릿수 쉼표를 넣는다', () => {
        expect(formatHoldingPrice('1234567.5', 'BRK-A', 'ko')).toBe(
            'US$1,234,567.50'
        );
    });
});

describe('holdingDisplayName', () => {
    const lookup = (symbol: string, fallback: string) =>
        symbol === 'NFLX' ? '넷플릭스' : fallback;

    it('카탈로그 이름을 먼저 쓴다', () => {
        expect(
            holdingDisplayName(
                { symbol: 'NFLX', companyName: 'Netflix Inc.' },
                lookup
            )
        ).toBe('넷플릭스');
    });

    it('카탈로그에 없으면 저장된 회사명, 그것도 없으면 심볼이다', () => {
        expect(
            holdingDisplayName(
                { symbol: 'ZZZ', companyName: 'Zed Corp.' },
                lookup
            )
        ).toBe('Zed Corp.');
        expect(
            holdingDisplayName({ symbol: 'ZZZ', companyName: null }, lookup)
        ).toBe('ZZZ');
    });
});
