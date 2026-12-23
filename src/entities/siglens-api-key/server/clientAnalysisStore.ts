import 'server-only';
import type { Timeframe } from '@y0ngha/siglens-core';
import { randomUUID } from 'node:crypto';
import { getRedisClient } from '@/shared/cache/redisClient';
import { TIMEFRAMES } from '@/shared/config/market';
import { PUBLIC_API_CLIENT_ANALYSIS } from '@/shared/config/publicApi';

const KEY_PREFIX = 'siglens-api:client-analysis:';
const TIMEFRAME_VALUES: ReadonlySet<unknown> = new Set(TIMEFRAMES);

/** 프롬프트를 내준 뒤 답변을 마무리하는 데 필요한 것. */
export interface ClientAnalysisRecord {
    readonly symbol: string;
    readonly timeframe: Timeframe;
    /** core `AnalysisHandoff.state`. 그대로 믿고 쓰는 값이라 클라이언트에 내보내지 않는다. */
    readonly state: string;
}

/** 회원 id가 키에 들어 있어, 남의 분석 id를 알아도 읽을 수 없다. */
const keyOf = (userId: string, id: string): string =>
    `${KEY_PREFIX}${userId}:${id}`;

function isRecord(value: unknown): value is ClientAnalysisRecord {
    return (
        typeof value === 'object' &&
        value !== null &&
        'symbol' in value &&
        typeof value.symbol === 'string' &&
        'timeframe' in value &&
        TIMEFRAME_VALUES.has(value.timeframe) &&
        'state' in value &&
        typeof value.state === 'string'
    );
}

function requireRedis(): NonNullable<ReturnType<typeof getRedisClient>> {
    const redis = getRedisClient();
    if (redis === null) throw new Error('client analysis store unavailable');
    return redis;
}

/** 기록을 저장하고 답변을 낼 때 쓸 id를 돌려준다. 저장하지 못하면 던진다(답변을 받을 수 없는 프롬프트를 내주지 않는다). */
export async function saveClientAnalysis(
    userId: string,
    record: ClientAnalysisRecord
): Promise<string> {
    const id = randomUUID();
    await requireRedis().set(keyOf(userId, id), record, {
        ex: PUBLIC_API_CLIENT_ANALYSIS.stateTtlSeconds,
    });
    return id;
}

/** 이 회원의 기록을 읽는다. 없거나 만료됐으면 `null`. 읽어도 지우지 않아 고친 답변을 다시 낼 수 있다. */
export async function readClientAnalysis(
    userId: string,
    id: string
): Promise<ClientAnalysisRecord | null> {
    const value: unknown = await requireRedis().get(keyOf(userId, id));
    return isRecord(value) ? value : null;
}
