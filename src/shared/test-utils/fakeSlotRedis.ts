import { MS_PER_SECOND } from '@/shared/config/time';

interface Entry {
    readonly value: unknown;
    readonly expiresAt: number;
}

interface SetOptions {
    readonly nx?: boolean;
    readonly ex?: number;
}

/**
 * `createGenerationSlot`을 실물로 돌리기 위한 인메모리 Redis. 만료를 `Date.now()`로 재어 가짜 시계를 따른다.
 *
 * `eval`은 Lua를 해석하지 않는다. 슬롯이 쓰는 두 스크립트만 인자 수로 갈라 흉내 낸다: 기대 값 하나면 compare-and-delete,
 * 셋(기대 값·새 값·초)이면 compare-and-set.
 */
interface FakeSlotRedis {
    readonly client: {
        set(
            key: string,
            value: unknown,
            options?: SetOptions
        ): Promise<unknown>;
        get(key: string): Promise<unknown>;
        eval(
            script: string,
            keys: readonly string[],
            args: readonly string[]
        ): Promise<number>;
    };
    /** 테스트가 상태를 직접 심는다(쓰기 실패 설정을 따르지 않는다). */
    seed(key: string, value: unknown, seconds: number): void;
    /** 살아 있는 값. 없거나 만료됐으면 `null`. */
    valueOf(key: string): unknown;
    /** 만료까지 남은 초. 없으면 0. */
    secondsLeft(key: string): number;
    /** 상태 이름. 생성 중이면 토큰을 뗀 `generating`. 없으면 `null`. */
    stateOf(key: string): string | null;
    /** true면 모든 쓰기가 던진다(읽기는 된다). */
    setWriteFailure(failing: boolean): void;
    /** 모든 값과 쓰기 실패 설정을 지운다. */
    reset(): void;
}

function createFakeSlotRedis(): FakeSlotRedis {
    const entries = new Map<string, Entry>();
    const state = { failsWrites: false };
    const live = (key: string): Entry | undefined => {
        const entry = entries.get(key);
        return entry !== undefined && entry.expiresAt > Date.now()
            ? entry
            : undefined;
    };
    const assertWritable = (): void => {
        if (state.failsWrites) throw new Error('write rejected');
    };
    /** 실제 Redis처럼 양의 정수가 아닌 EX는 거절한다 — 받아 주면 잘못된 수명이 "만료됨"으로 보여 숨는다. */
    const expiryAfter = (seconds: number): number => {
        if (!Number.isInteger(seconds) || seconds <= 0)
            throw new Error('ERR invalid expire time');
        return Date.now() + seconds * MS_PER_SECOND;
    };
    return {
        client: {
            set: async (key, value, { nx, ex } = {}) => {
                assertWritable();
                if (nx === true && live(key) !== undefined) return null;
                entries.set(key, {
                    value,
                    expiresAt: ex === undefined ? Infinity : expiryAfter(ex),
                });
                return 'OK';
            },
            get: async key => live(key)?.value ?? null,
            eval: async (_script, [key = ''], [expected, next, seconds]) => {
                assertWritable();
                const current = live(key)?.value;
                if (current === undefined || String(current) !== expected)
                    return 0;
                if (next === undefined) entries.delete(key);
                else
                    entries.set(key, {
                        value: next,
                        expiresAt: expiryAfter(Number(seconds)),
                    });
                return 1;
            },
        },
        seed: (key, value, seconds) => {
            entries.set(key, {
                value,
                expiresAt: Date.now() + seconds * MS_PER_SECOND,
            });
        },
        valueOf: key => live(key)?.value ?? null,
        stateOf: key => {
            const value = live(key)?.value;
            return value === undefined
                ? null
                : String(value).replace(/^generating:.*$/, 'generating');
        },
        secondsLeft: key => {
            const entry = live(key);
            return entry === undefined
                ? 0
                : (entry.expiresAt - Date.now()) / MS_PER_SECOND;
        },
        setWriteFailure: failing => {
            state.failsWrites = failing;
        },
        reset: () => {
            entries.clear();
            state.failsWrites = false;
        },
    };
}

/** `redisClient`를 통째로 바꾸는 테스트가 팩토리 안팎에서 함께 쓰는 인스턴스. */
export const slotRedis = createFakeSlotRedis();
