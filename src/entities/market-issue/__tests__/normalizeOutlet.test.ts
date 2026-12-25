import {
    displayOutletOfArticle,
    isNamedOutlet,
    normalizeOutlet,
    outletOfArticle,
} from '../lib/normalizeOutlet';

describe('normalizeOutlet', () => {
    it.each([
        ['CNBC', 'cnbc'],
        ['CNBC Television', 'cnbc'],
        ['CNBC International TV', 'cnbc'],
        ['Bloomberg Markets and Finance', 'bloomberg'],
        ['Bloomberg Technology', 'bloomberg'],
        ['MarketWatch', 'marketwatch'],
        ['Market Watch', 'marketwatch'],
        ['The Wall Street Journal', 'wsj'],
        ['WSJ', 'wsj'],
        ['Fox Business', 'fox'],
        ['Fox News', 'fox'],
        ['Yahoo Finance', 'yahoo'],
        ['Yahoo Finance Video', 'yahoo'],
        ['Reuters', 'reuters'],
        ['Reuters Business', 'reuters'],
        ['NYTimes', 'nyt'],
        ['The New York Times', 'nyt'],
        ['Associated Press', 'ap'],
        ['AP News', 'ap'],
        ['Seeking Alpha', 'seekingalpha'],
    ])('%j를 %j 한 매체로 합친다', (name, family) => {
        expect(normalizeOutlet(name)).toBe(family);
    });

    it('하위 브랜드 세 개는 한 매체로 세어진다', () => {
        const outlets = ['CNBC', 'CNBC Television', 'CNBC International TV'];

        expect(new Set(outlets.map(normalizeOutlet)).size).toBe(1);
    });

    it('표에 없는 매체는 소문자·공백 정리만 해서 따로 센다', () => {
        expect(normalizeOutlet('  Schwab   Network ')).toBe('schwab network');
        expect(normalizeOutlet('Schaeffers Research')).not.toBe(
            normalizeOutlet('Schwab Network')
        );
    });

    it('이름 가운데에 매체 이름이 들어 있는 다른 곳은 합치지 않는다', () => {
        expect(normalizeOutlet('Not Reuters Wire')).toBe('not reuters wire');
        expect(normalizeOutlet('Financial Reuters Digest')).not.toBe('reuters');
    });
});

describe('outletOfArticle', () => {
    it('FMP 기사는 source(매체 이름)를 그대로 쓴다', () => {
        expect(outletOfArticle('CNBC', 'https://www.cnbc.com/a')).toBe('CNBC');
    });

    it.each([
        ['https://www.hankyung.com/article/1', '한국경제'],
        ['https://news.hankyung.com/article/1', '한국경제'],
        ['https://www.mk.co.kr/news/stock/1', '매일경제'],
        ['https://www.yna.co.kr/view/AKR1', '연합뉴스'],
        ['https://www.yonhapnews.co.kr/view/AKR1', '연합뉴스'],
        ['https://biz.chosun.com/stock/1', '조선비즈'],
        ['https://www.chosun.com/economy/1', '조선일보'],
        ['https://www.hani.com/a', '한겨레'],
        ['https://www.etoday.co.kr/news/1', '이투데이'],
        ['https://www.newdaily.co.kr/site/1', '뉴데일리'],
        ['https://www.bizwatch.co.kr/article/1', '비즈워치'],
        ['https://www.kado.net/news/1', '강원도민일보'],
        ['https://www.vegannews.co.kr/news/1', '비건뉴스'],
        ['https://www.topstarnews.net/news/1', '톱스타뉴스'],
        ['https://news.einfomax.co.kr/news/1', '연합인포맥스'],
        ['https://www.nocutnews.co.kr/news/1', '노컷뉴스'],
        ['https://news.mtn.co.kr/news-detail/1', '머니투데이방송'],
        ['https://mbn.mk.co.kr/news/1', 'MBN'],
    ])('네이버 기사 %s는 한국어 매체 이름 %s로 센다', (url, name) => {
        expect(outletOfArticle('Naver News', url)).toBe(name);
    });

    it('표에 없는 한국 도메인은 등록 도메인 그대로다(co.kr 같은 두 단계 도메인 포함)', () => {
        expect(outletOfArticle('Naver News', 'https://m.example.co.kr/a')).toBe(
            'example.co.kr'
        );
        expect(outletOfArticle('Naver News', 'https://a.b.example.com/a')).toBe(
            'example.com'
        );
    });

    it('호스트가 두 레이블뿐이어도 그 둘이 등록 도메인이다', () => {
        expect(outletOfArticle('Naver News', 'https://example.com/a')).toBe(
            'example.com'
        );
    });

    it('2글자 국가 코드 앞이 기관 구분이 아니면 두 레이블만 남긴다', () => {
        expect(outletOfArticle('Naver News', 'https://www.example.kr/a')).toBe(
            'example.kr'
        );
    });

    it('기관 구분 앞이라도 국가 코드가 2글자가 아니면 두 레이블만 남긴다', () => {
        expect(outletOfArticle('Naver News', 'https://www.co.com/a')).toBe(
            'co.com'
        );
    });

    it('호스트 끝의 점은 레이블로 세지 않는다', () => {
        expect(
            outletOfArticle('Naver News', 'https://www.example.co.kr./a')
        ).toBe('example.co.kr');
    });

    it('한 묶음의 서로 다른 도메인은 서로 다른 매체로 세어진다', () => {
        const outlets = [
            'https://www.hankyung.com/1',
            'https://www.mk.co.kr/2',
            'https://www.yna.co.kr/3',
        ].map(url => normalizeOutlet(outletOfArticle('Naver News', url)));

        expect(new Set(outlets).size).toBe(3);
    });

    it('네이버 호스트(원문 주소가 없을 때의 대체 주소)는 매체가 아니라 source를 둔다', () => {
        expect(
            outletOfArticle(
                'Naver News',
                'https://n.news.naver.com/mnews/article/001/0001'
            )
        ).toBe('Naver News');
        expect(outletOfArticle('Naver News', 'https://naver.com/a')).toBe(
            'Naver News'
        );
    });

    it('IPv4 호스트는 매체가 아니라 source를 둔다', () => {
        expect(outletOfArticle('Naver News', 'http://203.0.113.7/a')).toBe(
            'Naver News'
        );
    });

    it('주소를 읽지 못하면 source를 둔다', () => {
        expect(outletOfArticle('Naver News', 'not a url')).toBe('Naver News');
        expect(outletOfArticle('Naver News', 'http://localhost/a')).toBe(
            'Naver News'
        );
    });
});

describe('displayOutletOfArticle', () => {
    it('네이버 시장 뉴스는 원문 도메인의 한국어 매체 이름을 보인다', () => {
        expect(
            displayOutletOfArticle('Naver News', 'https://www.mk.co.kr/news/1')
        ).toBe('매일경제');
    });

    it('도메인으로도 매체를 못 찾으면 영어 브랜드 대신 네이버 뉴스다', () => {
        expect(displayOutletOfArticle('Naver News', 'not a url')).toBe(
            '네이버 뉴스'
        );
        expect(
            displayOutletOfArticle('Naver News', 'https://news.naver.com/a/1')
        ).toBe('네이버 뉴스');
    });

    it('FMP 기사의 출처 이름은 그대로 둔다', () => {
        expect(displayOutletOfArticle('CNBC', 'https://cnbc.com/a')).toBe(
            'CNBC'
        );
    });
});

describe('isNamedOutlet', () => {
    it.each(['Reuters', '연합뉴스', 'MBN', 'Investing.com', 'Seeking Alpha'])(
        '%j는 매체 이름이다',
        name => {
            expect(isNamedOutlet(name)).toBe(true);
        }
    );

    it.each(['Naver News', '네이버 뉴스'])(
        '중개 플랫폼 표기 %j는 이름이 아니다',
        name => {
            expect(isNamedOutlet(name)).toBe(false);
        }
    );

    it.each(['press9.kr', '00news.co.kr', 'example-news.com'])(
        '도메인 그대로인 %j는 이름이 아니다',
        name => {
            expect(isNamedOutlet(name)).toBe(false);
        }
    );

    it.each(['', '   '])('빈 값 %j는 이름이 아니다', name => {
        expect(isNamedOutlet(name)).toBe(false);
    });
});
