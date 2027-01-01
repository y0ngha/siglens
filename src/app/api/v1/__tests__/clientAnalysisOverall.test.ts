/** 종합 분석의 재료를 어디서 어떤 순서로 찾는지, 찾은 재료를 core에 그대로 넘기는지 본다. */
const mocks = vi.hoisted(() => ({
    prepareOverallHandoff: vi.fn(),
    runFundamentalAnalysis: vi.fn(),
    own: vi.fn(),
    peekTechnical: vi.fn(),
    news: vi.fn(),
    options: vi.fn(),
    snapshot: vi.fn(),
    latestNews: vi.fn(),
    marketContext: vi.fn(),
    instrument: vi.fn(),
    provider: {},
}));
vi.mock('@y0ngha/siglens-core', async importOriginal => ({
    ...(await importOriginal<typeof import('@y0ngha/siglens-core')>()),
    prepareOverallHandoff: mocks.prepareOverallHandoff,
    runFundamentalAnalysis: mocks.runFundamentalAnalysis,
}));
vi.mock('@/entities/siglens-api-key/server/clientAnalysisStore', () => ({
    readClientAxisResult: mocks.own,
}));
vi.mock('@/features/agent-tools/server/tools/getCachedAnalysis', () => ({
    peekTechnicalCacheHit: mocks.peekTechnical,
}));
vi.mock('@/entities/news-article/server/newsAnalysisRunner', () => ({
    executeNewsAnalysis: mocks.news,
}));
vi.mock('@/entities/options-chain/server/optionsAnalysisRunner', () => ({
    executeOptionsAnalysis: mocks.options,
}));
vi.mock('@/entities/news-article/server/fetchLatestNews', () => ({
    fetchLatestNews: mocks.latestNews,
}));
vi.mock('@/entities/analysis/server/overallAxisInputs', () => ({
    isOptionsOiStale: () => true,
    loadFinancialsScorecardOrUndefined: async () => 'financials',
    loadOptionsSnapshotOrNull: mocks.snapshot,
}));
vi.mock(
    '@/entities/investor-flows/server/getOverallInvestorFlowsScorecard',
    () => ({ getOverallInvestorFlowsScorecard: async () => 'flows' })
);
vi.mock(
    '@/entities/market-expectations/api/resolveAnalysisMarketContext',
    () => ({ resolveAnalysisMarketContext: mocks.marketContext })
);
vi.mock('@/entities/analysis/server/overallPromptInputs', () => ({
    loadOverallPromptInputs: async () => ({
        technicalPriorAnalyses: ['technical'],
        overallPriorAnalyses: ['overall'],
        marketEvents: [],
    }),
}));
vi.mock('@/shared/api/market/getCachedMarketDataProvider', () => ({
    getCachedMarketDataProvider: () => mocks.provider,
}));
vi.mock('@/entities/ticker/server/loadInstrumentProfile', () => ({
    loadInstrumentProfile: mocks.instrument,
}));
vi.mock('@/app/api/v1/fundamentalPromptOptions', () => ({
    fundamentalPromptOptions: () => ({ symbol: 'AAPL' }),
}));

import { US_EQUITY_SESSION } from '@y0ngha/siglens-core';
import { prepareOverall } from '@/app/api/v1/clientAnalysisOverall';
import type { ClientAnalysisRequest } from '@/app/api/v1/clientAnalysisRequest';

const NOW = new Date('2026-12-23T06:00:00Z');
const MADE_AT = '2026-12-23T05:00:00.000Z';
const READY = { status: 'ready', state: 's' };
/** 3일이 안 남은 만기와 그다음 만기. 사이트의 종합 분석은 뒤의 것을 쓴다. */
const SNAPSHOT = {
    chains: [
        { expirationDate: '2026-12-24' },
        { expirationDate: '2027-01-15' },
    ],
};
const MISS = { status: 'miss_no_trigger' };
const cached = (result: string) => ({ status: 'cached', result });
const request: ClientAnalysisRequest = {
    symbol: 'AAPL',
    kind: 'overall',
    timeframe: '1Week',
    locale: 'en',
    principal: {
        keyId: 'k1',
        keyName: 'n',
        keyPrefix: 'slk_abcdef',
        userId: 'user-7',
        tier: 'member',
    },
    companyName: 'Apple Inc.',
    fmpSymbol: 'FMP',
    profile: 'us-equity',
    krxTickTable: undefined,
};

describe('prepareOverall', () => {
    beforeEach(() => {
        vi.useFakeTimers({ now: NOW });
        mocks.prepareOverallHandoff.mockReset().mockResolvedValue(READY);
        mocks.own.mockReset().mockResolvedValue(null);
        mocks.peekTechnical.mockReset().mockResolvedValue({
            cached: {
                result: { summary: 'site technical', analyzedAt: MADE_AT },
                lockedInfoDepth: [],
            },
        });
        mocks.runFundamentalAnalysis
            .mockReset()
            .mockResolvedValue(cached('site fundamental'));
        mocks.news.mockReset().mockResolvedValue(cached('site news'));
        mocks.options.mockReset().mockResolvedValue(cached('site options'));
        mocks.snapshot.mockReset().mockResolvedValue(SNAPSHOT);
        mocks.latestNews.mockReset().mockResolvedValue({
            articles: [],
            sources: [{ name: 'Naver', status: 'failed', count: 0 }],
        });
        mocks.marketContext.mockReset().mockResolvedValue(undefined);
        mocks.instrument.mockReset().mockResolvedValue({ kind: 'stock' });
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('사이트에 저장된 재료와 종합 분석의 나머지 입력을 core에 넘긴다', async () => {
        const prepared = await prepareOverall(request);
        expect(prepared).toEqual({
            status: 'prepared',
            handoff: READY,
            notes: expect.stringContaining(
                `- technical: stored on SIGLENS, made ${MADE_AT}\n- fundamental: stored on SIGLENS\n- news: stored on SIGLENS\n- options: stored on SIGLENS`
            ),
        });
        expect(mocks.prepareOverallHandoff).toHaveBeenCalledExactlyOnceWith({
            symbol: 'AAPL',
            companyName: 'Apple Inc.',
            timeframe: '1Week',
            fmpSymbol: 'FMP',
            tier: 'member',
            locale: 'en',
            assetClass: 'equity',
            currency: 'USD',
            krxTickTable: undefined,
            session: US_EQUITY_SESSION,
            marketDataProvider: mocks.provider,
            priorAnalyses: ['overall'],
            financialsScorecard: 'financials',
            investorFlowsScorecard: 'flows',
            optionsOiStale: true,
            now: NOW,
            technical: { summary: 'site technical', analyzedAt: MADE_AT },
            fundamental: 'site fundamental',
            news: 'site news',
            options: 'site options',
        });
    });

    it('시장 기대가 있으면 함께 넘긴다', async () => {
        mocks.marketContext.mockResolvedValue('expectations');
        await prepareOverall(request);
        expect(mocks.prepareOverallHandoff).toHaveBeenCalledWith(
            expect.objectContaining({ marketContext: 'expectations' })
        );
    });

    it('회원이 만든 분석이 사이트의 분석보다 먼저고, 만든 시각을 알린다', async () => {
        const savedAt = '2026-12-23T05:30:00.000Z';
        mocks.own.mockImplementation(
            async (userId: string, { kind }: { kind: string }) => ({
                savedAt,
                result: `${userId} ${kind}`,
            })
        );
        expect(await prepareOverall(request)).toMatchObject({
            notes: expect.stringContaining(
                `- news: yours, submitted ${savedAt}`
            ),
        });
        expect(mocks.prepareOverallHandoff).toHaveBeenCalledWith(
            expect.objectContaining({
                technical: 'user-7 technical',
                fundamental: 'user-7 fundamental',
                news: 'user-7 news',
                options: 'user-7 options',
            })
        );
        expect(mocks.own).toHaveBeenCalledWith('user-7', {
            symbol: 'AAPL',
            timeframe: '1Week',
            locale: 'en',
            kind: 'technical',
        });
        for (const lookup of [
            mocks.runFundamentalAnalysis,
            mocks.news,
            mocks.options,
        ])
            expect(lookup).not.toHaveBeenCalled();
    });

    describe('기술적 분석은 나중에 만든 것을 쓴다', () => {
        const mine = (savedAt: string) =>
            mocks.own.mockImplementation(
                async (_userId: string, { kind }: { kind: string }) =>
                    kind === 'technical' ? { savedAt, result: 'mine' } : null
            );
        const expectUsed = async (technical: unknown) => {
            await prepareOverall(request);
            expect(mocks.prepareOverallHandoff).toHaveBeenCalledWith(
                expect.objectContaining({ technical })
            );
        };

        it('사이트의 것이 더 새로우면 사이트의 것', async () => {
            mine('2026-12-23T04:59:59.000Z');
            await expectUsed({
                summary: 'site technical',
                analyzedAt: MADE_AT,
            });
        });

        it.each([
            ['사이트의 것이 더 오래됐으면', { analyzedAt: MADE_AT }],
            ['사이트의 것이 언제 만들어졌는지 모르면', {}],
        ])('%s 회원의 것', async (_name, result) => {
            mine('2026-12-23T05:00:01.000Z');
            mocks.peekTechnical.mockResolvedValue({
                cached: { result, lockedInfoDepth: [] },
            });
            await expectUsed('mine');
        });

        it.each([
            ['없으면', null],
            [
                '잠겨 있으면',
                {
                    cached: {
                        result: { analyzedAt: NOW.toISOString() },
                        lockedInfoDepth: ['riskLevel'],
                    },
                },
            ],
        ])('사이트의 것이 %s 회원의 것', async (_name, hit) => {
            mine(MADE_AT);
            mocks.peekTechnical.mockResolvedValue(hit);
            await expectUsed('mine');
        });
    });

    it('사이트의 분석은 캐시에서만 읽고 모델을 부르지 않는다', async () => {
        await prepareOverall(request);
        expect(mocks.runFundamentalAnalysis).toHaveBeenCalledWith(
            expect.objectContaining({
                skipEnqueueIfMiss: true,
                keyPolicy: 'byok-only',
            })
        );
        const readsCacheOnly = expect.objectContaining({
            cacheOnly: true,
            caller: { userId: 'user-7', tier: 'member', byokOnly: true },
        });
        expect(mocks.news).toHaveBeenCalledWith(readsCacheOnly);
        expect(mocks.options).toHaveBeenCalledWith(readsCacheOnly);
    });

    it('어디에도 없는 재료를 정해진 순서로 알리고 프롬프트를 만들지 않는다', async () => {
        mocks.peekTechnical.mockResolvedValue(null);
        mocks.runFundamentalAnalysis.mockResolvedValue(MISS);
        mocks.news.mockResolvedValue(MISS);
        mocks.options.mockResolvedValue(MISS);
        await expect(prepareOverall(request)).resolves.toEqual({
            status: 'axes_missing',
            missing: ['technical', 'fundamental', 'news', 'options'],
        });
        expect(mocks.prepareOverallHandoff).not.toHaveBeenCalled();
    });

    it.each([
        ['technical', mocks.peekTechnical, null],
        ['fundamental', mocks.runFundamentalAnalysis, MISS],
        ['news', mocks.news, MISS],
        ['options', mocks.options, MISS],
    ])(
        '%s 하나만 없어도 그것을 알리고 프롬프트를 만들지 않는다',
        async (axis, lookup, miss) => {
            lookup.mockResolvedValue(miss);
            await expect(prepareOverall(request)).resolves.toEqual({
                status: 'axes_missing',
                missing: [axis],
            });
            expect(mocks.prepareOverallHandoff).not.toHaveBeenCalled();
        }
    );

    it('등급 때문에 일부가 잠긴 기술적 분석은 재료로 쓰지 않는다', async () => {
        mocks.peekTechnical.mockResolvedValue({
            cached: { result: 'locked', lockedInfoDepth: ['riskLevel'] },
        });
        await expect(prepareOverall(request)).resolves.toEqual({
            status: 'axes_missing',
            missing: ['technical'],
        });
    });

    it('"깊은 생각"으로 만든 분석도 찾는다. 켤 수 없는 등급은 찾지 않는다', async () => {
        for (const lookup of [mocks.runFundamentalAnalysis, mocks.news])
            lookup.mockImplementation(async ({ reasoning }) =>
                reasoning ? cached('deep') : MISS
            );
        await prepareOverall(request);
        expect(mocks.prepareOverallHandoff).toHaveBeenCalledWith(
            expect.objectContaining({ fundamental: 'deep', news: 'deep' })
        );
        await expect(
            prepareOverall({
                ...request,
                principal: { ...request.principal, tier: 'free' },
            })
        ).resolves.toEqual({
            status: 'axes_missing',
            missing: ['fundamental', 'news'],
        });
    });

    describe('저장된 기사가 없으면', () => {
        beforeEach(() => {
            mocks.news.mockResolvedValue({ status: 'error', code: 'no_news' });
        });

        it('지금 가져올 기사가 있는 종목은 뉴스 분석부터 만들게 한다', async () => {
            mocks.latestNews.mockResolvedValue({
                articles: [{}],
                sources: [],
            });
            await expect(prepareOverall(request)).resolves.toEqual({
                status: 'axes_missing',
                missing: ['news'],
            });
        });

        it('새 기사도 찾지 못한 종목은 뉴스 없이 쓰고, 출처가 답하지 않았으면 그렇게 알린다', async () => {
            expect(await prepareOverall(request)).toMatchObject({
                notes: expect.stringContaining(
                    '- news: none, no article found (Naver did not answer)'
                ),
            });
            expect(mocks.prepareOverallHandoff).toHaveBeenCalledWith(
                expect.objectContaining({ news: null })
            );
        });
    });

    it.each([
        ['옵션 자료가 없으면', null],
        ['남은 만기가 없으면', { chains: [{ expirationDate: '2026-12-18' }] }],
    ])('%s 옵션 없이 쓴다', async (_name, snapshot) => {
        mocks.snapshot.mockResolvedValue(snapshot);
        expect(await prepareOverall(request)).toMatchObject({
            notes: expect.stringContaining('- options: none, '),
        });
        expect(mocks.prepareOverallHandoff).toHaveBeenCalledWith(
            expect.objectContaining({ options: null })
        );
        expect(mocks.options).not.toHaveBeenCalled();
    });

    it('옵션은 사이트의 종합 분석이 쓰는 만기부터, 없으면 모든 만기의 분석을 찾는다', async () => {
        mocks.options.mockImplementation(async ({ expirationDate }) =>
            expirationDate === 'all' ? cached('all expirations') : MISS
        );
        await prepareOverall(request);
        expect([
            ...new Set(
                mocks.options.mock.calls.map(
                    ([params]) => params.expirationDate
                )
            ),
        ]).toEqual(['2027-01-15', 'all']);
        expect(mocks.prepareOverallHandoff).toHaveBeenCalledWith(
            expect.objectContaining({ options: 'all expirations' })
        );
    });

    it('코인은 펀더멘털과 옵션을 찾지 않는다', async () => {
        await prepareOverall({
            ...request,
            symbol: 'BTCUSD',
            profile: 'crypto',
        });
        expect(mocks.prepareOverallHandoff).toHaveBeenCalledWith(
            expect.objectContaining({
                assetClass: 'crypto',
                fundamental: null,
                options: null,
            })
        );
        expect(
            mocks.prepareOverallHandoff.mock.lastCall?.[0]
        ).not.toHaveProperty('skipFundamental');
        expect(mocks.runFundamentalAnalysis).not.toHaveBeenCalled();
        expect(mocks.options).not.toHaveBeenCalled();
    });

    it('펀드는 펀더멘털만 빼고 쓴다. 회원이 예전에 만든 것도 쓰지 않는다', async () => {
        mocks.instrument.mockResolvedValue({ kind: 'leveraged_etf' });
        mocks.own.mockImplementation(async (_user, { kind }) =>
            kind === 'fundamental' ? { savedAt: MADE_AT, result: 'old' } : null
        );
        const prepared = await prepareOverall({
            ...request,
            symbol: '100000.KS',
            krxTickTable: 'etp',
        });
        expect(mocks.instrument).toHaveBeenCalledWith('100000.KS', 'etp');
        expect(mocks.prepareOverallHandoff).toHaveBeenCalledWith(
            expect.objectContaining({
                fundamental: null,
                skipFundamental: true,
                news: 'site news',
                options: 'site options',
            })
        );
        expect(prepared).toMatchObject({
            notes: expect.stringContaining(
                '- fundamental: none, a fund has no company fundamentals'
            ),
        });
        expect(mocks.runFundamentalAnalysis).not.toHaveBeenCalled();
    });
});
