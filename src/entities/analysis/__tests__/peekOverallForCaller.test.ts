const { mockPeek, mockResolveTier, mockIsE2E, mockReadPlain } = vi.hoisted(
    () => ({
        mockPeek: vi.fn(),
        mockReadPlain: vi.fn(),
        mockResolveTier: vi.fn(),
        mockIsE2E: vi.fn(() => false),
    })
);
vi.mock('@/entities/analysis-plain/server/readStoredPlainText', () => ({
    readStoredPlainText: mockReadPlain,
}));
vi.mock('server-only', () => ({}));
const { mockPeekOptions } = vi.hoisted(() => ({
    mockPeekOptions: vi.fn(async (..._args: unknown[]) => ({})),
}));
// 상품 종류는 진짜 `loadStoredInstrumentProfile`로 정한다. 그 입력(저장된 이름, 캐시된 값, 크립토 목록)만 가짜다.
const m = vi.hoisted(() => ({
    storedName: vi.fn(),
    etfFlag: vi.fn(),
    listing: vi.fn(),
    cryptoMembership: vi.fn(),
    // 심볼마다 캐시 항목을 만들거나 공급자 조회와 번역을 시작하는 읽기. 하나도 불리면 안 된다.
    forbidden: vi.fn(),
}));
vi.mock('@/entities/ticker/server/assetInfoPersistence', () => ({
    readFromDatabase: m.storedName,
}));
vi.mock('@/entities/ticker/server/resolveUsEtfFlag', () => ({
    peekUsEtfFlag: m.etfFlag,
    resolveUsEtfFlag: m.forbidden,
}));
vi.mock('@/entities/ticker/server/resolveKrxTickTable', () => ({
    peekKrxTickTable: m.listing,
    resolveKrxTickTable: m.forbidden,
}));
vi.mock('@/entities/ticker/server/fmpCryptoMembership', () => ({
    fmpCryptoMembership: m.cryptoMembership,
}));
vi.mock('@/entities/ticker/server/getAssetInfo', () => ({
    getAssetInfo: m.forbidden,
}));
vi.mock('@/entities/ticker/server/getAssetInfoStatic', () => ({
    getAssetInfoStatic: m.forbidden,
}));
vi.mock('next/cache', async importOriginal => ({
    ...(await importOriginal<typeof import('next/cache')>()),
    unstable_cache: m.forbidden,
}));
vi.mock('@/entities/market-expectations/api/resolvePeekMarketOptions', () => ({
    resolvePeekMarketOptions: mockPeekOptions,
}));

vi.mock('@y0ngha/siglens-core', async importOriginal => ({
    ...(await importOriginal<typeof import('@y0ngha/siglens-core')>()),
    peekOverallAnalysisCache: mockPeek,
}));
vi.mock('@/entities/auth/server/resolveCallerTier', () => ({
    resolveCallerTier: mockResolveTier,
}));
vi.mock('@/shared/api/e2eEnv', async importOriginal => ({
    ...(await importOriginal<typeof import('@/shared/api/e2eEnv')>()),
    isE2E: mockIsE2E,
}));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { peekOverallForCaller } from '../server/peekOverallForCaller';

const PEEK_OPTIONS = {
    marketContext: {
        events: [
            {
                label: 'FOMC 금리 결정',
                at: '2026-12-11T19:00:00.000Z',
                outcomes: [{ name: '동결', prob: 0.9 }],
                sourceKind: 'futures' as const,
            },
        ],
    },
    assetClass: 'equity' as const,
};
const RESULT = { headlineKo: '저장된 종합' };
const MISS = { result: null, plain: null };
const VALID = {
    symbol: 'aapl',
    timeframe: '1Day',
    modelId: 'deepseek-v4.1-flash',
    reasoning: true,
    locale: 'ko',
};

describe('peekOverallForCaller', () => {
    beforeEach(() => {
        mockPeek.mockReset();
        mockResolveTier.mockReset();
        mockReadPlain.mockReset();
        mockReadPlain.mockResolvedValue(null);
        mockIsE2E.mockReturnValue(false);
        m.storedName.mockReset().mockResolvedValue(null);
        m.etfFlag.mockReset().mockResolvedValue(undefined);
        m.listing.mockReset().mockResolvedValue(undefined);
        m.cryptoMembership.mockReset().mockResolvedValue(null);
        m.forbidden.mockReset();
    });

    it('엿보기 키를 쓰는 쪽과 같게 맞춘다 — 대문자 심볼, 실제 tier, tier로 거른 깊은 생각, 로케일', async () => {
        mockResolveTier.mockResolvedValue('member');
        mockPeek.mockResolvedValue(RESULT);

        await expect(peekOverallForCaller(VALID)).resolves.toEqual({
            result: RESULT,
            plain: null,
        });
        expect(mockPeek).toHaveBeenCalledWith(
            'AAPL',
            'AAPL',
            '1Day',
            'deepseek-v4.1-flash',
            true,
            'member',
            undefined,
            'ko',
            {}
        );
    });

    it.each([
        ['이름이 펀드라고 말하는', 'SPY', 'SPDR S&P 500 ETF Trust', undefined],
        ['캐시된 ETF 여부로 아는', 'GBTC', 'Grayscale Bitcoin Trust', true],
    ])(
        '%s 펀드면 맥락과 함께 펀더멘털 축을 뺀 키를 읽는다',
        async (_label, symbol, name, isEtf) => {
            mockResolveTier.mockResolvedValue('free');
            mockPeek.mockResolvedValue(null);
            mockPeekOptions.mockResolvedValueOnce(PEEK_OPTIONS);
            m.storedName.mockResolvedValue({ symbol, name });
            m.etfFlag.mockResolvedValue(isEtf);

            await peekOverallForCaller({ ...VALID, symbol });

            expect(mockPeek.mock.lastCall?.at(-1)).toEqual({
                ...PEEK_OPTIONS,
                skipFundamental: true,
            });
            expect(m.forbidden).not.toHaveBeenCalled();
        }
    );

    it('한국 상장은 캐시된 상장 유형으로 펀드를 안다', async () => {
        mockResolveTier.mockResolvedValue('free');
        mockPeek.mockResolvedValue(null);
        m.listing.mockResolvedValue('etp');

        await peekOverallForCaller({ ...VALID, symbol: '069500.KS' });

        expect(mockPeekOptions).toHaveBeenLastCalledWith(
            '069500.KS',
            'kr-equity'
        );
        expect(mockPeek.mock.lastCall?.at(-1)).toEqual({
            skipFundamental: true,
        });
    });

    it.each([
        ['회사', 'AAPL', 'Apple Inc.', null],
        ['코인', 'BTCUSD', 'Bitcoin', { name: 'Bitcoin' }],
    ])('%s는 옵션 없는 키를 읽는다', async (_label, symbol, name, listed) => {
        mockResolveTier.mockResolvedValue('free');
        mockPeek.mockResolvedValue(null);
        m.storedName.mockResolvedValue({ symbol, name });
        m.cryptoMembership.mockResolvedValue(listed);

        await peekOverallForCaller({ ...VALID, symbol });

        expect(mockPeek.mock.lastCall?.at(-1)).toEqual({});
    });

    it('모르는 심볼을 보내도 종목 조회, 번역, 심볼별 캐시 항목을 만들지 않는다', async () => {
        mockResolveTier.mockResolvedValue('free');
        mockPeek.mockResolvedValue(null);
        const fetchSpy = vi
            .spyOn(globalThis, 'fetch')
            .mockRejectedValue(new Error('network must not be used'));

        await expect(
            peekOverallForCaller({ ...VALID, symbol: 'ZZQQX' })
        ).resolves.toEqual(MISS);

        expect(mockPeek.mock.lastCall?.at(-1)).toEqual({});
        expect(m.forbidden).not.toHaveBeenCalled();
        expect(fetchSpy).not.toHaveBeenCalled();
        fetchSpy.mockRestore();
    });

    it('저장된 분석이 있으면 함께 저장된 쉬운 글도 돌려준다', async () => {
        mockResolveTier.mockResolvedValue('free');
        mockPeek.mockResolvedValue(RESULT);
        mockReadPlain.mockResolvedValue('쉬운 글');

        await expect(peekOverallForCaller(VALID)).resolves.toEqual({
            result: RESULT,
            plain: '쉬운 글',
        });
        // 저장할 때와 같은 심볼·로케일이어야 같은 키로 찾는다.
        expect(mockReadPlain).toHaveBeenCalledWith(RESULT, 'AAPL', 'ko');
    });

    it('저장된 분석이 없으면 쉬운 글을 찾지 않는다', async () => {
        mockResolveTier.mockResolvedValue('free');
        mockPeek.mockResolvedValue(null);

        await expect(peekOverallForCaller(VALID)).resolves.toEqual(MISS);
        expect(mockReadPlain).not.toHaveBeenCalled();
    });

    it('맥락이 있으면 대문자 심볼로 만든 맥락·자산 종류를 core에 넘긴다', async () => {
        mockResolveTier.mockResolvedValue('free');
        mockPeek.mockResolvedValue(null);
        mockPeekOptions.mockResolvedValueOnce(PEEK_OPTIONS);

        await peekOverallForCaller(VALID);

        expect(mockPeekOptions).toHaveBeenCalledWith('AAPL', 'us-equity');
        expect(mockPeek).toHaveBeenCalledWith(
            'AAPL',
            'AAPL',
            '1Day',
            'deepseek-v4.1-flash',
            false,
            'free',
            undefined,
            'ko',
            PEEK_OPTIONS
        );
    });

    it('회원의 분봉은 실제 tier로 엿봐 비회원 기본값 때문에 비지 않는다', async () => {
        mockResolveTier.mockResolvedValue('member');
        mockPeek.mockResolvedValue(RESULT);

        await peekOverallForCaller({ ...VALID, timeframe: '1Hour' });

        expect(mockPeek).toHaveBeenCalledWith(
            'AAPL',
            'AAPL',
            '1Hour',
            'deepseek-v4.1-flash',
            true,
            'member',
            undefined,
            'ko',
            {}
        );
    });

    it('비회원·무료는 깊은 생각을 보내도 끈 키를 읽는다', async () => {
        mockResolveTier.mockResolvedValue('free');
        mockPeek.mockResolvedValue(null);

        await peekOverallForCaller(VALID);

        expect(mockPeek).toHaveBeenCalledWith(
            'AAPL',
            'AAPL',
            '1Day',
            'deepseek-v4.1-flash',
            false,
            'free',
            undefined,
            'ko',
            {}
        );
    });

    it.each([
        ['심볼 형식', { symbol: '../x' }],
        ['심볼 길이', { symbol: 'A'.repeat(17) }],
        ['봉 주기', { timeframe: '7Min' }],
        ['모델', { modelId: 'not-a-model' }],
        ['로케일', { locale: 'fr' }],
    ])('%s가 어긋나면 I/O 없이 null이다', async (_label, patch) => {
        await expect(
            peekOverallForCaller({ ...VALID, ...patch })
        ).resolves.toEqual(MISS);
        expect(mockResolveTier).not.toHaveBeenCalled();
        expect(mockPeek).not.toHaveBeenCalled();
    });

    it('E2E는 엿보지 않는다(받기 버튼 시나리오 유지)', async () => {
        mockIsE2E.mockReturnValue(true);

        await expect(peekOverallForCaller(VALID)).resolves.toEqual(MISS);
        expect(mockPeek).not.toHaveBeenCalled();
    });

    it('읽기 오류는 던지지 않고 null이다(호출부는 받기 버튼)', async () => {
        mockResolveTier.mockResolvedValue('free');
        mockPeek.mockRejectedValue(new Error('redis down'));
        const errorSpy = vi
            .spyOn(console, 'error')
            .mockImplementation(() => {});

        await expect(peekOverallForCaller(VALID)).resolves.toEqual(MISS);
        expect(errorSpy).toHaveBeenCalledWith(
            '[peekOverallForCaller] degraded to null',
            expect.objectContaining({ name: 'Error' })
        );
        errorSpy.mockRestore();
    });
});
