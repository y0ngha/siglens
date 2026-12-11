import { redisExpectationCache } from '@/entities/market-expectations/api/expectationCache';
import { DrizzleExpectationRepository } from '@/entities/market-expectations/api/expectationRepository';
import { readCalendarEstimates } from '@/entities/market-expectations/api/readCalendarEstimates';
import type { ExpectationsSource } from '@/entities/market-expectations/lib/expectationsSource';
import { getDatabaseClient } from '@/shared/db/client';

const repository = (): DrizzleExpectationRepository =>
    new DrizzleExpectationRepository(getDatabaseClient().db);

/** 운영 저장소(Redis 최신값 + Postgres 스냅샷·결과 기록)에 붙는 `ExpectationsSource`. */
export const liveExpectationsSource: ExpectationsSource = {
    readLatest: family => redisExpectationCache.readLatest(family),
    readZqRaw: now => redisExpectationCache.readZqRaw(now),
    weekAgoMany: (subjects, now) => repository().weekAgoMany(subjects, now),
    listRecentOutcomes: limit => repository().listRecentOutcomes(limit),
    readCalendarEstimates: now => readCalendarEstimates(now),
};
