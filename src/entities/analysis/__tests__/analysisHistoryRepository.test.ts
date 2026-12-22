vi.mock('@y0ngha/siglens-core', async importOriginal => {
    const original =
        await importOriginal<typeof import('@y0ngha/siglens-core')>();
    return {
        ...original,
        analysisHistoryQuery: (
            ...args: Parameters<typeof original.analysisHistoryQuery>
        ) =>
            analysisHistoryQuerySpy(...args) as ReturnType<
                typeof original.analysisHistoryQuery
            >,
    };
});

vi.mock('drizzle-orm', async importOriginal => {
    const original = await importOriginal<typeof import('drizzle-orm')>();
    return {
        ...original,
        eq: (...args: Parameters<typeof original.eq>) => {
            eqSpy(...args);
            return original.eq(...args);
        },
        gte: (...args: Parameters<typeof original.gte>) => {
            gteSpy(...args);
            return original.gte(...args);
        },
        lt: (...args: Parameters<typeof original.lt>) => {
            ltSpy(...args);
            return original.lt(...args);
        },
        isNotNull: (...args: Parameters<typeof original.isNotNull>) => {
            isNotNullSpy(...args);
            return original.isNotNull(...args);
        },
        notExists: (...args: Parameters<typeof original.notExists>) => {
            notExistsSpy(...args);
            return original.notExists(...args);
        },
        inArray: (...args: Parameters<typeof original.inArray>) => {
            inArraySpy(...args);
            return original.inArray(...args);
        },
    };
});

import type {
    AssembledPromptRecord,
    PriorAnalysis,
} from '@y0ngha/siglens-core';
import type { SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { createHash } from 'node:crypto';
import {
    DrizzleAnalysisHistoryRepository,
    ORPHAN_BLOB_MIN_AGE_MS,
    PROMPT_DYNAMIC_RETENTION_DAYS,
    PRUNE_BATCH_SIZE,
    RESULT_RETENTION_DAYS,
} from '@/entities/analysis/analysisHistoryRepository';
import { MS_PER_DAY, MS_PER_HOUR, MS_PER_MINUTE } from '@/shared/config/time';
import { analysisHistory, analysisPromptBlobs } from '@/shared/db/schema';
import type { SiglensDatabase } from '@/shared/db/types';
import { defined } from '@/shared/test-utils/defined';
import {
    expectLogWithoutPlantedSecrets,
    plantedDbError,
} from '@/shared/test-utils/plantedDbError';

/**
 * `analysisHistoryQuery`만 spy로 override한다 — findRecentForPrompt는 이
 * 함수가 돌려주는 limit/sinceMs를 그대로 쿼리 빌더에 넘겨야 하므로, 로컬에서
 * 공식을 재구현하는 테스트는 무의미하다(core 계약이 바뀌면 조용히 어긋난다).
 * 나머지 export는 실제 구현을 그대로 쓴다.
 */
const analysisHistoryQuerySpy = vi.fn();

/**
 * eq/gte/lt/isNotNull/notExists/inArray만 spy로 래핑해 findRecentForPrompt와
 * pruneAnalysisHistory가 어떤 column/value로 필터를 거는지 단언한다(특히
 * findRecentForPrompt에서 model_id/locale 필터가 **없다**는 걸 증명하려면 eq 호출
 * 횟수를 세야 한다; pruneAnalysisHistory에서는 두 retention cutoff와 orphan-blob
 * notExists 조건이 정확한 컬럼/서브쿼리를 가리키는지 확인한다). and/desc는 실제
 * 구현을 그대로 써서 쿼리 빌더 체인을 보존한다.
 */
const eqSpy = vi.fn();
const gteSpy = vi.fn();
const ltSpy = vi.fn();
const isNotNullSpy = vi.fn();
const notExistsSpy = vi.fn();
const inArraySpy = vi.fn();

function sha256Hex(body: string): string {
    return createHash('sha256').update(body, 'utf8').digest('hex');
}

function makeDb(options?: { historyFails?: boolean; blobFails?: boolean }): {
    db: SiglensDatabase;
    insert: ReturnType<typeof vi.fn>;
    blobValues: ReturnType<typeof vi.fn>;
    blobOnConflict: ReturnType<typeof vi.fn>;
    historyValues: ReturnType<typeof vi.fn>;
} {
    const blobOnConflict = vi.fn(
        options?.blobFails
            ? () => Promise.reject(new Error('blob insert failed'))
            : () => Promise.resolve(undefined)
    );
    const blobValues = vi.fn(() => ({ onConflictDoNothing: blobOnConflict }));

    const historyValues = vi.fn(
        options?.historyFails
            ? () => Promise.reject(new Error('history insert failed'))
            : () => Promise.resolve(undefined)
    );

    const insert = vi.fn((table: unknown) => {
        if (table === analysisPromptBlobs) return { values: blobValues };
        if (table === analysisHistory) return { values: historyValues };
        throw new Error(`unexpected table in insert(): ${String(table)}`);
    });

    return {
        db: { insert } as unknown as SiglensDatabase,
        insert,
        blobValues,
        blobOnConflict,
        historyValues,
    };
}

/**
 * 저장이 허용되는 최소 result — `trend`와 `riskLevel`이 온전해야 한다.
 * 둘 중 하나라도 없으면 읽기(`toPriorAnalysis`)가 버리므로 저장도 막힌다.
 */
const readableResult = { trend: 'bullish', riskLevel: 'medium' };

const promptRecord: AssembledPromptRecord = {
    system: 'system prompt text',
    stable: 'stable skill digest',
    dynamic: 'dynamic per-call block',
    promptVersion: 'v7',
};

describe('DrizzleAnalysisHistoryRepository', () => {
    it('upserts both prompt blobs and stores their hashes on the history row when a prompt is captured', async () => {
        const { db, insert, blobValues, blobOnConflict, historyValues } =
            makeDb();
        const repository = new DrizzleAnalysisHistoryRepository(db);
        const generatedAt = new Date('2026-08-30T00:00:00.000Z');

        await repository.saveAnalysisHistory({
            symbol: 'AAPL',
            timeframe: '1Day',
            tab: 'technical',
            modelId: 'analysis-worker',
            personalized: false,
            locale: 'ko',
            result: readableResult,
            generatedAt,
            prompt: promptRecord,
        });

        expect(insert).toHaveBeenCalledWith(analysisPromptBlobs);
        expect(blobValues).toHaveBeenCalledWith([
            { hash: sha256Hex(promptRecord.stable), body: promptRecord.stable },
            { hash: sha256Hex(promptRecord.system), body: promptRecord.system },
        ]);
        expect(blobOnConflict).toHaveBeenCalledWith({
            target: analysisPromptBlobs.hash,
        });

        expect(insert).toHaveBeenCalledWith(analysisHistory);
        expect(historyValues).toHaveBeenCalledWith({
            symbol: 'AAPL',
            timeframe: '1Day',
            tab: 'technical',
            modelId: 'analysis-worker',
            tier: null,
            personalized: false,
            locale: 'ko',
            result: readableResult,
            inputFingerprint: null,
            promptVersion: 'v7',
            promptStableHash: sha256Hex(promptRecord.stable),
            promptSystemHash: sha256Hex(promptRecord.system),
            promptDynamic: promptRecord.dynamic,
            generatedAt,
        });
    });

    it('writes nothing when the result would be dropped on read (free-tier filtered)', async () => {
        // core의 tier 필터는 free에서 `riskLevel`(= partial_detail)을 null로
        // 내린다. `toPriorAnalysis`는 그런 행을 버리므로, 저장해 봐야 90일 동안
        // 아무도 읽지 못하는 행과 프롬프트 블롭만 남는다. SEO pre-warm이
        // `tier: 'free'`로 도는 탓에 주변부 경로도 아니다.
        const { db, insert, historyValues } = makeDb();
        const repository = new DrizzleAnalysisHistoryRepository(db);
        const consoleError = vi
            .spyOn(console, 'error')
            .mockImplementation(() => {});

        await repository.saveAnalysisHistory({
            symbol: 'AAPL',
            timeframe: '1Day',
            tab: 'technical',
            modelId: 'analysis-worker',
            personalized: false,
            locale: 'ko',
            // free tier가 실제로 내려주는 모양 — trend만 살아 있다.
            result: { trend: 'bullish', riskLevel: null },
            generatedAt: new Date('2026-08-30T00:00:00.000Z'),
            prompt: promptRecord,
        });

        expect(insert).not.toHaveBeenCalled();
        expect(historyValues).not.toHaveBeenCalled();
        expect(consoleError).not.toHaveBeenCalled();
        consoleError.mockRestore();
    });

    it('writes nothing at all when no prompt was captured (concurrent-loser path)', async () => {
        // `dedupeInFlight`는 승자의 factory만 실행하고 패자에게는 그 결과를
        // 그대로 넘긴다 — 둘 다 `status: 'done'`을 보므로 status로는 구분되지
        // 않는다. prompt 부재가 유일한 판별 신호이고, 여기서 저장하면 한 번의
        // 분석이 동시 요청 수만큼 행을 만들어 이력 상한을 복제본으로 채운다.
        const { db, insert, historyValues } = makeDb();
        const repository = new DrizzleAnalysisHistoryRepository(db);
        const consoleError = vi
            .spyOn(console, 'error')
            .mockImplementation(() => {});

        await repository.saveAnalysisHistory({
            symbol: 'AAPL',
            timeframe: '1Day',
            tab: 'overall',
            modelId: 'analysis-worker',
            personalized: false,
            locale: 'en',
            result: readableResult,
            generatedAt: new Date('2026-08-30T00:00:00.000Z'),
        });

        expect(insert).not.toHaveBeenCalled();
        expect(historyValues).not.toHaveBeenCalled();
        // 에러 로그 부재까지 봐야 한다 — 가드를 지우면 `prompt.stable` 접근이
        // TypeError를 내고 그것이 best-effort catch에 잡혀, 결과적으로 역시
        // 아무것도 쓰이지 않는다. 두 경로를 구분하는 신호는 이 단언뿐이다.
        expect(consoleError).not.toHaveBeenCalled();
        consoleError.mockRestore();
    });

    it('writes the generation tier when supplied', async () => {
        const { historyValues, db } = makeDb();
        const repository = new DrizzleAnalysisHistoryRepository(db);

        await repository.saveAnalysisHistory({
            symbol: 'AAPL',
            timeframe: '1Day',
            tab: 'technical',
            modelId: 'analysis-worker',
            personalized: false,
            tier: 'member',
            locale: 'ko',
            result: readableResult,
            generatedAt: new Date('2026-08-30T00:00:00.000Z'),
            prompt: promptRecord,
        });

        expect(historyValues).toHaveBeenCalledWith(
            expect.objectContaining({ tier: 'member' })
        );
    });

    it('passes inputFingerprint through when supplied', async () => {
        const { historyValues, db } = makeDb();
        const repository = new DrizzleAnalysisHistoryRepository(db);

        await repository.saveAnalysisHistory({
            symbol: 'AAPL',
            timeframe: '1Day',
            tab: 'technical',
            modelId: 'analysis-worker',
            personalized: false,
            locale: 'ko',
            result: readableResult,
            generatedAt: new Date('2026-08-30T00:00:00.000Z'),
            inputFingerprint: 'fp-123',
            prompt: promptRecord,
        });

        expect(historyValues).toHaveBeenCalledWith(
            expect.objectContaining({ inputFingerprint: 'fp-123' })
        );
    });

    it('never throws when the blob insert fails (best-effort persistence)', async () => {
        const { db, historyValues } = makeDb({ blobFails: true });
        const repository = new DrizzleAnalysisHistoryRepository(db);
        const consoleError = vi
            .spyOn(console, 'error')
            .mockImplementation(() => {});

        await expect(
            repository.saveAnalysisHistory({
                symbol: 'AAPL',
                timeframe: '1Day',
                tab: 'technical',
                modelId: 'analysis-worker',
                personalized: false,
                locale: 'ko',
                result: readableResult,
                generatedAt: new Date('2026-08-30T00:00:00.000Z'),
                prompt: promptRecord,
            })
        ).resolves.toBeUndefined();

        // 블롭 실패 시 history insert까지 도달하지 않는다(순서상 앞선 await가 던짐).
        expect(historyValues).not.toHaveBeenCalled();
        expect(consoleError).toHaveBeenCalledWith(
            '[analysisHistoryRepository] persist failed:',
            expect.any(Error)
        );
        consoleError.mockRestore();
    });

    it('never throws when the history insert fails (best-effort persistence)', async () => {
        const { db } = makeDb({ historyFails: true });
        const repository = new DrizzleAnalysisHistoryRepository(db);
        const consoleError = vi
            .spyOn(console, 'error')
            .mockImplementation(() => {});

        await expect(
            repository.saveAnalysisHistory({
                symbol: 'AAPL',
                timeframe: '1Day',
                tab: 'overall',
                modelId: 'analysis-worker',
                personalized: false,
                locale: 'ko',
                result: readableResult,
                generatedAt: new Date('2026-08-30T00:00:00.000Z'),
                prompt: promptRecord,
            })
        ).resolves.toBeUndefined();

        expect(consoleError).toHaveBeenCalledWith(
            '[analysisHistoryRepository] persist failed:',
            expect.any(Error)
        );
        consoleError.mockRestore();
    });
});

/** Chainable select/from/where/orderBy/limit stub resolving to `rows`. */
function makeSelectDb(
    rows: unknown[],
    options?: { limitFails?: boolean }
): {
    db: SiglensDatabase;
    spies: {
        select: ReturnType<typeof vi.fn>;
        from: ReturnType<typeof vi.fn>;
        where: ReturnType<typeof vi.fn>;
        orderBy: ReturnType<typeof vi.fn>;
        limit: ReturnType<typeof vi.fn>;
    };
} {
    const limit = vi.fn(
        options?.limitFails
            ? () => Promise.reject(new Error('select failed'))
            : () => Promise.resolve(rows)
    );
    const orderBy = vi.fn(() => ({ limit }));
    const where = vi.fn(() => ({ orderBy }));
    const from = vi.fn(() => ({ where }));
    const select = vi.fn(() => ({ from }));

    return {
        db: { select } as unknown as SiglensDatabase,
        spies: { select, from, where, orderBy, limit },
    };
}

describe('DrizzleAnalysisHistoryRepository.findRecentForPrompt', () => {
    const NOW = new Date('2026-08-30T00:00:00.000Z');

    beforeEach(() => {
        vi.clearAllMocks();
        analysisHistoryQuerySpy.mockReturnValue({
            limit: 7,
            sinceMs: MS_PER_HOUR, // 1h — arbitrary, only used to assert propagation
            generatedBeforeMs: NOW.getTime() - 5 * MS_PER_MINUTE, // arbitrary bucket start
        });
    });

    it('sizes the query from analysisHistoryQuery(timeframe, axis, now) — since bound and limit both reach the query builder', async () => {
        const { db, spies } = makeSelectDb([]);
        const repository = new DrizzleAnalysisHistoryRepository(db);

        await repository.findRecentForPrompt({
            symbol: 'AAPL',
            timeframe: '1Day',
            tab: 'technical',
            now: NOW,
        });

        expect(analysisHistoryQuerySpy).toHaveBeenCalledWith(
            '1Day',
            'technical',
            NOW,
            undefined
        );

        expect(eqSpy).toHaveBeenCalledWith(analysisHistory.symbol, 'AAPL');
        expect(eqSpy).toHaveBeenCalledWith(analysisHistory.timeframe, '1Day');
        expect(eqSpy).toHaveBeenCalledWith(analysisHistory.tab, 'technical');
        // model_id/locale은 필터하지 않는다. eq는 symbol/timeframe/tab 3번에 맞춤 조건
        // (`personalized = false`, `tier = 'free'`) 2번을 더한 5번뿐이어야 한다.
        expect(eqSpy).toHaveBeenCalledTimes(5);
        expect(eqSpy).not.toHaveBeenCalledWith(
            analysisHistory.modelId,
            expect.anything()
        );
        expect(eqSpy).not.toHaveBeenCalledWith(
            analysisHistory.locale,
            expect.anything()
        );

        expect(gteSpy).toHaveBeenCalledWith(
            analysisHistory.generatedAt,
            new Date(NOW.getTime() - MS_PER_HOUR)
        );

        // limit() received core's `limit` value, not a hand-picked constant.
        expect(spies.limit).toHaveBeenCalledWith(7);
    });

    it('passes the axis through to analysisHistoryQuery, defaulting to "technical"', async () => {
        const { db } = makeSelectDb([]);
        const repository = new DrizzleAnalysisHistoryRepository(db);

        await repository.findRecentForPrompt({
            symbol: 'AAPL',
            timeframe: '1Day',
            tab: 'technical',
            axis: 'overall',
            now: NOW,
        });

        expect(analysisHistoryQuerySpy).toHaveBeenCalledWith(
            '1Day',
            'overall',
            NOW,
            undefined
        );
    });

    it('forwards the session spec to analysisHistoryQuery so generatedBeforeMs lands on the session boundary', async () => {
        const { db, spies } = makeSelectDb([]);
        const repository = new DrizzleAnalysisHistoryRepository(db);
        const session = { tag: 'kr-session' } as never;
        const SESSION_BOUNDARY_MS = NOW.getTime() - 3 * MS_PER_HOUR;
        analysisHistoryQuerySpy.mockReturnValueOnce({
            limit: 4,
            sinceMs: MS_PER_HOUR,
            generatedBeforeMs: SESSION_BOUNDARY_MS,
        });

        await repository.findRecentForPrompt({
            symbol: '005930.KS',
            timeframe: '1Day',
            tab: 'technical',
            now: NOW,
            session,
        });

        expect(analysisHistoryQuerySpy).toHaveBeenCalledWith(
            '1Day',
            'technical',
            NOW,
            session
        );
        // The session-derived bound is what reaches the WHERE clause.
        expect(ltSpy).toHaveBeenCalledWith(
            analysisHistory.generatedAt,
            new Date(SESSION_BOUNDARY_MS)
        );
        expect(spies.limit).toHaveBeenCalledWith(4);
    });

    it('excludes rows inside the current cache bucket by default (the eviction-loop fix)', async () => {
        const { db } = makeSelectDb([]);
        const repository = new DrizzleAnalysisHistoryRepository(db);

        await repository.findRecentForPrompt({
            symbol: 'AAPL',
            timeframe: '1Day',
            tab: 'technical',
            now: NOW,
        });

        expect(ltSpy).toHaveBeenCalledWith(
            analysisHistory.generatedAt,
            new Date(NOW.getTime() - 5 * MS_PER_MINUTE)
        );
    });

    it('skips the generatedBeforeMs exclusion when includeCurrentWindow is true', async () => {
        const { db } = makeSelectDb([]);
        const repository = new DrizzleAnalysisHistoryRepository(db);

        await repository.findRecentForPrompt({
            symbol: 'AAPL',
            timeframe: '1Day',
            tab: 'technical',
            includeCurrentWindow: true,
            now: NOW,
        });

        expect(ltSpy).not.toHaveBeenCalled();
    });

    it('rows are included regardless of which model/locale produced them (no such filter exists)', async () => {
        const rowFromModelA = {
            result: { trend: 'bullish', riskLevel: 'low' },
            generatedAt: new Date('2026-08-29T00:00:00.000Z'),
        };
        const rowFromModelB = {
            result: { trend: 'bearish', riskLevel: 'high' },
            generatedAt: new Date('2026-08-28T00:00:00.000Z'),
        };
        const { db } = makeSelectDb([rowFromModelA, rowFromModelB]);
        const repository = new DrizzleAnalysisHistoryRepository(db);

        const result = await repository.findRecentForPrompt({
            symbol: 'AAPL',
            timeframe: '1Day',
            tab: 'overall',
            now: NOW,
        });

        expect(result).toHaveLength(2);
        // The query never filters by model_id or locale (3 axis eq + 2 personalisation eq).
        expect(eqSpy).toHaveBeenCalledTimes(5);
        expect(eqSpy).not.toHaveBeenCalledWith(
            analysisHistory.modelId,
            expect.anything()
        );
        expect(eqSpy).not.toHaveBeenCalledWith(
            analysisHistory.locale,
            expect.anything()
        );
    });

    it('skips a row with a missing/invalid trend or riskLevel, keeps valid ones', async () => {
        const valid = {
            result: { trend: 'bullish', riskLevel: 'medium' },
            generatedAt: new Date('2026-08-29T00:00:00.000Z'),
        };
        const missingTrend = {
            result: { riskLevel: 'low' },
            generatedAt: new Date('2026-08-28T00:00:00.000Z'),
        };
        const invalidRiskLevel = {
            result: { trend: 'neutral', riskLevel: 42 },
            generatedAt: new Date('2026-08-27T00:00:00.000Z'),
        };
        const { db } = makeSelectDb([valid, missingTrend, invalidRiskLevel]);
        const repository = new DrizzleAnalysisHistoryRepository(db);

        const result = await repository.findRecentForPrompt({
            symbol: 'AAPL',
            timeframe: '1Day',
            tab: 'technical',
            now: NOW,
        });

        expect(result).toEqual<PriorAnalysis[]>([
            {
                generatedAt: valid.generatedAt,
                trend: 'bullish',
                riskLevel: 'medium',
            },
        ]);
    });

    it('drops a row whose trend/riskLevel is a string outside the union', async () => {
        // `typeof === 'string'`만 보면 통과해 버리는 케이스. 이 행들은 몇 달 전
        // 스키마가 쓴 것일 수 있고, 유니온 밖 문자열이 그대로 통과하면
        // **AI 프롬프트에 사실처럼 주입된다** — 저장 데이터가 조용히 거짓이 되는
        // 종류라 증상도 안 난다. 실제 멤버십 검사가 있어야만 실패한다.
        const valid = {
            result: { trend: 'bearish', riskLevel: 'high' },
            generatedAt: new Date('2026-08-29T00:00:00.000Z'),
        };
        const unknownTrend = {
            result: { trend: 'sideways', riskLevel: 'low' },
            generatedAt: new Date('2026-08-28T00:00:00.000Z'),
        };
        const unknownRiskLevel = {
            result: { trend: 'neutral', riskLevel: 'extreme' },
            generatedAt: new Date('2026-08-27T00:00:00.000Z'),
        };
        const { db } = makeSelectDb([valid, unknownTrend, unknownRiskLevel]);
        const repository = new DrizzleAnalysisHistoryRepository(db);

        const result = await repository.findRecentForPrompt({
            symbol: 'AAPL',
            timeframe: '1Day',
            tab: 'technical',
            now: NOW,
        });

        expect(result).toEqual<PriorAnalysis[]>([
            {
                generatedAt: valid.generatedAt,
                trend: 'bearish',
                riskLevel: 'high',
            },
        ]);
    });

    it('drops individual non-finite prices instead of the whole row', async () => {
        const row = {
            result: {
                trend: 'bullish',
                riskLevel: 'high',
                actionRecommendation: {
                    entryPrices: [100, Number.NaN, 105],
                    stopLoss: Number.POSITIVE_INFINITY,
                    takeProfitPrices: [110, Number.NEGATIVE_INFINITY, 120],
                },
            },
            generatedAt: new Date('2026-08-29T00:00:00.000Z'),
        };
        const { db } = makeSelectDb([row]);
        const repository = new DrizzleAnalysisHistoryRepository(db);

        const result = await repository.findRecentForPrompt({
            symbol: 'AAPL',
            timeframe: '1Day',
            tab: 'technical',
            now: NOW,
        });

        expect(result).toEqual<PriorAnalysis[]>([
            {
                generatedAt: row.generatedAt,
                trend: 'bullish',
                riskLevel: 'high',
                entryPrices: [100, 105],
                takeProfitPrices: [110, 120],
            },
        ]);
    });

    it('drops zero and negative prices — they are not prices, and 0 forges a "target reached"', async () => {
        // `Number.isFinite(0)`은 참이라 유한성 검사만으로는 통과한다. 그런데
        // core의 채점기는 `high >= takeProfitPrices[0]`으로 목표 도달을
        // 판정하므로, 목표가가 0이면 **항상 "target reached"**가 되어 달성한
        // 적 없는 목표를 달성했다고 프롬프트에 사실처럼 싣는다.
        const row = {
            result: {
                trend: 'bearish',
                riskLevel: 'low',
                actionRecommendation: {
                    entryPrices: [0, 148],
                    stopLoss: 0,
                    takeProfitPrices: [0, -12, 160],
                },
            },
            generatedAt: new Date('2026-08-29T00:00:00.000Z'),
        };
        const { db } = makeSelectDb([row]);
        const repository = new DrizzleAnalysisHistoryRepository(db);

        const result = await repository.findRecentForPrompt({
            symbol: 'AAPL',
            timeframe: '1Day',
            tab: 'technical',
            now: NOW,
        });

        expect(result).toEqual<PriorAnalysis[]>([
            {
                generatedAt: row.generatedAt,
                trend: 'bearish',
                riskLevel: 'low',
                entryPrices: [148],
                takeProfitPrices: [160],
            },
        ]);
    });

    it('reconciledLevels가 있으면 원본 AI 손절/익절 대신 보정값을 쓴다', async () => {
        // core는 AI가 낸 손절·익절이 무효하면 원본을 **그대로 두고**
        // 도메인 보정값을 `reconciledLevels`에 따로 붙인다. 원본만 읽으면
        // core가 이미 거부한 값을 집어 오고, 무효 익절가(예: 1)가 섞이면
        // 채점기가 `high >= takeProfitPrices[0]`으로 판정하므로 **항상**
        // "target reached"가 되어 미달한 목표를 달성했다고 보고한다.
        const row = {
            result: {
                trend: 'bullish',
                riskLevel: 'medium',
                actionRecommendation: {
                    entryPrices: [148, 150],
                    stopLoss: 200, // 롱인데 진입가 위 — core가 거부한 값
                    takeProfitPrices: [1, 165], // 무효 항목 혼입
                    reconciledLevels: {
                        stopLoss: 144,
                        takeProfitPrices: [158, 165],
                    },
                },
            },
            generatedAt: new Date('2026-08-29T00:00:00.000Z'),
        };
        const { db } = makeSelectDb([row]);
        const repository = new DrizzleAnalysisHistoryRepository(db);

        const result = await repository.findRecentForPrompt({
            symbol: 'AAPL',
            timeframe: '1Day',
            tab: 'technical',
            now: NOW,
        });

        expect(result).toEqual<PriorAnalysis[]>([
            {
                generatedAt: row.generatedAt,
                trend: 'bullish',
                riskLevel: 'medium',
                entryPrices: [148, 150],
                stopLoss: 144,
                takeProfitPrices: [158, 165],
            },
        ]);
    });

    it('reconciledLevels가 없으면 원본 AI 값을 그대로 쓴다', async () => {
        const row = {
            result: {
                trend: 'bullish',
                riskLevel: 'low',
                actionRecommendation: {
                    entryPrices: [148],
                    stopLoss: 144,
                    takeProfitPrices: [158],
                },
            },
            generatedAt: new Date('2026-08-29T00:00:00.000Z'),
        };
        const { db } = makeSelectDb([row]);
        const repository = new DrizzleAnalysisHistoryRepository(db);

        const result = await repository.findRecentForPrompt({
            symbol: 'AAPL',
            timeframe: '1Day',
            tab: 'technical',
            now: NOW,
        });

        expect(result[0]).toMatchObject({
            stopLoss: 144,
            takeProfitPrices: [158],
        });
    });

    it('returns [] and does not throw when the query fails', async () => {
        const { db } = makeSelectDb([], { limitFails: true });
        const repository = new DrizzleAnalysisHistoryRepository(db);
        const consoleError = vi
            .spyOn(console, 'error')
            .mockImplementation(() => {});

        await expect(
            repository.findRecentForPrompt({
                symbol: 'AAPL',
                timeframe: '1Day',
                tab: 'technical',
                now: NOW,
            })
        ).resolves.toEqual([]);

        expect(consoleError).toHaveBeenCalledWith(
            '[analysisHistoryRepository] findRecentForPrompt failed:',
            expect.any(Error)
        );
        consoleError.mockRestore();
    });
});

describe('DrizzleAnalysisHistoryRepository.findLatestShareable', () => {
    it('returns an empty map and logs the redacted error when the query fails', async () => {
        const orderBy = vi.fn(() => Promise.reject(new Error('select failed')));
        const where = vi.fn(() => ({ orderBy }));
        const from = vi.fn(() => ({ where }));
        const selectDistinctOn = vi.fn(() => ({ from }));
        const repository = new DrizzleAnalysisHistoryRepository({
            selectDistinctOn,
        } as unknown as SiglensDatabase);
        const consoleError = vi
            .spyOn(console, 'error')
            .mockImplementation(() => {});

        const found = await repository.findLatestShareable({
            symbols: ['AAPL'],
            timeframe: '1Day',
            tab: 'technical',
            notBefore: new Date('2026-10-26T00:00:00.000Z'),
        });

        expect(found.size).toBe(0);
        expect(orderBy).toHaveBeenCalledTimes(1);
        expect(consoleError).toHaveBeenCalledWith(
            '[analysisHistoryRepository] findLatestShareable failed:',
            expect.any(Error)
        );

        // 결과를 오래 캐시하는 호출자는 실패를 "없음"과 갈라 받는다.
        await expect(
            repository.findLatestShareable({
                symbols: ['AAPL'],
                timeframe: '1Day',
                tab: 'technical',
                notBefore: new Date('2026-10-26T00:00:00.000Z'),
                throwOnError: true,
            })
        ).rejects.toThrow('select failed');
        consoleError.mockRestore();
    });
});

describe('DrizzleAnalysisHistoryRepository.findShareableAt', () => {
    const input = {
        symbol: 'AAPL',
        timeframe: '1Day' as const,
        tab: 'technical' as const,
        generatedAt: new Date('2026-11-25T00:00:00.123Z'),
    };

    function makeDb(rows: Promise<unknown[]>) {
        const conditions: SQL[] = [];
        const limit = vi.fn(() => rows);
        const where = vi.fn((condition: SQL) => {
            conditions.push(condition);
            return { limit };
        });
        const from = vi.fn(() => ({ where }));
        const select = vi.fn(() => ({ from }));
        return {
            db: { select } as unknown as SiglensDatabase,
            conditions,
            limit,
        };
    }

    it('맞춤이 아닌 행만, 심볼·주기·탭·생성 시각이 정확히 같은 한 행을 읽는다', async () => {
        const row = {
            symbol: 'AAPL',
            generatedAt: input.generatedAt,
            tier: 'member',
            result: { trend: 'bullish' },
        };
        const { db, conditions, limit } = makeDb(Promise.resolve([row]));

        const found = await new DrizzleAnalysisHistoryRepository(
            db
        ).findShareableAt(input);

        expect(found).toEqual({ status: 'found', row });
        expect(limit).toHaveBeenCalledWith(1);
        expect(conditions).toHaveLength(1);
        const rendered = new PgDialect().sqlToQuery(defined(conditions[0]));
        expect(rendered.sql).toBe(
            '("analysis_history"."symbol" = $1 and "analysis_history"."timeframe" = $2 and "analysis_history"."tab" = $3 and "analysis_history"."personalized" = $4 and "analysis_history"."generated_at" = $5)'
        );
        expect(rendered.params).toEqual([
            'AAPL',
            '1Day',
            'technical',
            false,
            input.generatedAt.toISOString(),
        ]);
    });

    it('행이 없으면 absent', async () => {
        const { db } = makeDb(Promise.resolve([]));
        expect(
            await new DrizzleAnalysisHistoryRepository(db).findShareableAt(
                input
            )
        ).toEqual({ status: 'absent' });
    });

    it('조회가 실패하면 absent가 아니라 failed를 돌려주고 가린 오류를 남긴다', async () => {
        const { db } = makeDb(Promise.reject(new Error('select failed')));
        const consoleError = vi
            .spyOn(console, 'error')
            .mockImplementation(() => {});

        const found = await new DrizzleAnalysisHistoryRepository(
            db
        ).findShareableAt(input);

        expect(found).toEqual({ status: 'failed' });
        expect(consoleError).toHaveBeenCalledWith(
            '[analysisHistoryRepository] findShareableAt failed:',
            expect.any(Error)
        );
        consoleError.mockRestore();
    });
});

describe('DrizzleAnalysisHistoryRepository.findLatestBefore', () => {
    const before = new Date('2026-11-25T20:00:00.000Z');

    function makeDb(rows: Promise<unknown[]>) {
        const conditions: SQL[] = [];
        const limit = vi.fn(() => rows);
        const orderBy = vi.fn(() => ({ limit }));
        const where = vi.fn((condition: SQL) => {
            conditions.push(condition);
            return { orderBy };
        });
        const from = vi.fn(() => ({ where }));
        const select = vi.fn(() => ({ from }));
        return {
            db: { select } as unknown as SiglensDatabase,
            conditions,
            limit,
        };
    }

    it('맞춤이 아닌 일봉 기술 분석 중 before보다 엄격히 앞선 가장 최근 한 행을 읽는다', async () => {
        const row = {
            symbol: 'AAPL',
            generatedAt: new Date('2026-11-24T15:00:00.000Z'),
            tier: 'free',
            result: { trend: 'bullish' },
        };
        const { db, conditions, limit } = makeDb(Promise.resolve([row]));

        const found = await new DrizzleAnalysisHistoryRepository(
            db
        ).findLatestBefore({ symbol: 'AAPL', before });

        expect(found).toEqual(row);
        expect(limit).toHaveBeenCalledWith(1);
        const rendered = new PgDialect().sqlToQuery(defined(conditions[0]));
        expect(rendered.sql).toBe(
            '("analysis_history"."symbol" = $1 and "analysis_history"."timeframe" = $2 and "analysis_history"."tab" = $3 and "analysis_history"."personalized" = $4 and "analysis_history"."generated_at" < $5)'
        );
        expect(rendered.params).toEqual([
            'AAPL',
            '1Day',
            'technical',
            false,
            before.toISOString(),
        ]);
    });

    it('행이 없으면 null', async () => {
        const { db } = makeDb(Promise.resolve([]));
        expect(
            await new DrizzleAnalysisHistoryRepository(db).findLatestBefore({
                symbol: 'AAPL',
                before,
            })
        ).toBeNull();
    });

    it('조회가 실패하면 null을 돌려주고 가린 오류를 남긴다', async () => {
        const { db } = makeDb(Promise.reject(new Error('select failed')));
        const consoleError = vi
            .spyOn(console, 'error')
            .mockImplementation(() => {});

        const found = await new DrizzleAnalysisHistoryRepository(
            db
        ).findLatestBefore({ symbol: 'AAPL', before });

        expect(found).toBeNull();
        expect(consoleError).toHaveBeenCalledWith(
            '[analysisHistoryRepository] findLatestBefore failed:',
            expect.any(Error)
        );
        consoleError.mockRestore();
    });
});

/**
 * Chainable `select().from().where().limit()` / `delete().where().returning()` /
 * `update().set().where().returning()` stub covering every shape
 * `pruneAnalysisHistory` builds: the two capped row-id subqueries (staleRowIds,
 * promptClearIds), the two uncapped EXISTS subqueries (stop at `.where()`,
 * never call `.limit()`), and the capped orphan-hash subquery. All `.select()`
 * calls share one `where`/`limit` pair — the assertions below distinguish
 * individual calls via `ltSpy`/`isNotNullSpy`/`notExistsSpy`/`eqSpy` call
 * order and arguments (see the drizzle-orm mock above) rather than tracking
 * per-call subquery identity, since nothing here ever actually reaches a
 * driver — no fake object needs to behave like a real Drizzle subquery beyond
 * being an inert value `inArray`/`notExists` can wrap.
 */
function makePruneDb(options?: {
    deletedHistoryIds?: { id: string }[];
    clearedHistoryIds?: { id: string }[];
    deletedBlobHashes?: { hash: string }[];
    rejectAt?: 'deleteHistory' | 'updateHistory' | 'deleteBlobs';
}): {
    db: SiglensDatabase;
    spies: {
        select: ReturnType<typeof vi.fn>;
        limit: ReturnType<typeof vi.fn>;
        deleteFn: ReturnType<typeof vi.fn>;
        updateFn: ReturnType<typeof vi.fn>;
        historySet: ReturnType<typeof vi.fn>;
        blobReturning: ReturnType<typeof vi.fn>;
    };
} {
    const rejectAt = options?.rejectAt;

    const limit = vi.fn(() => ({ __subquery: true }));
    const where = vi.fn(() => ({ limit, __subquery: true }));
    const from = vi.fn(() => ({ where }));
    const select = vi.fn(() => ({ from }));

    const historyReturning = vi.fn(() =>
        rejectAt === 'deleteHistory'
            ? Promise.reject(new Error('delete history failed'))
            : Promise.resolve(options?.deletedHistoryIds ?? [])
    );
    const historyDeleteWhere = vi.fn(() => ({ returning: historyReturning }));

    const historyUpdateReturning = vi.fn(() =>
        rejectAt === 'updateHistory'
            ? Promise.reject(new Error('update history failed'))
            : Promise.resolve(options?.clearedHistoryIds ?? [])
    );
    const historyUpdateWhere = vi.fn(() => ({
        returning: historyUpdateReturning,
    }));
    const historySet = vi.fn(() => ({ where: historyUpdateWhere }));

    const blobReturning = vi.fn(() =>
        rejectAt === 'deleteBlobs'
            ? Promise.reject(new Error('delete blobs failed'))
            : Promise.resolve(options?.deletedBlobHashes ?? [])
    );
    const blobDeleteWhere = vi.fn(() => ({ returning: blobReturning }));

    const deleteFn = vi.fn((table: unknown) => {
        if (table === analysisHistory) return { where: historyDeleteWhere };
        if (table === analysisPromptBlobs) return { where: blobDeleteWhere };
        throw new Error(`unexpected delete table: ${String(table)}`);
    });
    const updateFn = vi.fn((table: unknown) => {
        if (table === analysisHistory) return { set: historySet };
        throw new Error(`unexpected update table: ${String(table)}`);
    });

    return {
        db: {
            select,
            delete: deleteFn,
            update: updateFn,
        } as unknown as SiglensDatabase,
        spies: { select, limit, deleteFn, updateFn, historySet, blobReturning },
    };
}

describe('DrizzleAnalysisHistoryRepository.pruneAnalysisHistory', () => {
    const NOW = new Date('2026-08-30T00:00:00.000Z');

    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('deletes rows past the 90-day result-retention cutoff, capped at PRUNE_BATCH_SIZE, and reports the deleted count', async () => {
        const { db, spies } = makePruneDb({
            deletedHistoryIds: [{ id: 'a' }, { id: 'b' }],
        });
        const repository = new DrizzleAnalysisHistoryRepository(db);

        const result = await repository.pruneAnalysisHistory(NOW);

        const expectedResultCutoff = new Date(
            NOW.getTime() - RESULT_RETENTION_DAYS * MS_PER_DAY
        );
        expect(ltSpy).toHaveBeenNthCalledWith(
            1,
            analysisHistory.generatedAt,
            expectedResultCutoff
        );
        expect(spies.limit).toHaveBeenNthCalledWith(1, PRUNE_BATCH_SIZE);
        expect(spies.deleteFn).toHaveBeenCalledWith(analysisHistory);
        expect(inArraySpy).toHaveBeenNthCalledWith(
            1,
            analysisHistory.id,
            expect.anything()
        );
        expect(result.rowsDeleted).toBe(2);
    });

    it('clears prompt_dynamic (only) on surviving rows past the 7-day prompt-retention cutoff, leaving hash columns untouched', async () => {
        const { db, spies } = makePruneDb({
            clearedHistoryIds: [{ id: 'a' }, { id: 'b' }, { id: 'c' }],
        });
        const repository = new DrizzleAnalysisHistoryRepository(db);

        const result = await repository.pruneAnalysisHistory(NOW);

        const expectedPromptCutoff = new Date(
            NOW.getTime() - PROMPT_DYNAMIC_RETENTION_DAYS * MS_PER_DAY
        );
        expect(ltSpy).toHaveBeenNthCalledWith(
            2,
            analysisHistory.generatedAt,
            expectedPromptCutoff
        );
        expect(isNotNullSpy).toHaveBeenCalledWith(
            analysisHistory.promptDynamic
        );
        expect(spies.updateFn).toHaveBeenCalledWith(analysisHistory);
        // Only promptDynamic is set — promptStableHash/promptSystemHash/
        // promptVersion must never appear in this payload (schema.ts +
        // pruneAnalysisHistory JSDoc: they stay intact after the sweep).
        expect(spies.historySet).toHaveBeenCalledWith({ promptDynamic: null });
        expect(spies.historySet).toHaveBeenCalledWith(
            expect.not.objectContaining({
                promptStableHash: expect.anything(),
                promptSystemHash: expect.anything(),
                promptVersion: expect.anything(),
            })
        );
        expect(result.promptsCleared).toBe(3);
    });

    it('sweeps only blobs unreferenced by both prompt_stable_hash and prompt_system_hash, after the row delete/prompt clear', async () => {
        const { db, spies } = makePruneDb({
            deletedBlobHashes: [{ hash: 'orphan-1' }],
        });
        const repository = new DrizzleAnalysisHistoryRepository(db);
        const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

        await repository.pruneAnalysisHistory(NOW);

        expect(notExistsSpy).toHaveBeenCalledTimes(2);
        expect(eqSpy).toHaveBeenCalledWith(
            analysisHistory.promptStableHash,
            analysisPromptBlobs.hash
        );
        expect(eqSpy).toHaveBeenCalledWith(
            analysisHistory.promptSystemHash,
            analysisPromptBlobs.hash
        );
        expect(spies.deleteFn).toHaveBeenCalledWith(analysisPromptBlobs);
        expect(inArraySpy).toHaveBeenNthCalledWith(
            3,
            analysisPromptBlobs.hash,
            expect.anything()
        );
        expect(spies.blobReturning).toHaveBeenCalledTimes(1);
        expect(logSpy).toHaveBeenCalledWith(
            expect.stringContaining(
                '0 row(s) deleted, 0 prompt(s) cleared, 1 orphan blob(s) deleted'
            )
        );

        logSpy.mockRestore();
    });

    /**
     * ORPHAN_BLOB_MIN_AGE_MS — the race guard. `makePruneDb`'s chain is
     * driver-free (see its JSDoc above): nothing here can literally run a
     * blob's `firstSeenAt` through Postgres's `<` operator. What we CAN
     * prove, the same way every other cutoff in this describe block is
     * proven (`resultCutoff`/`promptCutoff` above), is that the guard is
     * wired as `lt(analysisPromptBlobs.firstSeenAt, now - ORPHAN_BLOB_MIN_AGE_MS)`
     * and ANDed into the same predicate as the two `notExists` checks —
     * given that, Postgres excluding a row with `firstSeenAt >= cutoff`
     * (a blob younger than the guard) and including one with
     * `firstSeenAt < cutoff` (older, still unreferenced) follows from the
     * operator's own semantics, not from anything this test file re-derives.
     */
    it('guards the orphan sweep with ORPHAN_BLOB_MIN_AGE_MS — a blob younger than the guard is excluded from the delete candidates even with no referencing row', async () => {
        const { db } = makePruneDb();
        const repository = new DrizzleAnalysisHistoryRepository(db);

        await repository.pruneAnalysisHistory(NOW);

        const expectedBlobAgeCutoff = new Date(
            NOW.getTime() - ORPHAN_BLOB_MIN_AGE_MS
        );
        // 3rd `lt` call overall — after resultCutoff (1st, keyed on
        // analysisHistory.generatedAt) and promptCutoff (2nd, same column) —
        // is the orphan-sweep age guard, keyed on `firstSeenAt` instead.
        expect(ltSpy).toHaveBeenNthCalledWith(
            3,
            analysisPromptBlobs.firstSeenAt,
            expectedBlobAgeCutoff
        );
        // The guard runs alongside, not instead of, the existing
        // reference checks.
        expect(notExistsSpy).toHaveBeenCalledTimes(2);
    });

    it('still deletes an unreferenced blob once it clears the age guard', async () => {
        const { db, spies } = makePruneDb({
            deletedBlobHashes: [{ hash: 'old-orphan' }],
        });
        const repository = new DrizzleAnalysisHistoryRepository(db);
        const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

        await repository.pruneAnalysisHistory(NOW);

        expect(spies.deleteFn).toHaveBeenCalledWith(analysisPromptBlobs);
        expect(spies.blobReturning).toHaveBeenCalledTimes(1);
        expect(logSpy).toHaveBeenCalledWith(
            expect.stringContaining('1 orphan blob(s) deleted')
        );

        logSpy.mockRestore();
    });

    it('never throws on a DB failure and returns zeroed counts', async () => {
        const { db } = makePruneDb({ rejectAt: 'deleteHistory' });
        const repository = new DrizzleAnalysisHistoryRepository(db);
        const consoleError = vi
            .spyOn(console, 'error')
            .mockImplementation(() => {});

        await expect(repository.pruneAnalysisHistory(NOW)).resolves.toEqual({
            rowsDeleted: 0,
            promptsCleared: 0,
        });

        expect(consoleError).toHaveBeenCalledWith(
            '[analysisHistoryRepository] pruneAnalysisHistory failed:',
            expect.any(Error)
        );
        consoleError.mockRestore();
    });

    it('defaults `now` to the current time when omitted', async () => {
        const { db } = makePruneDb();
        const repository = new DrizzleAnalysisHistoryRepository(db);

        await expect(repository.pruneAnalysisHistory()).resolves.toEqual({
            rowsDeleted: 0,
            promptsCleared: 0,
        });
    });

    it('저장 실패가 DB 에러여도 접두사는 그대로고 파라미터는 로그에 없다', async () => {
        const rejecting = {
            values: () => ({
                onConflictDoNothing: () => Promise.reject(plantedDbError()),
            }),
        };
        const db = {
            insert: vi.fn(() => rejecting),
        } as unknown as SiglensDatabase;
        const consoleError = vi
            .spyOn(console, 'error')
            .mockImplementation(() => {});
        try {
            await new DrizzleAnalysisHistoryRepository(db).saveAnalysisHistory({
                symbol: 'AAPL',
                timeframe: '1Day',
                tab: 'technical',
                modelId: 'analysis-worker',
                personalized: false,
                locale: 'ko',
                result: readableResult,
                generatedAt: new Date('2026-08-30T00:00:00.000Z'),
                prompt: promptRecord,
            });
            expect(consoleError).toHaveBeenCalledWith(
                '[analysisHistoryRepository] persist failed:',
                'Error code=57014'
            );
            expectLogWithoutPlantedSecrets(consoleError);
        } finally {
            consoleError.mockRestore();
        }
    });
});
