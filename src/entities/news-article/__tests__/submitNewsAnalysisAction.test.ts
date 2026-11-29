vi.mock('next/headers', () => ({
    headers: vi.fn(() => Promise.resolve(new Headers())),
}));

vi.mock('@y0ngha/siglens-core', async () => ({
    ...(await vi.importActual('@y0ngha/siglens-core')),
    runNewsAnalysis: vi.fn(),
}));

vi.mock('@/shared/db/client', () => ({
    getDatabaseClient: vi.fn().mockReturnValue({ db: {} }),
}));

vi.mock('@/entities/news-article/api', () => ({
    DrizzleNewsRepository: vi.fn().mockImplementation(function () {
        return {
            listBySymbol: vi.fn(),
        };
    }),
}));

vi.mock('@/entities/earnings-report/api', () => ({
    getNextEarningsReport: vi.fn(),
}));

// 매크로 캘린더 헬퍼 — 호출처가 결과를 그대로 `macroCalendar`로 넘기는지 확인한다.
vi.mock('@/entities/economy/api/loadNewsMacroCalendar', () => ({
    loadNewsMacroCalendar: vi.fn(async () => [
        {
            date: '2026-09-30 18:00:00',
            event: 'Fed Interest Rate Decision',
            impact: 'High',
            actual: null,
            estimate: null,
            previous: null,
            unit: '%',
        },
    ]),
}));

vi.mock('@/entities/auth/server/getCurrentUser', () => ({
    getCurrentUser: vi.fn(),
}));

vi.mock('@/shared/lib/byokGate', () => ({
    resolveTierAndByok: vi.fn(),
    resolveReasoning: vi.fn(
        (tier: string, clientReasoning?: boolean) =>
            tier !== 'free' && clientReasoning === true
    ),
    buildGateError: vi.fn((code: string) => ({
        code,
        message: `mock-${code}`,
    })),
}));

vi.mock('@/entities/ticker/lib/resolveMarketProfile', () => ({
    resolveMarketProfile: vi.fn().mockResolvedValue('us-equity'),
}));

import {
    runNewsAnalysis,
    type ModelId,
    type RunNewsAnalysisResult,
    type EnrichedNewsItem,
    type EarningsCalendarItem,
} from '@y0ngha/siglens-core';
import { headers } from 'next/headers';
import type { MockedFunction, MockedClass, Mock } from 'vitest';
import { getCurrentUser } from '@/entities/auth/server/getCurrentUser';
import { getNextEarningsReport } from '@/entities/earnings-report/api';
import { DrizzleNewsRepository } from '@/entities/news-article/api';
import { resolveMarketProfile } from '@/entities/ticker/lib/resolveMarketProfile';
import { resolveTierAndByok } from '@/shared/lib/byokGate';
import type { AnalysisGateError } from '@/shared/lib/types';
import { submitNewsAnalysisAction } from '../actions/submitNewsAnalysisAction';

const mockHeaders = headers as MockedFunction<typeof headers>;
const MockNewsRepository = DrizzleNewsRepository as MockedClass<
    typeof DrizzleNewsRepository
>;
const mockGetNextEarningsReport = getNextEarningsReport as MockedFunction<
    typeof getNextEarningsReport
>;

const mockRunNewsAnalysis = runNewsAnalysis as MockedFunction<
    typeof runNewsAnalysis
>;
const mockGetCurrentUser = getCurrentUser as MockedFunction<
    typeof getCurrentUser
>;
const mockResolveTierAndByok = resolveTierAndByok as MockedFunction<
    typeof resolveTierAndByok
>;
const mockResolveMarketProfile = resolveMarketProfile as MockedFunction<
    typeof resolveMarketProfile
>;

/** An analyzed DB news row (has titleKo, summaryKo, sentiment, category). */
const ANALYZED_ROW = {
    id: 'abc123',
    symbol: 'AAPL',
    source: 'Reuters',
    url: 'https://reuters.com/aapl',
    publishedAt: '2025-07-01T10:00:00.000Z',
    titleEn: 'Apple earnings beat',
    bodyEn: 'Apple reported...',
    titleKo: '애플 실적 예상치 상회',
    bodyKo: '애플이 보고했다...',
    summaryKo: '긍정적 실적 발표',
    sentiment: 'bullish',
    priceImpact: 'positive',
    category: 'earnings',
    analyzedAt: new Date('2025-07-01T11:00:00.000Z'),
};

/** An unanalyzed DB news row (titleKo is null). */
const UNANALYZED_ROW = {
    ...ANALYZED_ROW,
    id: 'def456',
    titleKo: null,
    bodyKo: null,
    priceImpact: null,
    summaryKo: null,
    sentiment: null,
    category: null,
    analyzedAt: null,
};

const NEXT_EARNINGS: EarningsCalendarItem = {
    symbol: 'AAPL',
    earningsDate: '2025-08-01',
    epsActual: null,
    epsEstimated: 1.4,
    revenueActual: null,
    revenueEstimated: 88_000_000_000,
    lastUpdated: '2025-07-15',
};

const DONE_RESULT: RunNewsAnalysisResult = {
    status: 'done',
    result: {} as never,
};

const MODEL_ID = 'gemini-3.5-flash-lite' as ModelId;
const PREMIUM_MODEL = 'claude-opus-5-5' as ModelId;

const gateError: AnalysisGateError = {
    code: 'tier_premium_blocked',
    message: 'mock-tier_premium_blocked',
};

describe('submitNewsAnalysisAction 함수는', () => {
    let mockListBySymbol: Mock;

    beforeEach(() => {
        mockRunNewsAnalysis.mockReset();
        MockNewsRepository.mockClear();
        mockGetNextEarningsReport.mockReset();
        mockGetCurrentUser.mockReset();
        mockResolveTierAndByok.mockReset();
        mockResolveMarketProfile.mockReset();
        mockResolveMarketProfile.mockResolvedValue('us-equity');

        mockListBySymbol = vi.fn().mockResolvedValue([ANALYZED_ROW]);
        mockGetNextEarningsReport.mockResolvedValue(null);

        MockNewsRepository.mockImplementation(function () {
            return { listBySymbol: mockListBySymbol } as never;
        });

        mockGetCurrentUser.mockResolvedValue(null);
        mockResolveTierAndByok.mockResolvedValue({
            kind: 'allowed',
            tier: 'free' as never,
        });
        mockRunNewsAnalysis.mockResolvedValue(DONE_RESULT);
    });

    it('symbol과 modelId를 siglens-core runNewsAnalysis에 전달한다', async () => {
        mockListBySymbol.mockResolvedValue([ANALYZED_ROW]);
        mockGetNextEarningsReport.mockResolvedValue(null);
        mockRunNewsAnalysis.mockResolvedValueOnce(DONE_RESULT);

        await submitNewsAnalysisAction('AAPL', 'Apple Inc.', MODEL_ID, 'ko');

        expect(mockRunNewsAnalysis).toHaveBeenCalledWith(
            expect.objectContaining({ symbol: 'AAPL', modelId: MODEL_ID })
        );
    });

    it('titleKo가 null인 미분석 뉴스를 필터링하고 enrichedNews만 전달한다', async () => {
        mockListBySymbol.mockResolvedValue([ANALYZED_ROW, UNANALYZED_ROW]);
        mockGetNextEarningsReport.mockResolvedValue(null);
        mockRunNewsAnalysis.mockResolvedValueOnce(DONE_RESULT);

        await submitNewsAnalysisAction('AAPL', 'Apple Inc.', MODEL_ID, 'ko');

        const callArg = mockRunNewsAnalysis.mock.calls[0]?.[0];
        expect(callArg?.news).toHaveLength(1);
        const item = callArg?.news[0] as EnrichedNewsItem;
        expect(item.id).toBe('abc123');
        expect(item.card.titleKo).toBe('애플 실적 예상치 상회');
    });

    it('25개를 초과하는 분석 뉴스는 priceImpact 상위 25개(impact 높은 순)만 prompt에 전달한다', async () => {
        // 30 low-impact rows + 5 high-impact rows = 35 enriched rows.
        // Only the top 25 by priceImpact should reach siglens-core, with the
        // 5 high-impact articles first.
        const lowRows = Array.from({ length: 30 }, (_, i) => ({
            ...ANALYZED_ROW,
            id: `low-${i}`,
            priceImpact: 'low',
        }));
        const highRows = Array.from({ length: 5 }, (_, i) => ({
            ...ANALYZED_ROW,
            id: `high-${i}`,
            priceImpact: 'high',
        }));
        mockListBySymbol.mockResolvedValue([...lowRows, ...highRows]);
        mockGetNextEarningsReport.mockResolvedValue(null);
        mockRunNewsAnalysis.mockResolvedValueOnce(DONE_RESULT);

        await submitNewsAnalysisAction('NVDA', 'Nvidia Corp.', MODEL_ID, 'ko');

        const callArg = mockRunNewsAnalysis.mock.calls[0]?.[0];
        const news = callArg?.news as EnrichedNewsItem[];
        expect(news).toHaveLength(25);
        // All 5 high-impact articles survive and lead the list.
        expect(news.slice(0, 5).map(n => n.id)).toEqual(
            highRows.map(r => r.id)
        );
        // 상위 5개는 모두 high, 남은 20개는 모두 low (selection 정렬 검증).
        expect(news.slice(0, 5).every(n => n.card.priceImpact === 'high')).toBe(
            true
        );
        expect(news.slice(5).every(n => n.card.priceImpact === 'low')).toBe(
            true
        );
    });

    it('다음 실적 발표가 있으면 upcomingCalendar에 포함한다', async () => {
        mockListBySymbol.mockResolvedValue([ANALYZED_ROW]);
        mockGetNextEarningsReport.mockResolvedValue(NEXT_EARNINGS);
        mockRunNewsAnalysis.mockResolvedValueOnce(DONE_RESULT);

        await submitNewsAnalysisAction('AAPL', 'Apple Inc.', MODEL_ID, 'ko');

        expect(mockRunNewsAnalysis).toHaveBeenCalledWith(
            expect.objectContaining({
                upcomingCalendar: [NEXT_EARNINGS],
            })
        );
    });

    it('다음 실적 발표가 없으면 upcomingCalendar를 빈 배열로 전달한다', async () => {
        mockListBySymbol.mockResolvedValue([ANALYZED_ROW]);
        mockGetNextEarningsReport.mockResolvedValue(null);
        mockRunNewsAnalysis.mockResolvedValueOnce(DONE_RESULT);

        await submitNewsAnalysisAction('AAPL', 'Apple Inc.', MODEL_ID, 'ko');

        expect(mockRunNewsAnalysis).toHaveBeenCalledWith(
            expect.objectContaining({ upcomingCalendar: [] })
        );
    });

    it('매크로 캘린더 헬퍼 결과를 macroCalendar로 전달한다', async () => {
        mockListBySymbol.mockResolvedValue([ANALYZED_ROW]);
        mockGetNextEarningsReport.mockResolvedValue(null);
        mockRunNewsAnalysis.mockResolvedValueOnce(DONE_RESULT);

        await submitNewsAnalysisAction('AAPL', 'Apple Inc.', MODEL_ID, 'ko');

        expect(mockRunNewsAnalysis).toHaveBeenCalledWith(
            expect.objectContaining({
                macroCalendar: [
                    expect.objectContaining({
                        event: 'Fed Interest Rate Decision',
                    }),
                ],
            })
        );
    });

    it('underlying 함수의 결과를 그대로 반환한다', async () => {
        mockListBySymbol.mockResolvedValue([]);
        mockGetNextEarningsReport.mockResolvedValue(null);
        const noNewsResult: RunNewsAnalysisResult = {
            status: 'error',
            code: 'no_news',
            error: 'No news items provided.',
        };
        mockRunNewsAnalysis.mockResolvedValueOnce(noNewsResult);

        const result = await submitNewsAnalysisAction(
            'AAPL',
            'Apple Inc.',
            MODEL_ID,
            'ko'
        );

        expect(result).toBe(noNewsResult);
    });

    it('returns blocked result when gate.kind === "blocked"', async () => {
        mockGetCurrentUser.mockResolvedValue({ id: 'u1' } as never);
        mockResolveTierAndByok.mockResolvedValue({
            kind: 'blocked',
            error: gateError,
        });

        const result = await submitNewsAnalysisAction(
            'AAPL',
            'Apple Inc.',
            PREMIUM_MODEL,
            'ko'
        );

        expect(result).toEqual({ status: 'error', error: gateError });
        expect(mockRunNewsAnalysis).not.toHaveBeenCalled();
        // Gate fires before expensive DB fetches
        expect(mockListBySymbol).not.toHaveBeenCalled();
    });

    it('forwards tier="member" to siglens-core when gate allowed', async () => {
        mockGetCurrentUser.mockResolvedValue({ id: 'u1' } as never);
        mockResolveTierAndByok.mockResolvedValue({
            kind: 'allowed',
            tier: 'member' as never,
        });

        await submitNewsAnalysisAction('AAPL', 'Apple Inc.', MODEL_ID, 'ko');

        expect(mockRunNewsAnalysis).toHaveBeenCalledWith(
            expect.objectContaining({ tier: 'member' })
        );
    });

    it('forwards userApiKey when present in gate result', async () => {
        mockGetCurrentUser.mockResolvedValue({ id: 'u1' } as never);
        mockResolveTierAndByok.mockResolvedValue({
            kind: 'allowed',
            tier: 'free' as never,
            userApiKey: 'usr-key',
        });

        await submitNewsAnalysisAction(
            'AAPL',
            'Apple Inc.',
            PREMIUM_MODEL,
            'ko'
        );

        expect(mockRunNewsAnalysis).toHaveBeenCalledWith(
            expect.objectContaining({ userApiKey: 'usr-key' })
        );
    });

    it('omits userApiKey when not in gate result', async () => {
        mockGetCurrentUser.mockResolvedValue({ id: 'u1' } as never);
        mockResolveTierAndByok.mockResolvedValue({
            kind: 'allowed',
            tier: 'pro' as never,
            // no userApiKey
        });

        await submitNewsAnalysisAction(
            'AAPL',
            'Apple Inc.',
            PREMIUM_MODEL,
            'ko'
        );

        const callArg = mockRunNewsAnalysis.mock.calls[0]?.[0];
        expect(callArg).toBeDefined();
        expect(callArg).not.toHaveProperty('userApiKey');
    });

    it('passes null userId when getCurrentUser returns null', async () => {
        mockGetCurrentUser.mockResolvedValue(null);
        mockResolveTierAndByok.mockResolvedValue({
            kind: 'allowed',
            tier: 'free' as never,
        });

        await submitNewsAnalysisAction('AAPL', 'Apple Inc.', MODEL_ID, 'ko');

        expect(mockResolveTierAndByok).toHaveBeenCalledWith(
            null,
            MODEL_ID,
            'ko'
        );
    });

    it('returns ai_server_unstable when the AI provider fails (retry exhausted)', async () => {
        mockRunNewsAnalysis.mockRejectedValueOnce(
            new Error('AI_SERVER_UNSTABLE')
        );

        const result = await submitNewsAnalysisAction(
            'AAPL',
            'Apple Inc.',
            MODEL_ID,
            'ko'
        );

        expect(result).toMatchObject({
            status: 'error',
            error: expect.objectContaining({ code: 'ai_server_unstable' }),
        });
    });

    it('returns unexpected_error result when an unexpected error is thrown', async () => {
        mockGetCurrentUser.mockResolvedValue({ id: 'u1' } as never);
        mockResolveTierAndByok.mockRejectedValue(
            new Error('db connection failed')
        );

        const result = await submitNewsAnalysisAction(
            'AAPL',
            'Apple Inc.',
            MODEL_ID,
            'ko'
        );

        expect(result).toMatchObject({
            status: 'error',
            error: expect.objectContaining({ code: 'unexpected_error' }),
        });
    });

    /**
     * 2026-09-27: `skipEnqueueIfMiss`는 더 이상 요청 UA로 갈리지 않는다 — 봇의
     * 캐시 미스도 사람과 같은 본문을 생성해야 한다(route.ts 상단 불변식).
     * 봇 UA를 넣어도 `false`가 나와야 한다는 게 바로 그 회귀 가드다: `isBot(...)`
     * 기반 분기가 되돌아오면 이 테스트가 `true`를 보고 실패한다.
     */
    it('passes skipEnqueueIfMiss: false to siglens-core even when request UA is a bot', async () => {
        // 액션은 더 이상 headers()를 읽지 않는다. 이 봇 UA는 죽은 설정이 아니라
        // 회귀 가드다: isBot(headers) 기반 분기가 되돌아오면 여기서 true가 나와 실패한다.
        mockHeaders.mockResolvedValueOnce(
            new Headers({
                'user-agent':
                    'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
            })
        );

        await submitNewsAnalysisAction('AAPL', 'Apple Inc.', MODEL_ID, 'ko');

        expect(mockRunNewsAnalysis).toHaveBeenCalledWith(
            expect.objectContaining({ skipEnqueueIfMiss: false })
        );
    });

    it('passes skipEnqueueIfMiss: false to siglens-core when request UA is not a bot', async () => {
        await submitNewsAnalysisAction('AAPL', 'Apple Inc.', MODEL_ID, 'ko');

        expect(mockRunNewsAnalysis).toHaveBeenCalledWith(
            expect.objectContaining({ skipEnqueueIfMiss: false })
        );
    });

    describe('reasoning forwarding', () => {
        it('forwards reasoning: true for member tier when client requests it', async () => {
            mockGetCurrentUser.mockResolvedValue({ id: 'u1' } as never);
            mockResolveTierAndByok.mockResolvedValue({
                kind: 'allowed',
                tier: 'member' as never,
            });

            await submitNewsAnalysisAction(
                'AAPL',
                'Apple Inc.',
                MODEL_ID,
                'ko',
                true
            );

            expect(mockRunNewsAnalysis).toHaveBeenCalledWith(
                expect.objectContaining({ reasoning: true })
            );
        });

        it('forces reasoning: false for free tier even when client requests true', async () => {
            await submitNewsAnalysisAction(
                'AAPL',
                'Apple Inc.',
                MODEL_ID,
                'ko',
                true
            );

            expect(mockRunNewsAnalysis).toHaveBeenCalledWith(
                expect.objectContaining({ reasoning: false })
            );
        });

        it('defaults reasoning to false when omitted', async () => {
            mockGetCurrentUser.mockResolvedValue({ id: 'u1' } as never);
            mockResolveTierAndByok.mockResolvedValue({
                kind: 'allowed',
                tier: 'member' as never,
            });

            await submitNewsAnalysisAction(
                'AAPL',
                'Apple Inc.',
                MODEL_ID,
                'ko'
            );

            expect(mockRunNewsAnalysis).toHaveBeenCalledWith(
                expect.objectContaining({ reasoning: false })
            );
        });
    });

    describe('assetClass forwarding', () => {
        it('forwards default equity to runNewsAnalysis', async () => {
            // default resolveMarketProfile mock resolves to 'us-equity'
            await submitNewsAnalysisAction('AAPL', 'Apple', MODEL_ID, 'ko');
            expect(mockRunNewsAnalysis).toHaveBeenCalledWith(
                expect.objectContaining({ assetClass: 'equity' })
            );
        });
        it('forwards crypto when resolveMarketProfile resolves to "crypto"', async () => {
            mockResolveMarketProfile.mockResolvedValueOnce('crypto');
            await submitNewsAnalysisAction('BTCUSD', 'Bitcoin', MODEL_ID, 'ko');
            expect(mockRunNewsAnalysis).toHaveBeenCalledWith(
                expect.objectContaining({ assetClass: 'crypto' })
            );
        });
    });

    describe('currency forwarding', () => {
        it('forwards currency: "USD" for a US symbol', async () => {
            await submitNewsAnalysisAction(
                'AAPL',
                'Apple Inc.',
                MODEL_ID,
                'ko'
            );
            expect(mockRunNewsAnalysis).toHaveBeenCalledWith(
                expect.objectContaining({ currency: 'USD' })
            );
        });

        it('forwards currency: "KRW" when resolveMarketProfile resolves to kr-equity', async () => {
            mockResolveMarketProfile.mockResolvedValueOnce('kr-equity');
            await submitNewsAnalysisAction(
                '005930.KS',
                '삼성전자',
                MODEL_ID,
                'ko'
            );
            expect(mockRunNewsAnalysis).toHaveBeenCalledWith(
                expect.objectContaining({ currency: 'KRW' })
            );
        });
    });
});
