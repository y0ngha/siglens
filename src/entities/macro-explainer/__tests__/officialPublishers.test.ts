import {
    OFFICIAL_PUBLISHERS,
    resolveOfficialPublisher,
} from '../lib/officialPublishers';

describe('resolveOfficialPublisher', () => {
    it.each([
        ['https://www.federalreserve.gov/monetarypolicy/fomc.htm', 'fed'],
        ['https://www.bls.gov/cpi/', 'bls'],
        ['https://www.bea.gov/data/gdp', 'bea'],
        ['https://home.treasury.gov/policy-issues/x', 'treasury'],
        ['https://www.sec.gov/rules', 'sec'],
        ['https://www.cftc.gov/MarketReports', 'cftc'],
        ['https://www.bok.or.kr/portal/main/main.do', 'bok'],
        ['https://www.fsc.go.kr/no010101', 'fsc'],
        ['https://data.krx.co.kr/contents/MMC', 'krx'],
        ['https://bls.gov/cpi/', 'bls'],
        ['https://www.census.gov/retail/index.html', 'census'],
        ['https://www.dol.gov/newsroom/economicdata', 'dol'],
        ['https://oui.doleta.gov/unemploy/claims.asp', 'dol'],
        ['https://www.eia.gov/petroleum/supply/weekly/', 'eia'],
        ['https://www.treasurydirect.gov/auctions/', 'treasurydirect'],
        ['https://fred.stlouisfed.org/series/T10YIE', 'stlouisfed'],
        [
            'https://www.newyorkfed.org/markets/reference-rates/effr',
            'newyorkfed',
        ],
        ['https://www.philadelphiafed.org/surveys-and-data', 'philadelphiafed'],
        [
            'https://www.atlantafed.org/research-and-data/data/gdpnow',
            'atlantafed',
        ],
        ['https://www.kansascityfed.org/research/', 'kansascityfed'],
        ['https://www.cboe.com/tradable-products/vix', 'cboe'],
        [
            'https://www.index.go.kr/unity/potal/main/EachDtlPageDetail.do?idx_cd=1060',
            'indexgo',
        ],
    ])('%s 는 %s 발행처다', (url, id) => {
        expect(resolveOfficialPublisher(url)?.id).toBe(id);
    });

    it.each([
        ['허용 호스트를 접미로만 닮은 주소', 'https://evilbls.gov/cpi/'],
        ['허용 호스트를 접두로 가진 다른 도메인', 'https://bls.gov.evil.com/'],
        ['허용 호스트가 경로에만 있는 주소', 'https://evil.com/bls.gov/'],
        [
            '허용 호스트가 쿼리에만 있는 주소',
            'https://evil.com/?u=https://bls.gov/',
        ],
        ['http(비보안)', 'http://www.bls.gov/cpi/'],
        ['사용자 정보로 호스트를 가린 주소', 'https://www.bls.gov@evil.com/'],
        ['비표준 포트', 'https://www.bls.gov:8443/cpi/'],
        ['끝에 점이 붙은 호스트', 'https://www.bls.gov./cpi/'],
        ['통신사', 'https://www.reuters.com/markets/'],
        ['URL이 아닌 값', 'not a url'],
        ['빈 문자열', ''],
        ['javascript 스킴', 'javascript:alert(1)'],
    ])('%s 는 거부한다', (_label, url) => {
        expect(resolveOfficialPublisher(url)).toBeNull();
    });

    it('목록의 모든 호스트는 소문자이고 점이 있다', () => {
        for (const publisher of OFFICIAL_PUBLISHERS)
            for (const host of publisher.hosts) {
                expect(host).toBe(host.toLowerCase());
                expect(host).toContain('.');
            }
    });

    it('허용 목록이 정한 발행처를 모두 담는다', () => {
        expect(OFFICIAL_PUBLISHERS.map(p => p.id).toSorted()).toEqual(
            [
                'atlantafed',
                'bea',
                'bls',
                'bok',
                'cboe',
                'census',
                'cftc',
                'dol',
                'eia',
                'fed',
                'fsc',
                'indexgo',
                'kansascityfed',
                'krx',
                'newyorkfed',
                'philadelphiafed',
                'sec',
                'stlouisfed',
                'treasury',
                'treasurydirect',
            ].toSorted()
        );
    });
});
