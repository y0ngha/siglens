import {
    receivesAny,
    restoreMarket,
    withMarket,
    withMarketZone,
    zonesOf,
    type ReadyFearGreedAlertState,
} from '../fearGreedAlertState';

const STATE: ReadyFearGreedAlertState = {
    status: 'ready',
    owner: 'member',
    maskedEmail: 'm***@example.com',
    zones: { us: ['FEAR'], kr: [] },
};

describe('fearGreedAlertState', () => {
    it('묻지 않은 시장은 받지 않는 것(빈 배열)이다', () => {
        expect(zonesOf(STATE, 'crypto')).toEqual([]);
        expect(zonesOf(STATE, 'us')).toEqual(['FEAR']);
    });

    it('시장을 켜면 극단 구간이 기본이고, 끄면 비고, 다른 시장은 그대로다', () => {
        const on = withMarket(STATE, 'kr', true);
        expect(on.zones).toEqual({
            us: ['FEAR'],
            kr: ['EXTREME_FEAR', 'EXTREME_GREED'],
        });
        expect(withMarket(on, 'us', false).zones.us).toEqual([]);
        expect(STATE.zones.kr).toEqual([]);
    });

    it('구간 하나를 더하거나 빼고, 순서는 구간 순서를 따른다', () => {
        const added = withMarketZone(STATE, 'us', 'EXTREME_FEAR', true);
        expect(added.zones.us).toEqual(['EXTREME_FEAR', 'FEAR']);
        expect(withMarketZone(added, 'us', 'FEAR', false).zones.us).toEqual([
            'EXTREME_FEAR',
        ]);
    });

    it('되돌리기는 그 시장만 이전 값으로 돌리고 다른 시장의 변경은 남긴다', () => {
        const changed = withMarket(withMarket(STATE, 'us', false), 'kr', true);
        expect(restoreMarket(changed, STATE, 'us').zones).toEqual({
            us: ['FEAR'],
            kr: ['EXTREME_FEAR', 'EXTREME_GREED'],
        });
    });

    it('물어본 시장 중 하나라도 받으면 참이다', () => {
        expect(receivesAny(STATE, ['us', 'kr'])).toBe(true);
        expect(receivesAny(STATE, ['kr', 'crypto'])).toBe(false);
    });
});
