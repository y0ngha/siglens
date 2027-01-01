import 'server-only';
import type {
    AnalysisResponse,
    FundamentalAnalysisResponse,
    NewsAnalysisResponse,
    OptionsAnalysisResponse,
    Timeframe,
} from '@y0ngha/siglens-core';
import { randomUUID } from 'node:crypto';
import { getRedisClient } from '@/shared/cache/redisClient';
import { TIMEFRAMES } from '@/shared/config/market';
import { PUBLIC_API_CLIENT_ANALYSIS } from '@/shared/config/publicApi';
import { isLocale, type Locale } from '@/shared/i18n/locales';
import {
    isClientAnalysisKind,
    usesTimeframe,
    type ClientAnalysisKind,
} from '@/shared/lib/clientAnalysisKinds';

const STATE_KEY_PREFIX = 'siglens-api:client-analysis:';
const RESULT_KEY_PREFIX = 'siglens-api:client-result:';
const TIMEFRAME_VALUES: ReadonlySet<unknown> = new Set(TIMEFRAMES);
const DAILY_OR_LONGER: ReadonlySet<Timeframe> = new Set(['1Day', '1Week']);

/** 어떤 분석인지. 시간대를 쓰지 않는 종류도 기본값을 담는다. */
export interface ClientAnalysisSubject {
    readonly symbol: string;
    readonly kind: ClientAnalysisKind;
    readonly timeframe: Timeframe;
    readonly locale: Locale;
}

/** 프롬프트를 내준 뒤 답변을 마무리하는 데 필요한 것. */
export interface ClientAnalysisRecord extends ClientAnalysisSubject {
    /** 시세 공급자의 심볼(`^SPX` 등). 요청 심볼과 같으면 없을 수 있다. 마무리할 때 현재가를 같은 심볼로 읽는다. */
    readonly fmpSymbol?: string;
    /** core handoff의 `state`. 그대로 믿고 쓰는 값이라 클라이언트에 내보내지 않는다. */
    readonly state: string;
}

/** 종합 분석이 재료로 읽는 종류와 그 결과. 나머지 종류는 다시 읽는 곳이 없어 보관하지 않는다. */
export interface ClientAxisResults {
    readonly technical: AnalysisResponse;
    readonly fundamental: FundamentalAnalysisResponse;
    readonly news: NewsAnalysisResponse;
    readonly options: OptionsAnalysisResponse;
}

/** 회원 id가 키에 들어 있어, 남의 분석 id를 알아도 읽을 수 없다. */
const stateKey = (userId: string, id: string): string =>
    `${STATE_KEY_PREFIX}${userId}:${id}`;

const resultKey = (
    userId: string,
    { symbol, kind, timeframe, locale }: ClientAnalysisSubject
): string =>
    [
        `${RESULT_KEY_PREFIX}${userId}`,
        kind,
        symbol,
        ...(usesTimeframe(kind) ? [timeframe] : []),
        locale,
    ].join(':');

function isClientAnalysisRecord(value: unknown): value is ClientAnalysisRecord {
    return (
        typeof value === 'object' &&
        value !== null &&
        'symbol' in value &&
        typeof value.symbol === 'string' &&
        'kind' in value &&
        isClientAnalysisKind(value.kind) &&
        'timeframe' in value &&
        TIMEFRAME_VALUES.has(value.timeframe) &&
        'locale' in value &&
        typeof value.locale === 'string' &&
        isLocale(value.locale) &&
        (!('fmpSymbol' in value) ||
            value.fmpSymbol === undefined ||
            typeof value.fmpSymbol === 'string') &&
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
    await requireRedis().set(stateKey(userId, id), record, {
        ex: PUBLIC_API_CLIENT_ANALYSIS.stateTtlSeconds,
    });
    return id;
}

/** 이 회원의 기록을 읽는다. 없거나 만료됐으면 `null`. 읽어도 지우지 않아 고친 답변을 다시 낼 수 있다. */
export async function readClientAnalysis(
    userId: string,
    id: string
): Promise<ClientAnalysisRecord | null> {
    const value: unknown = await requireRedis().get(stateKey(userId, id));
    return isClientAnalysisRecord(value) ? value : null;
}

/** 보관한 축 분석과 만든 시각. */
export interface ClientAxisRecord<K extends keyof ClientAxisResults> {
    readonly savedAt: string;
    readonly result: ClientAxisResults[K];
}

/** 보관한 축 분석의 모양인가. 결과의 속은 보지 않는다: 저장할 때 core가 검증했고, 종류는 키가 정한다. */
function isClientAxisRecord<K extends keyof ClientAxisResults>(
    value: unknown
): value is ClientAxisRecord<K> {
    return (
        typeof value === 'object' &&
        value !== null &&
        'savedAt' in value &&
        typeof value.savedAt === 'string' &&
        'result' in value &&
        typeof value.result === 'object' &&
        value.result !== null
    );
}

/** 분봉의 기술적 분석은 금세 낡으므로 짧게 둔다. */
function resultTtlSeconds({ kind, timeframe }: ClientAnalysisSubject): number {
    const { resultTtlSeconds: daily, intradayResultTtlSeconds: intraday } =
        PUBLIC_API_CLIENT_ANALYSIS;
    return usesTimeframe(kind) && !DAILY_OR_LONGER.has(timeframe)
        ? intraday
        : daily;
}

/** 회원이 만든 축 분석을 그 회원의 종합 분석이 재료로 쓰도록 보관한다. 공유 캐시가 아니라 이 회원의 키에만 쓴다. */
export async function saveClientAxisResult<K extends keyof ClientAxisResults>(
    userId: string,
    subject: ClientAnalysisSubject & { readonly kind: K },
    result: ClientAxisResults[K]
): Promise<void> {
    const record: ClientAxisRecord<K> = {
        savedAt: new Date().toISOString(),
        result,
    };
    await requireRedis().set(resultKey(userId, subject), record, {
        ex: resultTtlSeconds(subject),
    });
}

/** 이 회원이 만들어 둔 축 분석. 없거나 만료됐거나 모양이 다르면 `null`. */
export async function readClientAxisResult<K extends keyof ClientAxisResults>(
    userId: string,
    subject: ClientAnalysisSubject & { readonly kind: K }
): Promise<ClientAxisRecord<K> | null> {
    const value: unknown = await requireRedis().get(resultKey(userId, subject));
    return isClientAxisRecord<K>(value) ? value : null;
}
