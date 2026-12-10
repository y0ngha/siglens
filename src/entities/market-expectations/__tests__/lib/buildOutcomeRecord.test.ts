import { describe, expect, it } from 'vitest';
import { buildOutcomeRecord } from '@/entities/market-expectations/lib/buildOutcomeRecord';
import type { MatchedCalendarEvent } from '@/entities/market-expectations/lib/calendarEventMatch';
import type {
    ExpectationSnapshotRow,
    IndexReactionEntry,
} from '@/entities/market-expectations/model';

const CANDIDATE: ExpectationSnapshotRow = {
    asOfDate: '2026-12-10',
    family: 'macro_print',
    subject: 'cpi-yoy:2026-11',
    market: 'us',
    source: 'kalshi',
    sourceKind: 'prediction_market',
    outcomes: [
        {
            key: 'lt:3',
            label: null,
            bounds: { lower: null, upper: 3 },
            prob: 0.2,
        },
        {
            key: 'b:3-3.1',
            label: null,
            bounds: { lower: 3, upper: 3.1 },
            prob: 0.5,
        },
        {
            key: 'gt:3.1',
            label: null,
            bounds: { lower: 3.1, upper: null },
            prob: 0.3,
        },
    ],
    scalar: null,
    liquidity: { volume24hUsd: 9_000, openInterest: 40_000, spread: 0.02 },
    quality: 'ok',
    question: 'CPI YoY',
    resolvesAt: new Date('2026-12-15T13:30:00Z'),
    sourceRef: 'KXCPIYOY-26NOV',
    capturedAt: new Date('2026-12-10T22:05:00Z'),
};

const matched = (actual: number, unit = '%'): MatchedCalendarEvent => ({
    event: {
        dateEt: '2026-12-15 13:30:00',
        event: 'CPI YoY',
        actual,
        unit,
    },
    at: new Date('2026-12-15T13:30:00Z'),
});

const REACTION: Record<string, IndexReactionEntry> = {
    '^GSPC': { change: -0.4, unit: 'pct' },
};

describe('buildOutcomeRecord', () => {
    it('발표값·단위·시각과 당시 분포를 싣는다', () => {
        const record = buildOutcomeRecord(CANDIDATE, matched(3.05), REACTION);

        expect(record).toMatchObject({
            subject: 'cpi-yoy:2026-11',
            resolvedAt: new Date('2026-12-15T13:30:00Z'),
            actual: 3.05,
            unit: '%',
            indexReaction: REACTION,
            expected: {
                source: 'kalshi',
                asOfDate: '2026-12-10',
                outcomes: CANDIDATE.outcomes,
            },
        });
    });

    it('가장 높은 구간에 들어가면 적중이다', () => {
        expect(
            buildOutcomeRecord(CANDIDATE, matched(3.05), null).hitBucket
        ).toBe(true);
    });

    it('다른 구간이면 빗나감이다', () => {
        expect(
            buildOutcomeRecord(CANDIDATE, matched(3.4), null).hitBucket
        ).toBe(false);
    });

    it('발표 단위가 %가 아니면 적중을 판정하지 않는다', () => {
        expect(
            buildOutcomeRecord(CANDIDATE, matched(3.05, 'K'), null).hitBucket
        ).toBeNull();
    });

    it('구간 단위가 %가 아닌 시리즈(고용)는 적중을 판정하지 않는다', () => {
        const payrolls: ExpectationSnapshotRow = {
            ...CANDIDATE,
            subject: 'payrolls:2026-11',
        };

        expect(
            buildOutcomeRecord(payrolls, matched(150), null).hitBucket
        ).toBeNull();
    });

    it('분포가 없으면 expected와 hitBucket이 null이다', () => {
        const record = buildOutcomeRecord(
            { ...CANDIDATE, outcomes: null },
            matched(3.05),
            null
        );

        expect(record.expected).toBeNull();
        expect(record.hitBucket).toBeNull();
    });

    it('반응이 비었거나 없으면 indexReaction은 null이다', () => {
        expect(
            buildOutcomeRecord(CANDIDATE, matched(3.05), {}).indexReaction
        ).toBeNull();
        expect(
            buildOutcomeRecord(CANDIDATE, matched(3.05), null).indexReaction
        ).toBeNull();
    });
});
