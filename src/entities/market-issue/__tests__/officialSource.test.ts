import { hasOfficialSource, isOfficialPublisher } from '../lib/officialSource';

describe('isOfficialPublisher', () => {
    it.each([
        'SEC',
        'CFTC',
        'Federal Reserve',
        'U.S. Securities and Exchange Commission',
    ])('감독기관 %j는 공식 출처다', name => {
        expect(isOfficialPublisher(name)).toBe(true);
    });

    it.each([
        'Reuters',
        'Bloomberg Markets and Finance',
        'Seeking Alpha',
        'SEC Watch Blog',
        'NYSE',
        'Nasdaq',
        'Cboe',
        'CME Group',
    ])(
        '통신사·매체·재배포에도 쓰이는 거래소 이름·비슷한 이름 %j는 공식 출처가 아니다',
        name => {
            expect(isOfficialPublisher(name)).toBe(false);
        }
    );
});

describe('hasOfficialSource', () => {
    it('발행처 중 하나라도 공식이면 참이다', () => {
        expect(hasOfficialSource(['Reuters', 'SEC', 'CNBC'])).toBe(true);
    });

    it('공식 발행처가 없으면 거짓이다', () => {
        expect(hasOfficialSource(['Reuters', 'CNBC'])).toBe(false);
    });

    it('기사가 없으면 거짓이다', () => {
        expect(hasOfficialSource([])).toBe(false);
    });
});
