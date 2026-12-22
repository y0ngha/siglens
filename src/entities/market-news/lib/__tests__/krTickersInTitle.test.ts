import { krTickersInTitle } from '../krTickersInTitle';

describe('krTickersInTitle', () => {
    it.each([
        ['삼성전자, SK하이닉스 동반 상승', ['005930.KS', '000660.KS']],
        ['에코프로비엠 실적 발표', ['247540.KQ']],
        ['기아가 신차를 공개했다', ['000270.KS']],
        ["'네이버' 새 서비스", ['035420.KS']],
    ])('이름이 나온 종목을 나온 순서로 찾는다: %s', (title, tickers) => {
        expect(krTickersInTitle(title)).toEqual(tickers);
    });

    it.each([
        '카카오뱅크 대출 금리 인하',
        '현대차증권 보고서',
        '기아타이거즈 우승',
        '네이버웹툰 실적 발표',
        '강풍에 나무가 쓰러져',
        'NEW YORK 증시 마감',
        '코스피 하락 마감',
        '',
    ])('다른 회사나 모르는 이름은 잇지 않는다: %s', title => {
        expect(krTickersInTitle(title)).toEqual([]);
    });

    it('겹치지 않게 세 종목까지만 붙인다', () => {
        expect(
            krTickersInTitle('삼성전자 삼성전자 네이버 카카오 셀트리온')
        ).toEqual(['005930.KS', '035420.KS', '035720.KS']);
    });

    it('이름 속 점은 글자 그대로 읽는다', () => {
        expect(krTickersInTitle('JYP Ent. 신인 공개')).toHaveLength(1);
        expect(krTickersInTitle('JYP EntX 신인 공개')).toEqual([]);
    });
});
