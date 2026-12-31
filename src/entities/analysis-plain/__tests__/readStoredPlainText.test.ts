const { mockCallModel, mockIsE2E, mockResolveMarketProfile, lookedUp, stored } =
    vi.hoisted(() => ({
        mockResolveMarketProfile: vi.fn(async () => 'us-equity'),
        /** 저장소에서 찾은 키(찾은 순서대로). */
        lookedUp: [] as string[],
        mockCallModel: vi.fn(),
        mockIsE2E: vi.fn(() => false),
        /** 저장소 대역 — (프롬프트 버전, 로케일, 다이제스트)로 찾는 실제 표와 같은 키를 쓴다. */
        stored: new Map<string, string>(),
    }));

vi.mock('server-only', () => ({}));
vi.mock('@/shared/api/e2eEnv', async importOriginal => ({
    ...(await importOriginal<typeof import('@/shared/api/e2eEnv')>()),
    isE2E: mockIsE2E,
}));
vi.mock('@/shared/db/client', () => ({
    tryGetDatabaseClient: () => ({ db: {} }),
}));
vi.mock('../plainTextRepository', () => ({
    DrizzlePlainTextRepository: class {
        find = async (...key: string[]) => {
            lookedUp.push(key.join('|'));
            return stored.get(key.join('|')) ?? null;
        };
        insert = async (...args: string[]) => {
            stored.set(args.slice(0, 3).join('|'), args[3]);
        };
    },
}));
vi.mock('../plainGenerationCoordination', async importOriginal => ({
    ...(await importOriginal<
        typeof import('../plainGenerationCoordination')
    >()),
    hasPlainGenerationFailedRecently: async () => false,
    markPlainGenerationFailed: async () => undefined,
    tryAcquirePlainGenerationLock: async () => ({
        status: 'acquired',
        release: async () => undefined,
    }),
}));
vi.mock('../server/plainModel', () => ({
    tryReadPlainModelConfig: () => ({
        model: 'deepseek-v4.1-flash',
        serverApiKey: 'test-key',
    }),
}));
vi.mock('@/entities/llm-provider/api/router', () => ({
    callAiProviderRouter: mockCallModel,
}));
vi.mock('@/entities/ticker/lib/resolveMarketProfile', () => ({
    resolveMarketProfile: mockResolveMarketProfile,
}));

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { rewriteToPlainLanguage } from '../api';
import { resolvePriceAsOf } from '../server/currentPrice';
import { __resetPlainFlightsForTests } from '../server/plainFlights';
import { readStoredPlainText } from '../server/readStoredPlainText';

/** 장이 닫힌 새벽(뉴욕 1시)에 만든 종합 분석. 봉 시각을 싣지 않는다. */
const MADE_AT = '2026-12-22T06:03:52.362Z';
const ANALYSIS = {
    headlineKo: '애플은 340.56달러와 345.63달러 사이에 있어요.',
    technicalBulletsKo: ['종가 342.01달러는 20일 평균 위에 있어요.'],
    analyzedAt: MADE_AT,
};
const PLAIN = '12월 21일 종가 기준 애플 주가는 342.01달러입니다.';

/** 분석을 만든 요청이 하는 일(`readerViews.withPlainLanguage`)과 같은 인자로 쉬운 글을 만들고 저장한다. */
const generate = async (locale: 'ko' | 'en' = 'ko') =>
    rewriteToPlainLanguage(
        ANALYSIS,
        'AAPL',
        locale,
        'USD',
        342.01,
        await resolvePriceAsOf('AAPL', locale, ANALYSIS)
    );

describe('readStoredPlainText', () => {
    beforeEach(() => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date(MADE_AT));
        stored.clear();
        lookedUp.length = 0;
        mockResolveMarketProfile.mockClear();
        __resetPlainFlightsForTests();
        mockIsE2E.mockReturnValue(false);
        mockCallModel.mockReset();
        mockCallModel.mockResolvedValue(PLAIN);
    });
    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('분석을 만들 때 저장한 쉬운 글을 찾고, 모델은 다시 부르지 않는다', async () => {
        await generate();
        mockCallModel.mockClear();

        await expect(readStoredPlainText(ANALYSIS, 'AAPL', 'ko')).resolves.toBe(
            PLAIN
        );
        expect(mockCallModel).not.toHaveBeenCalled();
    });

    it('장이 열린 뒤에 다시 봐도 찾는다 — 지금의 장 상태는 키에 들어가지 않는다', async () => {
        await generate();
        // 같은 날 뉴욕 정규장 중(10시 30분). 문구는 "12월 22일 장중"으로 바뀌어 있다.
        vi.setSystemTime(new Date('2026-12-22T15:30:00.000Z'));

        await expect(readStoredPlainText(ANALYSIS, 'AAPL', 'ko')).resolves.toBe(
            PLAIN
        );
    });

    it('첫 글이 실패해 장이 끝난 뒤 다시 만든 글도 찾는다', async () => {
        // 정규장 중에 분석이 나왔고, 마감 뒤 같은 분석을 다시 연 요청이 쉬운 글을 만들었다.
        const intraday = {
            ...ANALYSIS,
            analyzedAt: '2026-12-22T15:30:00.000Z',
        };
        vi.setSystemTime(new Date('2026-12-22T22:00:00.000Z'));
        await rewriteToPlainLanguage(
            intraday,
            'AAPL',
            'ko',
            'USD',
            342.01,
            await resolvePriceAsOf('AAPL', 'ko', intraday)
        );

        await expect(readStoredPlainText(intraday, 'AAPL', 'ko')).resolves.toBe(
            PLAIN
        );
    });

    it('만들 때 쓴 현재가는 키에 들어가지 않는다', async () => {
        await generate();

        // 읽는 쪽은 시세를 모른다. 그래도 같은 글을 찾는다.
        await expect(
            readStoredPlainText({ ...ANALYSIS }, 'AAPL', 'ko')
        ).resolves.toBe(PLAIN);
    });

    it.each([
        ['다른 언어', ANALYSIS, 'en'],
        [
            '내용이 다른 분석',
            { ...ANALYSIS, headlineKo: '애플은 오르고 있어요.' },
            'ko',
        ],
    ] as const)(
        '%s의 글은 돌려주지 않는다',
        async (_label, analysis, locale) => {
            await generate();

            await expect(
                readStoredPlainText(analysis, 'AAPL', locale)
            ).resolves.toBeNull();
        }
    );

    it.each([
        ['봉 시각이 없는', ANALYSIS, 0],
        [
            '봉 시각이 있는',
            // 2026-12-21(월) 일봉. 분석 시각에는 그날 장이 이미 마감됐다.
            {
                ...ANALYSIS,
                dataAsOf: { barTime: Date.UTC(2026, 11, 21) / 1000 },
            },
            1,
        ],
    ])(
        '%s 분석도 글을 만든 쪽과 같은 키로 찾고, 시장 프로필은 그 문구를 쓸 때만 조회한다(%#)',
        async (_label, analysis, profileLookups) => {
            await rewriteToPlainLanguage(
                analysis,
                'AAPL',
                'ko',
                'USD',
                342.01,
                await resolvePriceAsOf('AAPL', 'ko', analysis)
            );
            const writtenKeys = [...stored.keys()];
            expect(writtenKeys).toHaveLength(1);
            lookedUp.length = 0;
            mockResolveMarketProfile.mockClear();

            await expect(
                readStoredPlainText(analysis, 'AAPL', 'ko')
            ).resolves.toBe(PLAIN);
            expect(lookedUp).toEqual(writtenKeys);
            expect(mockResolveMarketProfile).toHaveBeenCalledTimes(
                profileLookups
            );
        }
    );

    it('저장된 글이 없으면 만들지 않고 null이다', async () => {
        await expect(
            readStoredPlainText(ANALYSIS, 'AAPL', 'ko')
        ).resolves.toBeNull();
        expect(mockCallModel).not.toHaveBeenCalled();
    });

    it('산문이 없는 값이면 null이다', async () => {
        await expect(readStoredPlainText({}, 'AAPL', 'ko')).resolves.toBeNull();
    });

    it('E2E는 저장소를 읽지 않는다', async () => {
        await generate();
        mockIsE2E.mockReturnValue(true);

        await expect(
            readStoredPlainText(ANALYSIS, 'AAPL', 'ko')
        ).resolves.toBeNull();
    });
});
