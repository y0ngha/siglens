import 'server-only';
import type {
    ExpectationFamily,
    LatestExpectations,
    MarketExpectation,
    ZqRaw,
} from '@/entities/market-expectations/model';
import { MS_PER_HOUR, SECONDS_PER_HOUR } from '@/shared/config/time';
import { readRedisRecord, writeRedisRecord } from './expectationRedis';

/** 가족별 최신 값. 한 시간마다 새로 쓰므로 두 번 거르는 동안(3시간) 살아 있다. */
const LATEST_TTL_SECONDS = 3 * SECONDS_PER_HOUR;
/** ZQ 마지막 정상 원본의 보관·유효 시간. 일일 스냅샷이 이 값으로 대신할 수 있는 한계다. */
const ZQ_RAW_MAX_AGE_HOURS = 26;

const latestKey = (family: ExpectationFamily): string =>
    `mx:latest:v1:${family}`;
const ZQ_RAW_KEY = 'mx:zq:raw';
const sourceKey = (name: string): string => `mx:source:v1:${name}`;

export interface ExpectationCache {
    readLatest(family: ExpectationFamily): Promise<LatestExpectations | null>;
    writeLatest(
        family: ExpectationFamily,
        latest: LatestExpectations
    ): Promise<boolean>;
    /** 마지막 정상 ZQ 원본. 26시간이 지났으면 `null`. */
    readZqRaw(now: Date): Promise<ZqRaw | null>;
    writeZqRaw(raw: ZqRaw): Promise<boolean>;
    /** 느리게 바뀌는 출처(FRED·CFTC)의 매핑 결과 사본. 만료됐으면 `null`. */
    readSource(name: string): Promise<readonly MarketExpectation[] | null>;
    writeSource(
        name: string,
        items: readonly MarketExpectation[],
        ttlSeconds: number
    ): Promise<boolean>;
}

function asLatest(record: Record<string, unknown> | null) {
    if (
        record === null ||
        typeof record.asOf !== 'string' ||
        !Array.isArray(record.items)
    ) {
        return null;
    }
    // 우리가 쓴 모양이고 TTL이 짧아 항목 안쪽까지 다시 검증하지 않는다.
    return record as unknown as LatestExpectations;
}

export const redisExpectationCache: ExpectationCache = {
    async readLatest(family) {
        return asLatest(await readRedisRecord(latestKey(family)));
    },
    writeLatest(family, latest) {
        return writeRedisRecord(latestKey(family), latest, LATEST_TTL_SECONDS);
    },
    async readZqRaw(now) {
        const record = await readRedisRecord(ZQ_RAW_KEY);
        if (
            record === null ||
            typeof record.asOf !== 'string' ||
            !Array.isArray(record.contracts)
        ) {
            return null;
        }
        const ageMs = now.getTime() - Date.parse(record.asOf);
        if (!(ageMs <= ZQ_RAW_MAX_AGE_HOURS * MS_PER_HOUR)) return null;
        // 우리가 `writeZqRaw`로 쓴 모양이고 키 TTL이 26시간이라 계약 안쪽까지 다시 검증하지 않는다(위에서 `asOf`·`contracts`만 확인).
        return record as unknown as ZqRaw;
    },
    writeZqRaw(raw) {
        return writeRedisRecord(
            ZQ_RAW_KEY,
            raw,
            ZQ_RAW_MAX_AGE_HOURS * SECONDS_PER_HOUR
        );
    },
    async readSource(name) {
        const record = await readRedisRecord(sourceKey(name));
        // 우리가 `writeSource`로 쓴 `{ items }`이고 TTL이 짧아 항목 안쪽까지 다시 검증하지 않는다(`asLatest`와 같은 근거).
        return record !== null && Array.isArray(record.items)
            ? (record.items as MarketExpectation[])
            : null;
    },
    writeSource(name, items, ttlSeconds) {
        return writeRedisRecord(sourceKey(name), { items }, ttlSeconds);
    },
};
