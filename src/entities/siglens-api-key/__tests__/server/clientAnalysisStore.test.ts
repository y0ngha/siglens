const { mockGetRedisClient } = vi.hoisted(() => ({
    mockGetRedisClient: vi.fn(),
}));
vi.mock('@/shared/cache/redisClient', () => ({
    getRedisClient: mockGetRedisClient,
}));

import type {
    AnalysisResponse,
    NewsAnalysisResponse,
} from '@y0ngha/siglens-core';
import {
    readClientAnalysis,
    readClientAxisResult,
    saveClientAnalysis,
    saveClientAxisResult,
    type ClientAnalysisRecord,
} from '@/entities/siglens-api-key/server/clientAnalysisStore';
import { PUBLIC_API_CLIENT_ANALYSIS } from '@/shared/config/publicApi';

const record: ClientAnalysisRecord = {
    symbol: 'AAPL',
    kind: 'technical',
    timeframe: '1Day',
    locale: 'ko',
    state: 'opaque',
};
const redis = { get: vi.fn(), set: vi.fn() };

describe('clientAnalysisStore', () => {
    beforeEach(() => {
        redis.get.mockReset().mockResolvedValue(null);
        redis.set.mockReset().mockResolvedValue('OK');
        mockGetRedisClient.mockReset().mockReturnValue(redis);
    });

    it('회원 id와 새 id로 만든 키에 만료 시간을 걸어 저장한다', async () => {
        const id = await saveClientAnalysis('user-7', record);
        expect(redis.set).toHaveBeenCalledExactlyOnceWith(
            `siglens-api:client-analysis:user-7:${id}`,
            record,
            { ex: PUBLIC_API_CLIENT_ANALYSIS.stateTtlSeconds }
        );
        expect(await saveClientAnalysis('user-7', record)).not.toBe(id);
    });

    it('같은 회원의 키로만 읽는다', async () => {
        redis.get.mockResolvedValue(record);
        await expect(readClientAnalysis('user-8', 'some-id')).resolves.toEqual(
            record
        );
        expect(redis.get).toHaveBeenCalledExactlyOnceWith(
            'siglens-api:client-analysis:user-8:some-id'
        );
    });

    it.each([{ fmpSymbol: '^SPX' }, { fmpSymbol: undefined }])(
        '공급자 심볼은 있어도 없어도 읽는다: %o',
        async extra => {
            const stored = { ...record, ...extra };
            redis.get.mockResolvedValue(stored);
            await expect(readClientAnalysis('user-7', 'id')).resolves.toEqual(
                stored
            );
        }
    );

    it.each([
        ['없는 기록', null],
        ['객체가 아닌 값', 'opaque'],
        ['종목이 없는 기록', { ...record, symbol: undefined }],
        ['모르는 종류', { ...record, kind: 'chat' }],
        ['모르는 시간대', { ...record, timeframe: '3Day' }],
        ['언어가 없는 기록', { ...record, locale: undefined }],
        ['모르는 언어', { ...record, locale: 'xx' }],
        ['상태가 없는 기록', { ...record, state: undefined }],
        ['문자열이 아닌 공급자 심볼', { ...record, fmpSymbol: 7 }],
    ])('%s은 null로 읽는다', async (_name, stored) => {
        redis.get.mockResolvedValue(stored);
        await expect(readClientAnalysis('user-7', 'id')).resolves.toBeNull();
    });

    it('Redis가 없거나 실패하면 던진다', async () => {
        redis.set.mockRejectedValue(new Error('down'));
        redis.get.mockRejectedValue(new Error('down'));
        await expect(saveClientAnalysis('user-7', record)).rejects.toThrow(
            'down'
        );
        await expect(readClientAnalysis('user-7', 'id')).rejects.toThrow(
            'down'
        );
        mockGetRedisClient.mockReturnValue(null);
        await expect(saveClientAnalysis('user-7', record)).rejects.toThrow(
            'unavailable'
        );
        await expect(readClientAnalysis('user-7', 'id')).rejects.toThrow(
            'unavailable'
        );
    });

    describe('종합 분석의 재료', () => {
        const news = {
            symbol: 'AAPL',
            kind: 'news',
            timeframe: '1Week',
            locale: 'en',
        } as const;
        // 저장소는 내용을 들여다보지 않는다.
        const result = { currentDriverKo: '' } as NewsAnalysisResponse;

        const record = { savedAt: '2026-12-23T06:00:00.000Z', result };

        it('회원, 종류, 종목, 언어로 나눈 키에 만든 시각과 함께 둔다', async () => {
            vi.useFakeTimers({ now: new Date(record.savedAt) });
            await saveClientAxisResult('user-7', news, result);
            vi.useRealTimers();
            expect(redis.set).toHaveBeenCalledExactlyOnceWith(
                'siglens-api:client-result:user-7:news:AAPL:en',
                record,
                { ex: PUBLIC_API_CLIENT_ANALYSIS.resultTtlSeconds }
            );
        });

        it.each([
            ['1Hour', PUBLIC_API_CLIENT_ANALYSIS.intradayResultTtlSeconds],
            ['1Day', PUBLIC_API_CLIENT_ANALYSIS.resultTtlSeconds],
            ['1Week', PUBLIC_API_CLIENT_ANALYSIS.resultTtlSeconds],
        ] as const)(
            '기술적 분석은 %s 봉에 맞는 시간만 둔다',
            async (timeframe, ex) => {
                await saveClientAxisResult(
                    'user-7',
                    { ...news, kind: 'technical', timeframe },
                    { summary: '' } as AnalysisResponse
                );
                expect(redis.set).toHaveBeenCalledWith(
                    expect.any(String),
                    expect.anything(),
                    { ex }
                );
            }
        );

        it('시간대가 없는 분석은 요청에 분봉이 있어도 짧게 두지 않는다', async () => {
            await saveClientAxisResult(
                'user-7',
                { ...news, timeframe: '5Min' },
                result
            );
            expect(redis.set).toHaveBeenCalledWith(
                expect.any(String),
                expect.anything(),
                { ex: PUBLIC_API_CLIENT_ANALYSIS.resultTtlSeconds }
            );
        });

        it.each([
            ['없는 값', null],
            ['글자', 'text'],
            ['시각이 없는 값', { result }],
            ['시각이 글자가 아닌 값', { ...record, savedAt: 1 }],
            ['결과가 없는 값', { savedAt: record.savedAt }],
            ['결과가 빈 값', { ...record, result: null }],
            ['결과가 글자인 값', { ...record, result: 'text' }],
        ])('%s은 없는 것으로 본다', async (_name, value) => {
            redis.get.mockResolvedValue(value);
            await expect(
                readClientAxisResult('user-7', news)
            ).resolves.toBeNull();
        });

        it('시간대는 시간대마다 따로 만드는 분석의 키에만 들어간다', async () => {
            redis.get.mockResolvedValue(record);
            await expect(readClientAxisResult('user-7', news)).resolves.toBe(
                record
            );
            await readClientAxisResult('user-7', {
                ...news,
                kind: 'technical',
            });
            expect(redis.get.mock.calls).toEqual([
                ['siglens-api:client-result:user-7:news:AAPL:en'],
                ['siglens-api:client-result:user-7:technical:AAPL:1Week:en'],
            ]);
        });
    });
});
