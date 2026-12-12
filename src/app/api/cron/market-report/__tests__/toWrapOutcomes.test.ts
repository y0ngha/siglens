import { describe, expect, it } from 'vitest';
import type { EarningsOutcome } from '@/entities/market-calendar/model';
import { toWrapEarnings, toWrapRemarks } from '../toWrapOutcomes';

const outcome: EarningsOutcome = {
    symbol: 'ORCL',
    nameKo: '오라클',
    timing: 'amc',
    epsActual: 1.23,
    epsEstimated: 1.1,
    revenueActual: 12_300_000_000,
    revenueEstimated: 12_000_000_000,
    reaction: { session: 'after-hours', changePct: 3.2 },
};

describe('toWrapEarnings', () => {
    it('라벨과 한글 단위 문장 재료로 옮긴다', () => {
        expect(toWrapEarnings([outcome])).toEqual([
            {
                label: '오라클(ORCL)',
                detail: '장후 발표, 주당순이익 1.23달러(예상 1.10달러), 매출 123억 달러(예상 120억 달러), 시간외 +3.20%',
            },
        ]);
    });

    it('옛 스냅샷(undefined)·빈 배열·쓸 값 없는 행은 필드를 생략한다', () => {
        expect(toWrapEarnings(undefined)).toBeUndefined();
        expect(toWrapEarnings([])).toBeUndefined();
        expect(
            toWrapEarnings([
                {
                    ...outcome,
                    epsActual: null,
                    revenueActual: null,
                    reaction: null,
                },
            ])
        ).toBeUndefined();
    });
});

describe('toWrapRemarks', () => {
    it('발언을 그대로 옮기고 없으면 생략한다', () => {
        const remark = {
            speaker: '월러',
            role: '연준 인사',
            event: null,
            items: [{ summary: '요약', outlet: 'Reuters', sourceId: 'news-1' }],
        };

        expect(toWrapRemarks([remark])).toEqual([remark]);
        expect(toWrapRemarks(undefined)).toBeUndefined();
        expect(toWrapRemarks([])).toBeUndefined();
    });

    it('시계를 주면 발행 시각을 요약 앞에 붙이고, 시각이 없거나 깨졌으면 그대로 둔다', () => {
        const remark = (publishedAt: string | undefined) => ({
            speaker: '트럼프',
            role: '미국 대통령',
            event: null,
            items: [
                {
                    summary: '트럼프 대통령이 관세를 말했어요.',
                    outlet: 'KBS',
                    sourceId: 'news-1',
                    ...(publishedAt === undefined ? {} : { publishedAt }),
                },
            ],
        });
        const summaryOf = (
            publishedAt: string | undefined,
            clock: 'kst' | 'et' | undefined
        ) => toWrapRemarks([remark(publishedAt)], clock)?.[0].items[0].summary;

        // 금요일 16:40 KST(07:40Z)는 낮이다. 월요일 아침 글이 이를 간밤으로 쓰면 안 된다.
        expect(summaryOf('2026-12-11T07:40:00.000Z', 'kst')).toBe(
            '12월 11일 16시 보도: 트럼프 대통령이 관세를 말했어요.'
        );
        expect(summaryOf('2026-12-11T21:40:00.000Z', 'et')).toBe(
            '12월 11일 16시(미국 동부 시간) 보도: 트럼프 대통령이 관세를 말했어요.'
        );
        // KST 자정 직후(0시)는 `0시`다. 24시로 읽지 않는다.
        expect(summaryOf('2026-12-11T15:05:00.000Z', 'kst')).toBe(
            '12월 12일 0시 보도: 트럼프 대통령이 관세를 말했어요.'
        );
        expect(summaryOf(undefined, 'kst')).toBe(
            '트럼프 대통령이 관세를 말했어요.'
        );
        expect(summaryOf('not-a-date', 'kst')).toBe(
            '트럼프 대통령이 관세를 말했어요.'
        );
        // 마감 글은 시계를 주지 않아 그대로다.
        expect(summaryOf('2026-12-11T07:40:00.000Z', undefined)).toBe(
            '트럼프 대통령이 관세를 말했어요.'
        );
    });
});
