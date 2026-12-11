import {
    issueMarketForCore,
    showsKoreaImplication,
} from '../lib/issueKoreaImplication';
import type { MarketIssueRecord } from '../model';

describe('issueMarketForCore', () => {
    it.each([
        ['kr', 'kr'],
        ['us', 'us'],
        ['jp', 'us'],
        ['', 'us'],
    ])('%s는 %s로 넘긴다', (market, expected) => {
        expect(issueMarketForCore({ market })).toBe(expected);
    });
});

describe('showsKoreaImplication', () => {
    const scope = (
        topic: MarketIssueRecord['topic'],
        market: string
    ): Pick<MarketIssueRecord, 'market' | 'topic'> => ({ topic, market });

    it('미국 시장 구조 이슈만 보인다', () => {
        expect(showsKoreaImplication(scope('market_structure', 'us'))).toBe(
            true
        );
        expect(showsKoreaImplication(scope('market_structure', 'jp'))).toBe(
            true
        );
    });

    it.each<[MarketIssueRecord['topic'], string]>([
        ['market_structure', 'kr'],
        ['macro_surprise', 'us'],
        ['war_conflict', 'us'],
        ['monetary_policy', 'us'],
        ['other', 'us'],
    ])('%s(%s)는 보이지 않는다', (topic, market) => {
        expect(showsKoreaImplication(scope(topic, market))).toBe(false);
    });
});
