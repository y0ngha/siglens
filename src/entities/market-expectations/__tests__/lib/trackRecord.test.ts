import { describe, expect, it } from 'vitest';
import {
    buildTrackRecord,
    isBigReaction,
} from '@/entities/market-expectations/lib/trackRecord';

describe('isBigReaction', () => {
    it('반응을 재지 못했으면 null이다(작았던 것과 다르다)', () => {
        expect(isBigReaction(null)).toBeNull();
        expect(
            isBigReaction({ BTCUSD: { change: 5, unit: 'pct' } })
        ).toBeNull();
    });

    it('지수는 1%, 금리는 10bp 이상이면 크다', () => {
        expect(isBigReaction({ '^GSPC': { change: -1, unit: 'pct' } })).toBe(
            true
        );
        expect(isBigReaction({ '^GSPC': { change: 0.9, unit: 'pct' } })).toBe(
            false
        );
        expect(isBigReaction({ '^TNX': { change: 10, unit: 'bp' } })).toBe(
            true
        );
        expect(isBigReaction({ '^TNX': { change: 9, unit: 'bp' } })).toBe(
            false
        );
    });

    it('하나라도 크면 크다', () => {
        expect(
            isBigReaction({
                '^GSPC': { change: 0.1, unit: 'pct' },
                '^IXIC': { change: 1.4, unit: 'pct' },
            })
        ).toBe(true);
    });
});

describe('buildTrackRecord', () => {
    it('구간 안 발표와 밖 발표를 세고, 밖 발표 중 반응이 컸던 것을 센다', () => {
        const record = buildTrackRecord([
            { hitBucket: true, indexReaction: null },
            { hitBucket: true, indexReaction: null },
            {
                hitBucket: false,
                indexReaction: { '^GSPC': { change: 1.5, unit: 'pct' } },
            },
            {
                hitBucket: false,
                indexReaction: { '^GSPC': { change: 0.2, unit: 'pct' } },
            },
            { hitBucket: false, indexReaction: null },
            { hitBucket: null, indexReaction: null },
        ]);

        expect(record).toEqual({
            total: 5,
            withinExpected: 2,
            outside: 3,
            outsideReactionMeasured: 2,
            outsideWithBigReaction: 1,
        });
    });

    it('잰 기록이 없으면 null이라 접힌 칸을 그리지 않는다', () => {
        expect(buildTrackRecord([])).toBeNull();
        expect(
            buildTrackRecord([{ hitBucket: null, indexReaction: null }])
        ).toBeNull();
    });
});
