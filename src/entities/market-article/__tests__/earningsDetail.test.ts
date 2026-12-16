import { describe, expect, it } from 'vitest';
import type { EarningsOutcome } from '@/entities/market-calendar/model';
import { earningsDetail, earningsLabel } from '../lib/earningsDetail';

const base: EarningsOutcome = {
    symbol: 'ORCL',
    nameKo: '오라클',
    timing: 'amc',
    epsActual: 1.23,
    epsEstimated: 1.1,
    revenueActual: 12_300_000_000,
    revenueEstimated: 12_000_000_000,
    reaction: { session: 'after-hours', changePct: 3.2 },
};

describe('earningsDetail', () => {
    it('주당순이익·매출을 한글 단위와 예상치로, 반응을 세션 이름과 부호로 쓴다', () => {
        expect(earningsDetail(base)).toBe(
            '장후 발표, 주당순이익 1.23달러(예상 1.10달러), 매출 123억 달러(예상 120억 달러), 시간외 +3.20%'
        );
    });

    it('전 거래일 장후 발표는 그 사실을 시점 자리에 쓴다', () => {
        expect(
            earningsDetail({
                ...base,
                reportedPriorDay: true,
                reaction: { session: 'regular', changePct: -4.2 },
            })
        ).toBe(
            '전 거래일 장후 발표, 주당순이익 1.23달러(예상 1.10달러), 매출 123억 달러(예상 120억 달러), 정규장 -4.20%'
        );
    });

    it('조 단위와 음수 반응, 정규장·프리마켓 이름', () => {
        expect(
            earningsDetail({
                ...base,
                revenueActual: 2_692_700_000_000,
                revenueEstimated: null,
                reaction: { session: 'regular', changePct: -1.5 },
            })
        ).toBe(
            '장후 발표, 주당순이익 1.23달러(예상 1.10달러), 매출 2조 6,927억 달러, 정규장 -1.50%'
        );
        expect(
            earningsDetail({
                ...base,
                reaction: { session: 'pre-market', changePct: 0 },
            })
        ).toContain('프리마켓 0.00%');
    });

    it('값이 없는 부분은 빼고, 하나도 없으면 null이다', () => {
        expect(
            earningsDetail({
                ...base,
                epsActual: null,
                revenueActual: null,
                reaction: null,
            })
        ).toBeNull();
        expect(
            earningsDetail({ ...base, revenueActual: null, reaction: null })
        ).toBe('장후 발표, 주당순이익 1.23달러(예상 1.10달러)');
    });

    it('발표 시점을 모르면 라벨 없이 실적과 반응만 쓰고, 정규장과 시간외 반응을 함께 쓴다', () => {
        expect(
            earningsDetail({
                ...base,
                timing: null,
                revenueActual: null,
                reaction: { session: 'regular', changePct: 0.5 },
                afterHoursReaction: { session: 'after-hours', changePct: -4.1 },
            })
        ).toBe(
            '주당순이익 1.23달러(예상 1.10달러), 정규장 +0.50%, 시간외 -4.10%'
        );
    });

    it('발표 시점 라벨만으로는 쓸 값이 아니다', () => {
        expect(
            earningsDetail({
                ...base,
                timing: 'bmo',
                epsActual: null,
                revenueActual: null,
                reaction: null,
            })
        ).toBeNull();
    });

    it('라벨은 이름(심볼)이다', () => {
        expect(earningsLabel(base)).toBe('오라클(ORCL)');
    });
});
