import { describe, expect, it } from 'vitest';
import { catalogTranslator } from '@/shared/test-utils/catalogTranslator';
import {
    firstSeenLabel,
    formatReactionValue,
    metricLabel,
    monthDayLabel,
    reactionLines,
    toReactionRows,
    type IssueLabelTranslator,
} from '../lib/issueReactionLabels';

const t = catalogTranslator(
    'entities.market-issue.labels'
) as IssueLabelTranslator;

describe('formatReactionValue', () => {
    it('운영 형태의 실수를 소수 한 자리로 반올림하고 오름에는 +를 붙인다', () => {
        expect(formatReactionValue('index_futures', -0.8923417)).toBe('-0.9%');
        expect(formatReactionValue('gold', 1.5499)).toBe('+1.5%');
        expect(formatReactionValue('btc', 4.05)).toBe('+4.1%');
    });

    it('10년물 금리는 bp 정수다', () => {
        expect(formatReactionValue('us10y', 8.299999)).toBe('+8bp');
        expect(formatReactionValue('us10y', -9.5)).toBe('-9bp');
    });

    it('10년물 금리가 반올림하면 0이 되면 부호 없이 0bp다', () => {
        expect(formatReactionValue('us10y', 0)).toBe('0bp');
        expect(formatReactionValue('us10y', -0.4)).toBe('0bp');
    });

    it('반올림하면 0이 되는 값에 -0.0%를 찍지 않는다', () => {
        expect(formatReactionValue('dxy', -0.04)).toBe('0.0%');
        expect(formatReactionValue('dxy', 0.04)).toBe('0.0%');
    });
});

describe('metricLabel', () => {
    it('열 지표 모두 서로 다른 한국어 이름이 있다', () => {
        const labels = (
            [
                'index_futures',
                'vix',
                'us10y',
                'dxy',
                'wti',
                'gold',
                'btc',
                'usdkrw',
                'kospi',
                'kosdaq',
            ] as const
        ).map(metric => metricLabel(metric, t));

        expect(new Set(labels).size).toBe(10);
        expect(labels[0]).toBe('S&P 500 선물');
        expect(labels[7]).toBe('원/달러 환율');
        expect(labels[8]).toBe('코스피');
        expect(labels[9]).toBe('코스닥');
    });
});

describe('toReactionRows', () => {
    it('화면 순서(주가, 변동성, 금리…)로 정렬하고 모르는 지표(옛 행)는 건너뛴다', () => {
        const rows = toReactionRows(
            [
                { metric: 'us10y', value: 8.299999 },
                { metric: 'legacy_metric', value: 3 },
                { metric: 'index_futures', value: -0.8923417 },
            ],
            t
        );

        expect(rows.map(row => row.metric)).toEqual(['index_futures', 'us10y']);
        expect(rows[0]).toEqual({
            metric: 'index_futures',
            label: 'S&P 500 선물',
            value: '-0.9%',
            roundedValue: -0.9,
        });
        expect(rows[1]?.roundedValue).toBe(8);
    });

    it('-0.04는 화면에서 0.0%라 반올림 값도 0이다(-0이 아니다)', () => {
        const [row] = toReactionRows([{ metric: 'vix', value: -0.04 }], t);

        expect(row?.value).toBe('0.0%');
        expect(Object.is(row?.roundedValue, 0)).toBe(true);
    });

    it('반응이 없으면 빈 목록이다', () => {
        expect(toReactionRows([], t)).toEqual([]);
    });
});

describe('reactionLines', () => {
    it('브리프 입력은 "라벨 값 (보도 1시간 뒤)" 한 줄이다', () => {
        expect(
            reactionLines(
                [
                    { metric: 'index_futures', value: -0.8923417 },
                    { metric: 'us10y', value: 8.299999 },
                ],
                t
            )
        ).toEqual([
            'S&P 500 선물 -0.9% (보도 1시간 뒤)',
            '미국 10년물 금리 +8bp (보도 1시간 뒤)',
        ]);
    });
});

describe('한국 시각 라벨', () => {
    it('UTC 새벽은 한국 시각의 같은 날 오전이다', () => {
        expect(firstSeenLabel(new Date('2026-12-10T00:30:00Z'), t)).toBe(
            '12월 10일 오전 9시'
        );
    });

    it('한국 정오는 오후 12시, 자정은 오전 12시다(12시간제)', () => {
        expect(firstSeenLabel(new Date('2026-12-10T03:00:00Z'), t)).toBe(
            '12월 10일 오후 12시'
        );
        expect(firstSeenLabel(new Date('2026-12-09T15:00:00Z'), t)).toBe(
            '12월 10일 오전 12시'
        );
    });

    it('UTC 오후는 한국 날짜가 하루 넘어간다', () => {
        expect(firstSeenLabel(new Date('2026-12-10T20:00:00Z'), t)).toBe(
            '12월 11일 오전 5시'
        );
        expect(monthDayLabel(new Date('2026-12-10T20:00:00Z'), t)).toBe(
            '12월 11일'
        );
    });
});
