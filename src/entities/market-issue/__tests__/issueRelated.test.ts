import { describe, expect, it } from 'vitest';
import type {
    DisplaySection,
    ExpectationRowModel,
    ExpectationsDisplay,
    MeaningSpec,
    SectionId,
} from '@/entities/market-expectations/lib/displayModel';
import { MARKET_ISSUE_TOPIC_VALUES } from '@/shared/db/constants';
import {
    hasRelatedExpectations,
    pickLinkedEventRows,
    pickRelatedExpectationRow,
    relatedGuideSlugs,
} from '../lib/issueRelated';

describe('hasRelatedExpectations', () => {
    it('통화정책과 핵심 지표 서프라이즈만 시장 기대로 잇는다', () => {
        const linked = MARKET_ISSUE_TOPIC_VALUES.filter(hasRelatedExpectations);

        expect(linked).toEqual(['monetary_policy', 'macro_surprise']);
    });
});

function row(
    id: string,
    meaning: MeaningSpec,
    overrides: Partial<ExpectationRowModel> = {}
): ExpectationRowModel {
    return {
        id,
        meaning,
        tip: 'fedFutures',
        sourceKind: 'futures',
        thin: false,
        reflection: null,
        asOf: '2026-12-10T12:00:00.000Z',
        value: {
            kind: 'outcomes',
            bars: [
                {
                    id: 'a',
                    label: { kind: 'raw', text: 'x' },
                    pct: 65,
                    weekAgoPct: null,
                },
            ],
        },
        ...overrides,
    };
}

function section(id: SectionId, rows: ExpectationRowModel[]): DisplaySection {
    return {
        id,
        rows,
        asOf: '2026-12-10T12:00:00.000Z',
        currentTarget: null,
    };
}

function display(sections: DisplaySection[]): ExpectationsDisplay {
    return {
        asOf: '2026-12-10T12:00:00.000Z',
        headline: [],
        sections,
        trackRecord: null,
        titleFact: null,
        indexable: true,
    };
}

describe('pickRelatedExpectationRow', () => {
    const fomc = row('fomc-1', { kind: 'fomc', date: '2026-12-16' });
    const fomcAfter = row('after', { kind: 'fomcAfter', date: '2027-01-28' });
    const payrolls = row('nfp', {
        kind: 'macro',
        series: 'payrolls',
        period: '2026-12',
    });
    const cpi = row('cpi', {
        kind: 'macro',
        series: 'cpiYoy',
        period: '2026-11',
    });

    it('통화정책은 가장 가까운 FOMC 결정 행을 고른다', () => {
        const picked = pickRelatedExpectationRow(
            'monetary_policy',
            display([
                section('rates', [fomcAfter, fomc]),
                section('macro', [cpi]),
            ])
        );

        expect(picked?.id).toBe('fomc-1');
    });

    it('거래가 적은 FOMC 행과 확률이 없는 행은 건너뛴다', () => {
        const thin = row(
            'thin',
            { kind: 'fomc', date: '2026-12-16' },
            { thin: true }
        );
        const scalar = row(
            'scalar',
            { kind: 'fomc', date: '2026-12-16' },
            {
                value: {
                    kind: 'scalar',
                    scalarKind: 'percent',
                    value: 1,
                    weekAgo: null,
                    position: null,
                },
            }
        );

        expect(
            pickRelatedExpectationRow(
                'monetary_policy',
                display([section('rates', [thin, scalar])])
            )
        ).toBeNull();
    });

    it('지표 서프라이즈는 CPI 행을 먼저, 없으면 첫 지표 행을 고른다', () => {
        expect(
            pickRelatedExpectationRow(
                'macro_surprise',
                display([section('macro', [payrolls, cpi])])
            )?.id
        ).toBe('cpi');
        expect(
            pickRelatedExpectationRow(
                'macro_surprise',
                display([section('macro', [payrolls])])
            )?.id
        ).toBe('nfp');
    });

    it('시장 기대가 없는 주제와 구역이 없는 화면은 null이다', () => {
        expect(
            pickRelatedExpectationRow(
                'war_conflict',
                display([section('rates', [fomc])])
            )
        ).toBeNull();
        expect(
            pickRelatedExpectationRow('monetary_policy', display([]))
        ).toBeNull();
    });
});

describe('relatedGuideSlugs', () => {
    it('통화정책은 FOMC 해설이다', () => {
        expect(relatedGuideSlugs('monetary_policy', '연준 금리 동결')).toEqual([
            'fomc',
        ]);
    });

    it('지표 서프라이즈는 제목에 이름이 나온 지표만 잇는다', () => {
        expect(
            relatedGuideSlugs(
                'macro_surprise',
                '소비자물가지수가 예상보다 높았어요'
            )
        ).toEqual(['cpi']);
        expect(
            relatedGuideSlugs('macro_surprise', '미국 CPI 발표 뒤 금리 상승')
        ).toEqual(['cpi']);
    });

    it('이름이 없거나 해설이 없는 주제는 빈 배열이다', () => {
        expect(relatedGuideSlugs('macro_surprise', '도매물가 급등')).toEqual(
            []
        );
        expect(relatedGuideSlugs('war_conflict', 'CPI 전쟁')).toEqual([]);
    });
});

describe('pickLinkedEventRows', () => {
    const shutdown = row(
        'kalshi:event-shutdown:2026-12-12',
        { kind: 'event', topic: 'shutdown', date: '2026-12-12' },
        { question: 'Government shutdown (시장이 지금 준 문장)' }
    );
    const eventsDisplay = (
        ...events: ExpectationRowModel[]
    ): ExpectationsDisplay => display([section('events', events)]);
    const link = (subject: string) => ({
        source: 'kalshi' as const,
        subject,
        question: 'Government shutdown on Dec 12, 2026?',
        score: 2,
    });

    it('이은 시장의 화면 줄을 돌려주고 질문은 이을 때 본 원래 문장으로 바꾼다', () => {
        const rows = pickLinkedEventRows(
            [link('event-shutdown:2026-12-12')],
            eventsDisplay(shutdown)
        );

        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({
            id: 'kalshi:event-shutdown:2026-12-12',
            question: 'Government shutdown on Dec 12, 2026?',
        });
    });

    it('이은 순서를 지킨다', () => {
        const other = row('polymarket:event:iran', {
            kind: 'raw',
            text: 'Iran?',
        });
        const rows = pickLinkedEventRows(
            [
                { ...link('event:iran'), source: 'polymarket' },
                link('event-shutdown:2026-12-12'),
            ],
            eventsDisplay(shutdown, other)
        );

        expect(rows.map(entry => entry.id)).toEqual([
            'polymarket:event:iran',
            'kalshi:event-shutdown:2026-12-12',
        ]);
    });

    it('화면에 없는 시장이나 거래가 적은 줄은 빠진다', () => {
        const thin = { ...shutdown, thin: true };

        expect(
            pickLinkedEventRows(
                [link('event-shutdown:2026-12-12')],
                eventsDisplay()
            )
        ).toEqual([]);
        expect(
            pickLinkedEventRows(
                [link('event-shutdown:2026-12-12')],
                eventsDisplay(thin)
            )
        ).toEqual([]);
    });

    it('사건 구역이 없는 화면이거나 이은 시장이 없으면 빈 배열이다', () => {
        const noEvents = display([]);

        expect(
            pickLinkedEventRows([link('event-shutdown:2026-12-12')], noEvents)
        ).toEqual([]);
        expect(pickLinkedEventRows([], eventsDisplay(shutdown))).toEqual([]);
    });
});
