import {
    koreanNewsNames,
    stockNewsQuery,
    titleMentions,
} from '../koreanNewsNames';

const mentions = (symbol: string, name: string, title: string): boolean =>
    titleMentions(title, koreanNewsNames(symbol, name));

describe('koreanNewsNames', () => {
    it('괄호 안의 이름으로 검색하고, 제목은 괄호 안팎 어느 쪽이든 받는다', () => {
        expect(koreanNewsNames('GOOGL', '알파벳(구글)').query).toBe('구글');
        expect(mentions('GOOGL', '알파벳(구글)', '구글, 새 모델 공개')).toBe(
            true
        );
        expect(mentions('GOOGL', '알파벳(구글)', '알파벳 주가 상승')).toBe(
            true
        );
        expect(mentions('GOOGL', '알파벳(구글)', '메타 주가 상승')).toBe(false);
    });

    it('띄어쓰기가 다른 제목도 받는다', () => {
        expect(mentions('RGTI', '리게티 컴퓨팅', '리게티컴퓨팅 급등')).toBe(
            true
        );
    });

    it('통용되는 별칭으로 나온 기사도 받는다', () => {
        expect(mentions('005930.KS', '삼성전자', '삼전 신고가')).toBe(true);
    });

    it.each([
        ['005935.KS', '삼성전자우', '삼성전자'],
        ['005387.KS', '현대차2우B', '현대차'],
    ])('우선주 %s는 보통주 이름으로 찾는다', (symbol, name, common) => {
        expect(koreanNewsNames(symbol, name).query).toBe(common);
        expect(mentions(symbol, name, `${common} 실적`)).toBe(true);
    });

    it('미국 주식은 이름에 "주가"를 붙여 검색한다', () => {
        expect(stockNewsQuery(koreanNewsNames('AAPL', '애플'))).toBe(
            '애플 주가'
        );
    });

    it('이름이 "우"로 끝나도 보통주면 그대로 둔다', () => {
        expect(koreanNewsNames('012340.KS', '가나우').query).toBe('가나우');
    });
});
