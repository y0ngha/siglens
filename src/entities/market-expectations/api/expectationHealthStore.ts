import 'server-only';
import {
    EMPTY_HEALTH,
    type HealthUnitKey,
    type SourceHealthState,
} from '@/entities/market-expectations/lib/sourceHealth';
import { SECONDS_PER_DAY } from '@/shared/config/time';
import { readRedisRecord, writeRedisRecord } from './expectationRedis';

/** 마지막 정상 기록이 이 기간 안에는 남도록 알림 기준(26시간)보다 훨씬 길게 둔다. */
const HEALTH_TTL_SECONDS = 7 * SECONDS_PER_DAY;

/** 단위 이름이 그대로 키 끝에 붙는다(`mx:health:v1:zq`, 부분이면 `mx:health:v1:fred:T10YIE`). */
const healthKey = (unit: HealthUnitKey): string => `mx:health:v1:${unit}`;

export interface ExpectationHealthStore {
    /** Redis가 없거나 읽기가 실패하면 `EMPTY_HEALTH`(알림이 서지 않는다). 쓰기가 실패하면 경고 로그를 남긴다. */
    read(unit: HealthUnitKey): Promise<SourceHealthState>;
    write(unit: HealthUnitKey, state: SourceHealthState): Promise<void>;
}

const isIsoOrNull = (value: unknown): value is string | null =>
    value === null || typeof value === 'string';

export const redisHealthStore: ExpectationHealthStore = {
    async read(unit) {
        const record = await readRedisRecord(healthKey(unit));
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
    async write(unit, state) {
        const written = await writeRedisRecord(
            healthKey(unit),
            state,
            HEALTH_TTL_SECONDS
        );
        // 건강 상태가 저장되지 않으면 실패 구간이 쌓이지 않아 소스 장애 알림이 서지 않는다.
        if (!written) {
            console.warn(
                `[market-expectations] health store unavailable — source alerts cannot fire (${unit})`
            );
        }
    },
};
