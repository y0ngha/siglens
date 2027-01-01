/** 종류마다 사이트의 분석과 같은 입력을 core에 넘기는지, 만들 수 없는 이유를 구분해 알리는지 본다. */
const core = vi.hoisted(() => ({
    prepareAnalysisHandoff: vi.fn(),
    prepareNewsHandoff: vi.fn(),
    prepareOptionsHandoff: vi.fn(),
    prepareFundamentalHandoff: vi.fn(),
    prepareFinancialsHandoff: vi.fn(),
    prepareCongressHandoff: vi.fn(),
    prepareInvestorFlowsHandoff: vi.fn(),
}));
const inputs = vi.hoisted(() => ({
    technical: vi.fn(),
    news: vi.fn(),
    snapshot: vi.fn(),
    fundamental: vi.fn(),
    instrument: vi.fn(),
    flows: vi.fn(),
    overall: vi.fn(),
    latestNews: vi.fn(),
    oiStale: vi.fn(),
    congressProvider: {},
    financialsProvider: {},
    flowsProvider: {},
}));
vi.mock('@y0ngha/siglens-core', async importOriginal => ({
    ...(await importOriginal<typeof import('@y0ngha/siglens-core')>()),
    ...core,
}));
vi.mock('@/shared/api/publicApiEnabled', () => ({
    isPublicApiEnabled: () => false,
}));
vi.mock('@/app/api/v1/technicalPromptOptions', () => ({
    loadTechnicalPromptOptions: inputs.technical,
}));
vi.mock('@/entities/ticker/server/loadInstrumentProfile', () => ({
    loadInstrumentProfile: inputs.instrument,
}));
vi.mock('@/app/api/v1/fundamentalPromptOptions', () => ({
    fundamentalPromptOptions: inputs.fundamental,
}));
vi.mock('@/app/api/v1/clientAnalysisOverall', () => ({
    prepareOverall: inputs.overall,
}));
vi.mock('@/entities/news-article/server/newsAnalysisRunner', () => ({
    loadNewsPromptOptions: inputs.news,
}));
vi.mock('@/entities/news-article/server/fetchLatestNews', () => ({
    fetchLatestNews: inputs.latestNews,
}));
vi.mock('@/entities/analysis/server/overallAxisInputs', () => ({
    isOptionsOiStale: inputs.oiStale,
}));
vi.mock('@/entities/options-chain/server/optionsDataCache', () => ({
    fetchOptionsSnapshot: inputs.snapshot,
}));
vi.mock(
    '@/entities/investor-flows/server/getInvestorFlowsCachedProvider',
    () => ({ investorFlowsCachedProvider: inputs.flowsProvider })
);
vi.mock(
    '@/entities/investor-flows/server/getInvestorFlowsEvaluationOptions',
    () => ({ getInvestorFlowsEvaluationOptions: inputs.flows })
);
vi.mock('@/shared/api/fmp/getCongressTradesProvider', () => ({
    getCongressTradesProvider: () => inputs.congressProvider,
}));
vi.mock('@/shared/api/fmp/getFinancialStatementsProvider', () => ({
    getFinancialStatementsProvider: () => inputs.financialsProvider,
}));

import { prepareClientAnalysis } from '@/app/api/v1/clientAnalysisPrepare';
import type { ClientAnalysisRequest } from '@/app/api/v1/clientAnalysisRequest';
import type { ClientAnalysisKind } from '@/shared/lib/clientAnalysisKinds';

const READY = { status: 'ready', state: 's', dataAsOf: {} };
const SNAPSHOT = { symbol: 'AAPL', chains: [] };
const publishedAt = '2026-12-23T01:00:00Z';
const STORED_ARTICLE = {
    id: 'stored',
    titleEn: 'stored',
    publishedAt,
    card: {},
};
const FRESH_ARTICLE = { id: 'fresh', titleEn: 'fresh', publishedAt };

const request = (
    override: Partial<ClientAnalysisRequest> = {}
): ClientAnalysisRequest => ({
    symbol: 'AAPL',
    kind: 'technical',
    timeframe: '1Day',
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
    ...override,
});
const prepare = (override: Partial<ClientAnalysisRequest>) =>
    prepareClientAnalysis(request(override), '[tag]');

describe('prepareClientAnalysis', () => {
    beforeEach(() => {
        for (const prepareHandoff of Object.values(core))
            prepareHandoff.mockReset().mockResolvedValue(READY);
        inputs.technical.mockReset().mockResolvedValue({ from: 'technical' });
        inputs.news.mockReset().mockResolvedValue({
            from: 'news',
            news: [STORED_ARTICLE],
        });
        inputs.latestNews.mockReset().mockResolvedValue({
            articles: [
                FRESH_ARTICLE,
                { ...STORED_ARTICLE, titleEn: 'renamed' },
            ],
            sources: [
                { name: 'FMP', status: 'ok', count: 2 },
                { name: 'Naver', status: 'failed', count: 0 },
            ],
        });
        inputs.oiStale.mockReset().mockReturnValue(false);
        inputs.instrument.mockReset().mockResolvedValue({ kind: 'stock' });
        inputs.fundamental.mockReset().mockReturnValue({ from: 'fundamental' });
        inputs.snapshot.mockReset().mockResolvedValue(SNAPSHOT);
        inputs.flows.mockReset().mockResolvedValue({
            market: 'us',
            includeFinraData: true,
            includeExchangeLists: false,
            squeezeContext: { bars: [] },
        });
        inputs.overall.mockReset().mockResolvedValue({
            status: 'prepared',
            handoff: READY,
            notes: 'inputs',
        });
    });

    it('기술적 분석은 서버 생성과 같은 옵션을 쓴다', async () => {
        await expect(prepare({})).resolves.toBe(READY);
        expect(inputs.technical).toHaveBeenCalledWith({
            ...request(),
            logTag: '[tag]',
        });
        expect(core.prepareAnalysisHandoff).toHaveBeenCalledWith(
            'AAPL',
            'Apple Inc.',
            '1Day',
            'FMP',
            { from: 'technical' }
        );
    });

    it.each<[ClientAnalysisKind, keyof typeof core, object]>([
        [
            'options',
            'prepareOptionsHandoff',
            {
                symbol: 'AAPL',
                companyName: 'Apple Inc.',
                locale: 'en',
                snapshot: SNAPSHOT,
                expirationDate: 'all',
            },
        ],
        ['fundamental', 'prepareFundamentalHandoff', { from: 'fundamental' }],
        [
            'financials',
            'prepareFinancialsHandoff',
            {
                symbol: 'AAPL',
                locale: 'en',
                tier: 'member',
                dataProvider: inputs.financialsProvider,
            },
        ],
        [
            'congress',
            'prepareCongressHandoff',
            {
                symbol: 'AAPL',
                locale: 'en',
                tier: 'member',
                dataProvider: inputs.congressProvider,
            },
        ],
        [
            'investorFlows',
            'prepareInvestorFlowsHandoff',
            {
                symbol: 'AAPL',
                locale: 'en',
                dataProvider: inputs.flowsProvider,
                includeFinraData: true,
                includeExchangeLists: false,
                squeezeContext: { bars: [] },
            },
        ],
    ])('%s은 사이트와 같은 입력으로 준비한다', async (kind, fn, options) => {
        await expect(prepare({ kind })).resolves.toBe(READY);
        expect(core[fn]).toHaveBeenCalledExactlyOnceWith(options);
    });

    it.each<[ClientAnalysisKind, keyof typeof core, object, string]>([
        [
            'news',
            'prepareNewsHandoff',
            { status: 'error', code: 'no_news' },
            'no_news',
        ],
        [
            'options',
            'prepareOptionsHandoff',
            { status: 'no_chains_error' },
            'no_options_chains',
        ],
        [
            'fundamental',
            'prepareFundamentalHandoff',
            { status: 'error' },
            'fetch_failed',
        ],
        [
            'financials',
            'prepareFinancialsHandoff',
            { status: 'error' },
            'fetch_failed',
        ],
        [
            'congress',
            'prepareCongressHandoff',
            { status: 'no_trades' },
            'no_trades',
        ],
        [
            'congress',
            'prepareCongressHandoff',
            { status: 'error' },
            'fetch_failed',
        ],
        [
            'investorFlows',
            'prepareInvestorFlowsHandoff',
            { status: 'no_data' },
            'no_data',
        ],
        [
            'investorFlows',
            'prepareInvestorFlowsHandoff',
            { status: 'error' },
            'fetch_failed',
        ],
    ])('%s을 만들 수 없으면 이유를 알린다', async (kind, fn, result, code) => {
        core[fn].mockResolvedValue(result);
        await expect(prepare({ kind })).resolves.toMatchObject({
            ok: false,
            status: 422,
            code: 'analysis_failed',
            details: { code },
        });
    });

    it('뉴스는 지금 가져온 기사를 저장된 기사 앞에 싣고, 겹치는 기사는 한 번만 싣는다', async () => {
        await expect(prepare({ kind: 'news' })).resolves.toEqual({
            ...READY,
            notes: 'Articles in it: 1 fresh ones without a label, 1 labelled by SIGLENS. Found at the sources just now: FMP 2, Naver did not answer. The newest ones of each are used.',
        });
        expect(core.prepareNewsHandoff).toHaveBeenCalledExactlyOnceWith({
            from: 'news',
            tier: 'member',
            news: [FRESH_ARTICLE, STORED_ARTICLE],
        });
        expect(inputs.latestNews).toHaveBeenCalledExactlyOnceWith({
            symbol: 'AAPL',
            profile: 'us-equity',
            fmpSymbol: 'FMP',
            includeUnofficial: true,
        });
    });

    it('미결제약정이 비어 있는 옵션 자료는 그 한계를 함께 알린다', async () => {
        inputs.oiStale.mockReturnValue(true);
        await expect(prepare({ kind: 'options' })).resolves.toMatchObject({
            status: 'ready',
            notes: expect.stringContaining('open interest'),
        });
    });

    it('옵션 자료가 없으면 core를 부르지 않고 알린다', async () => {
        inputs.snapshot.mockResolvedValue(null);
        await expect(prepare({ kind: 'options' })).resolves.toMatchObject({
            details: { code: 'no_options_chains' },
        });
        expect(core.prepareOptionsHandoff).not.toHaveBeenCalled();
    });

    it.each<ClientAnalysisKind>([
        'options',
        'fundamental',
        'financials',
        'congress',
        'investorFlows',
    ])('코인에는 %s 분석이 없다', async kind => {
        await expect(
            prepare({ kind, symbol: 'BTCUSD', profile: 'crypto' })
        ).resolves.toMatchObject({ details: { code: 'not_for_crypto' } });
    });

    it('펀드에는 펀더멘털 분석이 없다', async () => {
        inputs.instrument.mockResolvedValue({ kind: 'etn' });
        await expect(
            prepare({ kind: 'fundamental', symbol: 'FNGU' })
        ).resolves.toMatchObject({ details: { code: 'not_for_funds' } });
        expect(inputs.instrument).toHaveBeenCalledWith(
            'FNGU',
            request().krxTickTable
        );
        expect(core.prepareFundamentalHandoff).not.toHaveBeenCalled();
    });

    it.each<ClientAnalysisKind>(['technical', 'news', 'overall'])(
        '코인도 %s 분석은 만든다',
        async kind => {
            await expect(
                prepare({ kind, symbol: 'BTCUSD', profile: 'crypto' })
            ).resolves.toMatchObject(READY);
        }
    );

    describe('종합 분석', () => {
        it('재료의 출처를 프롬프트와 함께 준다', async () => {
            await expect(prepare({ kind: 'overall' })).resolves.toEqual({
                ...READY,
                notes: 'inputs',
            });
        });

        it('모자란 재료를 이름으로 알린다', async () => {
            inputs.overall.mockResolvedValue({
                status: 'axes_missing',
                missing: ['technical', 'news'],
            });
            await expect(prepare({ kind: 'overall' })).resolves.toMatchObject({
                ok: false,
                status: 422,
                code: 'analysis_inputs_missing',
                message: expect.stringContaining('technical, news'),
                details: { missing: ['technical', 'news'] },
            });
        });

        it('쓸 수 없는 시간대는 재료를 찾기 전에 거절한다', async () => {
            await expect(
                prepare({
                    kind: 'overall',
                    timeframe: '1Week',
                    principal: { ...request().principal, tier: 'free' },
                })
            ).resolves.toMatchObject({
                status: 403,
                code: 'timeframe_not_allowed',
                details: { tier: 'free', allowedTimeframes: ['1Day'] },
            });
            expect(inputs.overall).not.toHaveBeenCalled();
        });
    });
});
