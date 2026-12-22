const h = vi.hoisted(() => ({
    rows: vi.fn(),
    loadBarsData: vi.fn(),
    buildFacts: vi.fn(),
    signals: vi.fn(),
    offline: vi.fn(() => false),
}));
vi.mock('@/shared/api/offlineBuild', () => ({ isOfflineBuild: h.offline }));
vi.mock('@/shared/db/client', () => ({
    getDatabaseClient: () => ({ db: {} }),
}));
vi.mock('@/shared/cache/staticSymbolCache', () => ({
    staticSymbolCache: (_k: unknown, _s: unknown, fetcher: () => unknown) =>
        fetcher(),
}));
vi.mock('@/entities/analysis/analysisHistoryRepository', () => ({
    DrizzleAnalysisHistoryRepository: class {
        findLatestShareable = h.rows;
    },
}));
vi.mock('@/entities/bars/server/loadBarsData', () => ({
    loadBarsData: h.loadBarsData,
}));
vi.mock('@/entities/sector-signal/api/sectorSignalsStaticCache', () => ({
    getSectorSignalsStatic: h.signals,
}));
vi.mock('../homeCardFacts', () => ({ buildHomeCardFacts: h.buildFacts }));

import type { AnalysisResponse } from '@y0ngha/siglens-core';
import { normalizeAnalysisResponse } from '@/entities/analysis/lib/normalizeAnalysisResponse';
import { defined } from '@/shared/test-utils/defined';
import ko from '../../../../../../messages/ko.json';
import { loadHomeAnalysisCards } from '../loadHomeAnalysisCards';

const CARD_COUNT = 10;

const row = (symbol: string) => ({
    symbol,
    generatedAt: new Date('2026-12-21T00:00:00Z'),
    result: normalizeAnalysisResponse({
        summary: 's',
        trend: 'bullish',
        higherTimeframe: { trend: 'bearish' },
        keyLevels: { support: [{ price: 777, reason: 'r' }], resistance: [] },
        analyzedAt: '2026-12-20T00:00:00Z',
    } as unknown as AnalysisResponse),
});

describe('loadHomeAnalysisCards', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        h.offline.mockReturnValue(false);
        h.rows.mockResolvedValue(new Map([['MSFT', row('MSFT')]]));
        h.loadBarsData.mockImplementation(async (symbol: string) => ({
            bars: [],
            indicators: {},
            symbol,
        }));
        h.buildFacts.mockReturnValue({ lastClose: 1 });
        h.signals.mockResolvedValue({ stocks: [] });
    });

    it('후보 이름은 티커가 곧 이름인 AMD 말고 모두 카탈로그에 있다', async () => {
        await loadHomeAnalysisCards('ko');
        const { symbols } = defined(h.rows.mock.lastCall)[0] as {
            symbols: readonly string[];
        };
        const names = ko.shared.assetName as Record<string, unknown>;
        expect(symbols.filter(s => !(s.replace(/\./g, '_') in names))).toEqual([
            'AMD',
        ]);
    });

    it('분석한 종목을 앞에 두고 열 장을 채운다', async () => {
        const cards = await loadHomeAnalysisCards('ko');
        expect(cards).toHaveLength(CARD_COUNT);
        expect(cards[0]).toMatchObject({
            symbol: 'MSFT',
            analysis: {
                trend: 'bullish',
                analyzedAt: '2026-12-20T00:00:00Z',
            },
        });
        expect(cards[1]).toMatchObject({ symbol: 'NVDA', analysis: null });
        // 홈은 가격대를 싣지 않는다.
        expect(JSON.stringify(cards)).not.toContain('777');
    });

    it('봉을 읽지 못한 종목은 건너뛰고 다음 종목으로 메운다', async () => {
        h.loadBarsData.mockImplementation(async (symbol: string) => {
            if (symbol === 'NVDA') throw new Error('fmp');
            return { bars: [], indicators: {} };
        });
        const cards = await loadHomeAnalysisCards('ko');
        expect(cards).toHaveLength(CARD_COUNT);
        expect(cards.map(card => card.symbol)).not.toContain('NVDA');
    });

    it('이력이나 신호를 읽지 못해도 계산한 카드는 나온다', async () => {
        h.rows.mockRejectedValue(new Error('db'));
        h.signals.mockRejectedValue(new Error('scan'));
        const cards = await loadHomeAnalysisCards('ko');
        expect(cards).toHaveLength(CARD_COUNT);
        expect(cards[0]).toMatchObject({ symbol: 'NVDA', analysis: null });
    });

    it('오프라인 빌드에서는 읽지 않는다', async () => {
        h.offline.mockReturnValue(true);
        expect(await loadHomeAnalysisCards('ko')).toEqual([]);
        expect(h.rows).not.toHaveBeenCalled();
    });

    it('분석한 종목, 신호 종목, 나머지 순서이고 겹치지 않는다', async () => {
        const signal = (symbol: string) => ({
            symbol,
            changePercent: 1,
            signals: [
                {
                    type: 'golden_cross',
                    direction: 'bullish',
                    phase: 'confirmed',
                    detectedAt: 1,
                },
            ],
        });
        h.signals.mockResolvedValue({
            stocks: [signal('LOW'), signal('MSFT')],
        });
        const symbols = (await loadHomeAnalysisCards('ko')).map(
            card => card.symbol
        );
        expect(symbols.slice(0, 3)).toEqual(['MSFT', 'LOW', 'NVDA']);
        expect(new Set(symbols).size).toBe(symbols.length);
    });
});
