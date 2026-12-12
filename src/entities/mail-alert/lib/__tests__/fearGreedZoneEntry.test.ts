import type { FearGreedLabel, FearGreedReading } from '@y0ngha/siglens-core';
import { findFearGreedZoneEntryOn } from '../fearGreedZoneEntry';

const SCORE_OF: Record<FearGreedLabel, number> = {
    EXTREME_FEAR: 12,
    FEAR: 35,
    NEUTRAL: 50,
    GREED: 65,
    EXTREME_GREED: 88,
};

/** 날짜는 2026-01-01부터 하루씩, 라벨 목록으로 기록을 만든다. `null`은 워밍업 구간이다. */
function history(
    labels: readonly (FearGreedLabel | null)[]
): FearGreedReading[] {
    return labels.map((label, index) => ({
        date: `2026-01-${String(index + 1).padStart(2, '0')}`,
        score: label === null ? null : SCORE_OF[label],
        label,
    }));
}

describe('findFearGreedZoneEntryOn', () => {
    it('극단 구간 진입은 코어 규칙 그대로다', () => {
        expect(
            findFearGreedZoneEntryOn(
                history(['NEUTRAL', 'NEUTRAL', 'EXTREME_FEAR']),
                '2026-01-03'
            )
        ).toEqual({ zone: 'EXTREME_FEAR', date: '2026-01-03', score: 12 });
    });

    it('극단적 탐욕도 20거래일 안의 재진입은 연장이라, 라벨이 바뀌었어도 진입이 아니다', () => {
        expect(
            findFearGreedZoneEntryOn(
                history(['EXTREME_GREED', 'GREED', 'EXTREME_GREED']),
                '2026-01-03'
            )
        ).toBeNull();
    });

    it('극단 구간에 머무는 동안은 진입이 아니다', () => {
        expect(
            findFearGreedZoneEntryOn(
                history(['NEUTRAL', 'EXTREME_FEAR', 'EXTREME_FEAR']),
                '2026-01-03'
            )
        ).toBeNull();
    });

    it('극단 구간을 20거래일 안에 다시 들어서면 같은 구간의 연장이라 진입이 아니다', () => {
        expect(
            findFearGreedZoneEntryOn(
                history(['EXTREME_FEAR', 'FEAR', 'EXTREME_FEAR']),
                '2026-01-03'
            )
        ).toBeNull();
    });

    it.each(['FEAR', 'NEUTRAL', 'GREED'] as const)(
        '그 세션에 라벨이 바뀌어 %s 구간이 되면 진입이다',
        zone => {
            const before = zone === 'NEUTRAL' ? 'FEAR' : 'NEUTRAL';
            expect(
                findFearGreedZoneEntryOn(
                    history([before, before, zone]),
                    '2026-01-03'
                )
            ).toEqual({ zone, date: '2026-01-03', score: SCORE_OF[zone] });
        }
    );

    it('극단적 공포에서 공포로 한 칸 올라와도 공포 구간 진입이다', () => {
        expect(
            findFearGreedZoneEntryOn(
                history(['EXTREME_FEAR', 'EXTREME_FEAR', 'FEAR']),
                '2026-01-03'
            )
        ).toEqual({ zone: 'FEAR', date: '2026-01-03', score: 35 });
    });

    it('구간에 머무는 동안은 반복하지 않는다', () => {
        expect(
            findFearGreedZoneEntryOn(
                history(['NEUTRAL', 'GREED', 'GREED']),
                '2026-01-03'
            )
        ).toBeNull();
    });

    it('워밍업 뒤 첫 라벨은 직전 상태를 모르니 진입이 아니다', () => {
        expect(
            findFearGreedZoneEntryOn(
                history([null, null, 'GREED']),
                '2026-01-03'
            )
        ).toBeNull();
    });

    it('기록에 없는 날짜, 같은 날짜가 두 줄, 점수가 없는 줄은 null이다', () => {
        const base = history(['NEUTRAL', 'GREED']);
        expect(findFearGreedZoneEntryOn(base, '2026-02-01')).toBeNull();
        expect(
            findFearGreedZoneEntryOn([...base, ...base.slice(1)], '2026-01-02')
        ).toBeNull();
        expect(
            findFearGreedZoneEntryOn(
                [base[0], { ...base[1], score: null }],
                '2026-01-02'
            )
        ).toBeNull();
        expect(
            findFearGreedZoneEntryOn(
                [base[0], { ...base[1], score: Number.NaN }],
                '2026-01-02'
            )
        ).toBeNull();
        expect(findFearGreedZoneEntryOn([], '2026-01-02')).toBeNull();
    });
});
