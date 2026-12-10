import { normalizeOutlet } from '../lib/normalizeOutlet';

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
