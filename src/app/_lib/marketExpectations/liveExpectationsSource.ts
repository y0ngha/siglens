import { redisExpectationCache } from '@/entities/market-expectations/api/expectationCache';
import { DrizzleExpectationRepository } from '@/entities/market-expectations/api/expectationRepository';
import { getDatabaseClient } from '@/shared/db/client';
import type { ExpectationsSource } from '@/views/market-expectations/lib/expectationsSource';

const repository = (): DrizzleExpectationRepository =>
    new DrizzleExpectationRepository(getDatabaseClient().db);

/** 운영 저장소(Redis 최신값 + Postgres 스냅샷·결과 기록)에 붙는 `ExpectationsSource`. */
export const liveExpectationsSource: ExpectationsSource = {
    readLatest: family => redisExpectationCache.readLatest(family),
    readZqRaw: now => redisExpectationCache.readZqRaw(now),
    weekAgoMany: (subjects, now) => repository().weekAgoMany(subjects, now),
    listRecentOutcomes: limit => repository().listRecentOutcomes(limit),
};
