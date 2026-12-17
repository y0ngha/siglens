import type { SectorSignalsResult } from '@y0ngha/siglens-core';
import { guideEntry } from '@/__tests__/fixtures/guideFixtures';
import { SIGNAL_HUBS } from '@/entities/signal-history/lib/signalHubs';
import { defined } from '@/shared/test-utils/defined';
import {
    hubSlugsFor,
    resolveLiveTargets,
    selectLiveSymbols,
    withDisplayNames,
} from '@/views/guide/lib/liveSymbols';

const doubleBottom = guideEntry({
    slug: 'double-bottom',
    category: 'chart-patterns',
});
const rsi = guideEntry({ slug: 'rsi', signals: ['rsi_oversold'] });
const howto = guideEntry({
    slug: 'double-bottom-confirm',
    category: 'howto',
    about: ['double-bottom', 'rsi'],
    signals: ['rsi_bullish_divergence'],
});
const catalog = [howto, doubleBottom, rsi];

function scanner(
    stocks: SectorSignalsResult['stocks'],
    computedAt = '2026-10-25T00:00:00.000Z'
): SectorSignalsResult {
    return { computedAt, stocks };
}

describe('resolveLiveTargets', () => {
    it('차트 패턴 항목은 신호가 없어 대상이 비어 있다', () => {
        expect(resolveLiveTargets(doubleBottom, catalog)).toEqual({
            signalTypes: [],
        });
    });

    it('howto는 자기 signals + about 항목들의 signals를 합친다', () => {
        const targets = resolveLiveTargets(howto, catalog);
        expect(targets.signalTypes).toEqual([
            'rsi_bullish_divergence',
            'rsi_oversold',
        ]);
    });

    it('catalog에 없는 about slug는 무시한다', () => {
        const orphan = guideEntry({
            slug: 'orphan',
            category: 'howto',
            about: ['missing', 'rsi'],
            signals: [],
        });
        const targets = resolveLiveTargets(orphan, catalog);
        expect(targets.signalTypes).toEqual(['rsi_oversold']);
    });
});

describe('selectLiveSymbols', () => {
    const stock = (
        symbol: string,
        type: 'rsi_oversold' | 'golden_cross',
        phase: 'confirmed' | 'expected',
        changePercent: number
    ) => ({
        symbol,
        koreanName: `${symbol} 이름`,
        sectorSymbol: 'XLK',
        price: 100,
        changePercent,
        trend: 'uptrend' as const,
        signals: [
            { type, direction: 'bullish' as const, phase, detectedAt: 10 },
        ],
    });

    it('신호가 맞는 종목만, confirmed → expected 순(같은 순위는 |변동| 큰 순), 시장별로 묶는다', () => {
        const groups = selectLiveSymbols({
            targets: { signalTypes: ['rsi_oversold'] },
            scanner: [
                {
                    market: 'us',
                    result: scanner([
                        stock('AAPL', 'rsi_oversold', 'expected', 1),
                        stock('MSFT', 'golden_cross', 'confirmed', 5),
                        stock('NVDA', 'rsi_oversold', 'confirmed', -2),
                        stock('AMD', 'rsi_oversold', 'confirmed', 3),
                    ]),
                },
                {
                    market: 'kr',
                    result: scanner([
                        stock('005930.KS', 'rsi_oversold', 'confirmed', 0.5),
                    ]),
                },
            ],
            limitPerMarket: 5,
        });
        expect(groups.map(g => g.market)).toEqual(['us', 'kr']);
        expect(groups[0].rows.map(r => [r.symbol, r.basis])).toEqual([
            ['AMD', 'scanner'],
            ['NVDA', 'scanner'],
            ['AAPL', 'scanner'],
        ]);
        expect(groups[0].rows[0]).toMatchObject({
            name: 'AMD 이름',
            changePercent: 3,
            match: {
                kind: 'signal',
                signalType: 'rsi_oversold',
                expected: false,
            },
        });
        expect(groups[0].rows[2].match).toEqual({
            kind: 'signal',
            signalType: 'rsi_oversold',
            expected: true,
        });
        expect(groups[1].rows.map(r => r.symbol)).toEqual(['005930.KS']);
    });

    it('한 종목에 확정과 예상 대상 신호가 함께 있으면 확정 신호를 match로 보여 준다', () => {
        const both = {
            ...stock('BOTH', 'rsi_oversold', 'expected', 1),
            signals: [
                {
                    type: 'rsi_oversold' as const,
                    direction: 'bullish' as const,
                    phase: 'expected' as const,
                    detectedAt: 10,
                },
                {
                    type: 'rsi_bullish_divergence' as const,
                    direction: 'bullish' as const,
                    phase: 'confirmed' as const,
                    detectedAt: 10,
                },
            ],
        };
        const groups = selectLiveSymbols({
            targets: {
                signalTypes: ['rsi_oversold', 'rsi_bullish_divergence'],
            },
            scanner: [{ market: 'us', result: scanner([both]) }],
            limitPerMarket: 5,
        });
        expect(groups[0].rows[0].match).toEqual({
            kind: 'signal',
            signalType: 'rsi_bullish_divergence',
            expected: false,
        });
    });

    it('시장당 limit을 넘기지 않고, 비면 그룹을 내지 않는다', () => {
        const many = Array.from({ length: 7 }, (_, i) =>
            stock(`S${i}`, 'rsi_oversold', 'confirmed', i)
        );
        const groups = selectLiveSymbols({
            targets: { signalTypes: ['rsi_oversold'] },
            scanner: [{ market: 'us', result: scanner(many) }],
            limitPerMarket: 5,
        });
        expect(groups).toHaveLength(1);
        expect(groups[0].rows).toHaveLength(5);
        // |changePercent| 큰 순
        expect(groups[0].rows[0].symbol).toBe('S6');
    });

    it('대상 신호가 expected뿐이면 비대상 confirmed가 있어도 expected로 순위를 매긴다', () => {
        const mixed = {
            ...stock('MIXED', 'rsi_oversold', 'expected', 9),
            signals: [
                {
                    type: 'rsi_oversold' as const,
                    direction: 'bullish' as const,
                    phase: 'expected' as const,
                    detectedAt: 10,
                },
                {
                    type: 'golden_cross' as const,
                    direction: 'bullish' as const,
                    phase: 'confirmed' as const,
                    detectedAt: 10,
                },
            ],
        };
        const groups = selectLiveSymbols({
            targets: { signalTypes: ['rsi_oversold'] },
            scanner: [
                {
                    market: 'us',
                    result: scanner([
                        mixed,
                        stock('CONF', 'rsi_oversold', 'confirmed', 0.1),
                    ]),
                },
            ],
            limitPerMarket: 5,
        });
        // MIXED의 |변동|이 더 크지만 expected라 confirmed인 CONF 뒤에 온다.
        expect(groups[0].rows.map(r => r.symbol)).toEqual(['CONF', 'MIXED']);
    });

    it('대상이 없으면 빈 배열', () => {
        expect(
            selectLiveSymbols({
                targets: { signalTypes: [] },
                scanner: [],
                limitPerMarket: 5,
            })
        ).toEqual([]);
    });
});

describe('selectLiveSymbols — 신호 기록 행', () => {
    const episode = (
        symbol: string,
        sessionDate: string,
        signalType = 'rsi_oversold'
    ) => ({
        symbol,
        koreanName: null,
        signalType,
        sessionDate,
        changePercent: -4.2,
    });
    const firstGroup = (groups: ReturnType<typeof selectLiveSymbols>) =>
        defined(groups[0], 'first group');
    const firstRow = (groups: ReturnType<typeof selectLiveSymbols>) =>
        defined(firstGroup(groups).rows[0], 'first row');
    const targets = {
        signalTypes: ['rsi_oversold' as const],
    };

    it('기록 행은 처음 잡힌 날을 담고 등락률은 비우며, 입력 순서(첫 포착 최신순)를 지킨다', () => {
        const groups = selectLiveSymbols({
            targets,
            scanner: [],
            history: [
                {
                    market: 'us',
                    rows: [
                        episode('AAPL', '2026-11-20'),
                        episode('MSFT', '2026-11-18'),
                    ],
                },
            ],
            limitPerMarket: 5,
        });

        expect(groups).toHaveLength(1);
        expect(firstGroup(groups).rows.map(row => row.symbol)).toEqual([
            'AAPL',
            'MSFT',
        ]);
        expect(firstRow(groups)).toEqual({
            symbol: 'AAPL',
            name: null,
            changePercent: null,
            basis: 'history',
            detectedOn: '2026-11-20T00:00:00.000Z',
            firstSeenSession: '2026-11-20',
            match: {
                kind: 'signal',
                signalType: 'rsi_oversold',
                expected: false,
            },
        });
    });

    it('대상이 아닌 신호 유형의 기록 행은 버리고, 같은 종목은 한 행만 남긴다', () => {
        const groups = selectLiveSymbols({
            targets,
            scanner: [],
            history: [
                {
                    market: 'us',
                    rows: [
                        episode('AAPL', '2026-11-20', 'golden_cross'),
                        episode('AAPL', '2026-11-20'),
                        episode('AAPL', '2026-11-10'),
                    ],
                },
            ],
            limitPerMarket: 5,
        });

        expect(firstGroup(groups).rows).toHaveLength(1);
        expect(firstRow(groups).firstSeenSession).toBe('2026-11-20');
    });

    it('시장당 limit을 넘기지 않고 한국 종목은 kr 그룹으로 간다', () => {
        const groups = selectLiveSymbols({
            targets,
            scanner: [],
            history: [
                {
                    market: 'us',
                    rows: ['A', 'B', 'C'].map(s => episode(s, '2026-11-20')),
                },
                { market: 'kr', rows: [episode('005930.KS', '2026-11-20')] },
            ],
            limitPerMarket: 2,
        });

        expect(groups.map(g => [g.market, g.rows.length])).toEqual([
            ['us', 2],
            ['kr', 1],
        ]);
    });
});

describe('hubSlugsFor', () => {
    it('SIGNAL_HUBS의 guide를 뒤집은 값이라 모든 허브가 자기 가이드 항목에서 나온다', () => {
        SIGNAL_HUBS.forEach(hub => {
            const entry = guideEntry({
                slug: hub.guide.slug,
                category: hub.guide.category,
            });
            expect(hubSlugsFor(entry, [entry])).toContain(hub.slug);
        });
    });

    it('한 가이드를 가리키는 허브가 여럿이면 모두 돌려준다(이동평균 → 골든·데드크로스)', () => {
        const ma = guideEntry({ slug: 'ma', category: 'indicators' });
        expect(hubSlugsFor(ma, [ma])).toEqual(['golden-cross', 'death-cross']);
    });

    it('허브가 가리키지 않는 항목은 빈 배열이다', () => {
        const unknown = guideEntry({
            slug: 'no-hub-here',
            category: 'indicators',
        });
        expect(hubSlugsFor(unknown, [unknown])).toEqual([]);
    });

    it('카테고리가 다르면 같은 slug여도 맞지 않는다', () => {
        const wrong = guideEntry({ slug: 'rsi', category: 'strategies' });
        expect(hubSlugsFor(wrong, [wrong])).toEqual([]);
    });

    it('howto는 about이 가리키는 항목의 허브를 얻는다', () => {
        const rsiEntry = guideEntry({ slug: 'rsi', category: 'indicators' });
        const guide = guideEntry({
            slug: 'rsi-howto',
            category: 'howto',
            about: ['rsi', 'missing'],
        });
        expect(hubSlugsFor(guide, [guide, rsiEntry])).toEqual([
            'rsi-oversold',
            'rsi-overbought',
        ]);
    });
});

describe('withDisplayNames', () => {
    const group = (name: string | null) => [
        {
            market: 'us' as const,
            rows: [
                {
                    symbol: 'AAPL',
                    name,
                    changePercent: null,
                    basis: 'snapshot' as const,
                    firstSeenSession: null,
                    detectedOn: '2026-10-24T21:00:00.000Z',
                    match: null,
                },
            ],
        },
    ];

    it('names에 있는 심볼은 그 이름으로 채우고 스캐너가 준 이름보다 앞세운다', () => {
        expect(
            withDisplayNames(group(null), { AAPL: '애플' })[0].rows[0].name
        ).toBe('애플');
        expect(
            withDisplayNames(group('Apple Inc'), { AAPL: '애플' })[0].rows[0]
                .name
        ).toBe('애플');
    });

    it('names에 없으면 행이 가진 이름을 그대로 둔다', () => {
        expect(withDisplayNames(group('애플'), {})[0].rows[0].name).toBe(
            '애플'
        );
        expect(withDisplayNames(group(null), {})[0].rows[0].name).toBeNull();
    });
});
