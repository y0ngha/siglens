import 'server-only';
import type { BucketSignature } from '@/entities/market-expectations/lib/bucketChange';
import { SECONDS_PER_DAY } from '@/shared/config/time';
import { readRedisRecord, writeRedisRecord } from './expectationRedis';

/** 시간당 tick이 매번 덮어쓴다. 하루 이틀 비어도 다음 tick이 "바뀜"으로 세 한 번 더 굽는 것뿐이라 짧게 둔다. */
const BUCKET_SIGNATURE_TTL_SECONDS = 2 * SECONDS_PER_DAY;
const BUCKET_SIGNATURE_KEY = 'mx:bucketsig:v1';

export interface ExpectationBucketStore {
    /** 직전 tick이 남긴 서명. 없거나 만료·읽기 실패·모양 불일치면 `null`(바뀐 것으로 센다). */
    read(): Promise<BucketSignature | null>;
    write(signature: BucketSignature): Promise<void>;
}

const isSignature = (
    record: Record<string, unknown>
): record is Record<string, number> =>
    Object.values(record).every(value => typeof value === 'number');

export const redisBucketStore: ExpectationBucketStore = {
    async read() {
        const record = await readRedisRecord(BUCKET_SIGNATURE_KEY);
        return record !== null && isSignature(record) ? record : null;
    },
    async write(signature) {
        const written = await writeRedisRecord(
            BUCKET_SIGNATURE_KEY,
            signature,
            BUCKET_SIGNATURE_TTL_SECONDS
        );
        // 서명이 저장되지 않으면 매 tick이 바뀐 것으로 세어 페이지를 한 시간마다 새로 굽는다.
        if (!written) {
            console.warn(
                '[market-expectations] bucket signature not stored — page will be revalidated every tick'
            );
        }
    },
};
