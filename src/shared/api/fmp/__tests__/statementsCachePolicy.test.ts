import { describe, expect, it } from 'vitest';
import {
    isAwaitingNextStatement,
    statementsTtlSeconds,
} from '@/shared/api/fmp/statementsCachePolicy';
import {
    FMP_STATEMENTS_CACHE_TTL_SECONDS,
    FMP_STATEMENTS_SETTLED_CACHE_TTL_SECONDS,
    SECONDS_PER_DAY,
} from '@/shared/config/time';

// 2025 회계연도가 12월 31일에 끝난 회사 — 다음 연간 결산일은 2026-12-31이다.
const FY2025_END = '2025-12-31';

describe('isAwaitingNextStatement', () => {
    it('다음 결산일 전에는 기다리지 않는다', () => {
        expect(
            isAwaitingNextStatement(FY2025_END, 'annual', '2026-12-30')
        ).toBe(false);
    });

    it('다음 결산일 당일에는 아직 기다리지 않는다', () => {
        expect(
            isAwaitingNextStatement(FY2025_END, 'annual', '2026-12-31')
        ).toBe(false);
    });

    it('다음 결산일이 지나면 기다린다', () => {
        expect(
            isAwaitingNextStatement(FY2025_END, 'annual', '2027-01-01')
        ).toBe(true);
    });

    it('분기는 91일 뒤를 다음 결산일로 본다', () => {
        expect(
            isAwaitingNextStatement('2026-09-30', 'quarter', '2026-12-31')
        ).toBe(true);
    });

    it.each([null, ''])('결산일을 모르면(%j) 기다리지 않는다', latest => {
        expect(isAwaitingNextStatement(latest, 'annual', '2027-01-01')).toBe(
            false
        );
    });
});

describe('statementsTtlSeconds', () => {
    it('다음 결산일이 안 지났으면 실적일을 몰라도 길게 둔다', () => {
        expect(
            statementsTtlSeconds(FY2025_END, 'annual', null, '2026-12-31')
        ).toBe(FMP_STATEMENTS_SETTLED_CACHE_TTL_SECONDS);
    });

    it('결산일이 지났고 발표까지 2주 이상 남았으면 길게 둔다', () => {
        expect(
            statementsTtlSeconds(
                FY2025_END,
                'annual',
                '2027-02-03',
                '2027-01-05'
            )
        ).toBe(FMP_STATEMENTS_SETTLED_CACHE_TTL_SECONDS);
    });

    it('발표 7일 전을 넘기지 않게 줄인다', () => {
        expect(
            statementsTtlSeconds(
                FY2025_END,
                'annual',
                '2027-02-03',
                '2027-01-24'
            )
        ).toBe(3 * SECONDS_PER_DAY);
    });

    it('발표가 7일 안이면 하루만 둔다', () => {
        expect(
            statementsTtlSeconds(
                FY2025_END,
                'annual',
                '2027-02-03',
                '2027-01-30'
            )
        ).toBe(FMP_STATEMENTS_CACHE_TTL_SECONDS);
    });

    it('이미 발표했는데 FMP 표가 옛것이면(다음 실적일이 다음 분기) 하루만 둔다', () => {
        expect(
            statementsTtlSeconds(
                FY2025_END,
                'annual',
                '2027-04-29',
                '2027-02-05'
            )
        ).toBe(FMP_STATEMENTS_CACHE_TTL_SECONDS);
    });

    it('지난 실적일은 발표를 기다리는 중으로 보고 하루만 둔다', () => {
        expect(
            statementsTtlSeconds(
                FY2025_END,
                'annual',
                '2027-02-03',
                '2027-02-04'
            )
        ).toBe(FMP_STATEMENTS_CACHE_TTL_SECONDS);
    });

    it('기다리는 동안 실적일을 모르면 하루만 둔다', () => {
        expect(
            statementsTtlSeconds(FY2025_END, 'annual', null, '2027-01-05')
        ).toBe(FMP_STATEMENTS_CACHE_TTL_SECONDS);
    });

    it('시각이 붙은 실적일도 날짜로 읽는다', () => {
        expect(
            statementsTtlSeconds(
                FY2025_END,
                'annual',
                '2027-02-03T21:00:00Z',
                '2027-01-24'
            )
        ).toBe(3 * SECONDS_PER_DAY);
    });

    it('분기 재무제표도 다음 분기 결산일로 판정한다', () => {
        expect(
            statementsTtlSeconds('2026-09-30', 'quarter', null, '2026-12-29')
        ).toBe(FMP_STATEMENTS_SETTLED_CACHE_TTL_SECONDS);
    });

    it.each([null, '', 'N/A'])(
        '결산일을 모르면(%j) 하루만 둔다',
        latestPeriodEnd => {
            expect(
                statementsTtlSeconds(
                    latestPeriodEnd,
                    'annual',
                    '2027-02-03',
                    '2027-01-05'
                )
            ).toBe(FMP_STATEMENTS_CACHE_TTL_SECONDS);
        }
    );
});
