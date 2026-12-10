import 'server-only';
import {
    EMPTY_HEALTH,
    type SourceHealthState,
} from '@/entities/market-expectations/lib/sourceHealth';
import type { ExpectationSourceGroup } from '@/entities/market-expectations/model';
import { SECONDS_PER_DAY } from '@/shared/config/time';
import { readRedisRecord, writeRedisRecord } from './expectationRedis';

/** 마지막 정상 기록이 이 기간 안에는 남도록 알림 기준(26시간)보다 훨씬 길게 둔다. */
const HEALTH_TTL_SECONDS = 7 * SECONDS_PER_DAY;

const healthKey = (group: ExpectationSourceGroup): string =>
    `mx:health:v1:${group}`;

export interface ExpectationHealthStore {
    /** Redis가 없거나 읽기가 실패하면 `EMPTY_HEALTH`(알림이 서지 않는다). 쓰기가 실패하면 경고 로그를 남긴다. */
    read(group: ExpectationSourceGroup): Promise<SourceHealthState>;
    write(
        group: ExpectationSourceGroup,
        state: SourceHealthState
    ): Promise<void>;
}

const isIsoOrNull = (value: unknown): value is string | null =>
    value === null || typeof value === 'string';

export const redisHealthStore: ExpectationHealthStore = {
    async read(group) {
        const record = await readRedisRecord(healthKey(group));
        if (
            record === null ||
            !isIsoOrNull(record.lastOkAt) ||
            !isIsoOrNull(record.failingSince)
        ) {
            return EMPTY_HEALTH;
        }
        return {
            lastOkAt: record.lastOkAt,
            failingSince: record.failingSince,
        };
    },
    async write(group, state) {
        const written = await writeRedisRecord(
            healthKey(group),
            state,
            HEALTH_TTL_SECONDS
        );
        // 건강 상태가 저장되지 않으면 실패 구간이 쌓이지 않아 소스 장애 알림이 서지 않는다.
        if (!written) {
            console.warn(
                `[market-expectations] health store unavailable — source alerts cannot fire (${group})`
            );
        }
    },
};
