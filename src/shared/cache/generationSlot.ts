import 'server-only';
import { randomUUID } from 'node:crypto';
import { STREAM_DEADLINE_MS } from '@/shared/config/streamDeadline';
import { MS_PER_SECOND, SECONDS_PER_MINUTE } from '@/shared/config/time';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { getRedisClient } from './redisClient';

/**
 * 생성에 실패했을 때 다시 만들기까지의 대기(초).
 *
 * 프리웜 크론은 5분마다 돈다. 자리를 바로 풀면 모델이 불안정한 동안 틱마다 비용을 내고, 1시간 쿨다운을 그대로 두면
 * 한 번의 깨진 답이 한 시간의 공백이 된다. 12분이면 두 틱을 건너뛰고 세 번째 틱에 다시 시도한다.
 */
const GENERATION_BACKOFF_SECONDS = 12 * SECONDS_PER_MINUTE;

/**
 * 생성 중 표시의 수명(초). 방문자 생성을 끊는 마감보다 1분 길어, 마감까지 간 생성도 자기 표시가 있는 동안 결과를 적는다.
 * 프로세스가 죽어 결과를 적지 못하면 이 시간 뒤에 자리가 풀린다.
 */
const GENERATION_IN_FLIGHT_SECONDS =
    STREAM_DEADLINE_MS / MS_PER_SECOND + SECONDS_PER_MINUTE;

/** 생성 중 값은 `generating:<토큰>`이다. 토큰이 소유자를 가린다. */
const GENERATING_PREFIX = 'generating:';
const BACKOFF = 'backoff';
const COOLDOWN = 'cooldown';

/** KEYS[1]=자리, ARGV=[기대 값, 새 값, 수명(초)] — 저장된 값이 기대한 그대로일 때만 바꾼다(compare-and-set). */
const COMPARE_AND_SET_SCRIPT =
    "if redis.call('get', KEYS[1]) == ARGV[1] then redis.call('set', KEYS[1], ARGV[2], 'EX', ARGV[3]) return 1 else return 0 end";

/** KEYS[1]=자리, ARGV[1]=기대 값 — 저장된 값이 기대한 그대로일 때만 지운다(compare-and-delete). `createRedisLease`와 같다. */
const COMPARE_AND_DELETE_SCRIPT =
    "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end";

/**
 * 생성해도 된다는 허락. 뒤처리는 모두 **자리에 아직 이 허락의 토큰이 있을 때만** 적용된다 — 표시가 만료돼 다음 사람이
 * 잡았으면 아무것도 바꾸지 않는다. 실패는 삼킨다(TTL이 결국 푼다).
 */
export interface GenerationLease {
    /**
     * 자리를 실제로 적었는가. false는 Redis를 쓸 수 없어 기록 없이 허락했다는 뜻이다(fail-open). 이미 캐시된 값을 무시하는
     * 강제 생성에는 쓰지 않는다 — 대기도 적히지 않아 부를 때마다 비용이 나간다.
     */
    readonly isRecorded: boolean;
    /** 성공: 쿨다운으로 바꾼다. 쿨다운이 없는 자리면 비운다. */
    complete: () => Promise<void>;
    /**
     * 실패: 짧은 대기로 바꾼다. 이유는 가리지 않는다. 토큰 상한에서 잘린 답, 빈 본문의 반복, 해석 실패, 우리 마감의
     * 중단(클라이언트의 이탈은 core에 전달되지 않는다 — `withDeadline`)은 모두 비용이 나간 뒤인데, core는 이들을 호출
     * 실패와 구분할 코드 없이 올린다.
     */
    fail: () => Promise<void>;
    /** 모델을 부르지 않고 끝났을 때 비운다. */
    release: () => Promise<void>;
}

/** 잡지 못한 자리. `value`는 읽은 그대로의 값으로, 넘겨받을 때 비교한다. */
interface HeldSlot {
    readonly state: 'generating' | typeof BACKOFF | typeof COOLDOWN | 'unknown';
    readonly value: string | null;
}

/** LLM 생성 자리. 인자 하나로 키가 정해진다. */
interface GenerationSlot<A> {
    /** 자리를 잡는다. 이미 누가 쥐었으면 `null`. */
    claim: (arg: A) => Promise<GenerationLease | null>;
    /** {@link claim}과 같되, 잡지 못했으면 읽은 상태를 돌려준다. */
    claimOrRead: (arg: A) => Promise<GenerationLease | HeldSlot>;
    /** 쿨다운을 `value`에서 생성 중으로 바꾼다. 그사이 값이 바뀌었으면 `null`. */
    takeOver: (arg: A, value: string) => Promise<GenerationLease | null>;
    /** 지금 상태만 읽는다. */
    read: (arg: A) => Promise<HeldSlot>;
}

function isLease(claim: GenerationLease | HeldSlot): claim is GenerationLease {
    return 'isRecorded' in claim;
}

/** 모르는 값(이 형식 전에 적힌 `1`)은 쿨다운이다. 비었거나 읽지 못하면 `unknown`. */
function toHeldSlot(value: string | null): HeldSlot {
    if (value === null) return { state: 'unknown', value };
    if (value === BACKOFF) return { state: BACKOFF, value };
    if (value.startsWith(GENERATING_PREFIX))
        return { state: 'generating', value };
    return { state: COOLDOWN, value };
}

/**
 * LLM 생성 자리 팩토리 — 자리를 잡은 한 명만 만들고, 끝난 뒤의 쿨다운과 실패 뒤의 대기를 같은 키에 적는다.
 *
 * `createRedisSlot`과 달리 잡지 못한 이유(생성 중·대기·쿨다운)를 알려 준다. 모든 전이는 원자적이다: 빈 자리는 `SET NX`로,
 * 나머지는 읽은 값(또는 자기 토큰)과 비교하는 스크립트로만 바꾼다.
 *
 * Redis 미설정·쓰기 실패는 fail-open(`isRecorded: false`)이다. 비용 절감 장치라, 막혀서 글이 아예 안 나오는 쪽보다 낫다.
 *
 * @param cooldownSeconds 성공 뒤의 쿨다운(초). `null`이면 쿨다운 없이 비운다.
 */
export function createGenerationSlot<A>(
    keyFn: (arg: A) => string,
    cooldownSeconds: number | null,
    logPrefix: string
): GenerationSlot<A> {
    const logFailure = (step: string, error: unknown): void =>
        console.error(
            `${logPrefix} ${step} failed`,
            redactDbErrorForLog(error)
        );

    /** 값이 `expected` 그대로일 때만 바꾼다(`next`가 없으면 지운다). 바꿨으면 true. */
    async function transition(
        arg: A,
        expected: string,
        next: { readonly value: string; readonly seconds: number } | null
    ): Promise<boolean> {
        const redis = getRedisClient();
        if (redis === null) return false;
        const keys = [keyFn(arg)];
        try {
            const changed =
                next === null
                    ? await redis.eval(COMPARE_AND_DELETE_SCRIPT, keys, [
                          expected,
                      ])
                    : await redis.eval(COMPARE_AND_SET_SCRIPT, keys, [
                          expected,
                          next.value,
                          String(next.seconds),
                      ]);
            return changed === 1;
        } catch (error) {
            logFailure('transition', error);
            return false;
        }
    }

    function leaseOf(
        arg: A,
        value: string,
        isRecorded: boolean
    ): GenerationLease {
        const release = async (): Promise<void> => {
            await transition(arg, value, null);
        };
        return {
            isRecorded,
            release,
            complete: async () => {
                if (cooldownSeconds === null) return release();
                await transition(arg, value, {
                    value: COOLDOWN,
                    seconds: cooldownSeconds,
                });
            },
            fail: async () => {
                await transition(arg, value, {
                    value: BACKOFF,
                    seconds: GENERATION_BACKOFF_SECONDS,
                });
            },
        };
    }

    async function read(arg: A): Promise<HeldSlot> {
        try {
            const value = await getRedisClient()?.get<unknown>(keyFn(arg));
            // 클라이언트는 옛 값 `1`을 숫자로 풀어 준다 — 저장된 문자열로 되돌려야 비교가 맞는다.
            return toHeldSlot(
                value === null || value === undefined ? null : String(value)
            );
        } catch (error) {
            logFailure('read', error);
            return toHeldSlot(null);
        }
    }

    async function claimOrRead(arg: A): Promise<GenerationLease | HeldSlot> {
        const value = `${GENERATING_PREFIX}${randomUUID()}`;
        const redis = getRedisClient();
        if (redis === null) return leaseOf(arg, value, false);
        try {
            const result = await redis.set(keyFn(arg), value, {
                nx: true,
                ex: GENERATION_IN_FLIGHT_SECONDS,
            });
            if (result === 'OK') return leaseOf(arg, value, true);
        } catch (error) {
            logFailure('claim', error);
            return leaseOf(arg, value, false);
        }
        return read(arg);
    }

    return {
        claimOrRead,
        claim: async arg => {
            const claim = await claimOrRead(arg);
            return isLease(claim) ? claim : null;
        },
        takeOver: async (arg, expected) => {
            const value = `${GENERATING_PREFIX}${randomUUID()}`;
            const isTaken = await transition(arg, expected, {
                value,
                seconds: GENERATION_IN_FLIGHT_SECONDS,
            });
            return isTaken ? leaseOf(arg, value, true) : null;
        },
        read,
    };
}

/**
 * 방문자가 캐시 miss 뒤에 할 일.
 * - `generate`: 자리를 잡았다. 만들고 `lease`로 뒤처리한다.
 * - `join`: 누가 만드는 중이고 저장된 글이 없다. 자리를 건드리지 않고 core의 같은 생성을 부르면 진행 중인 호출에 합쳐진다.
 * - `stored`: 저장된 글을 준다. `null`이면 줄 것이 없다.
 */
type VisitorTurn<T> =
    | { readonly kind: 'generate'; readonly lease: GenerationLease }
    | { readonly kind: 'join' }
    | { readonly kind: 'stored'; readonly saved: T | null };

/**
 * 방문자 경로의 공통 규칙. 자리를 잡으면 만들고, 못 잡으면 저장된 글을 준다. 저장된 글도 없으면:
 * - 끝난 생성의 쿨다운만 남은 콜드 스타트(글이 만료됐거나 저장에 실패했다)면 자리를 넘겨받아 만든다. 여럿이 와도 한 명만
 *   넘겨받는다.
 * - 누가 만드는 중이면 그 생성에 합친다(`join`).
 * - 실패 뒤의 대기 중이거나 상태를 모르면 만들지 않는다.
 *
 * 그래서 모델은 자리를 쥔 호출만 부른다. 예외는 둘이다: Redis를 쓸 수 없을 때의 fail-open과 `join`. `join`은 core가 캐시
 * 키로 합치므로, 쥔 쪽의 입력이 이미 달라졌거나 그 프로세스가 죽었으면 표시가 만료될 때까지 따로 부를 수 있다.
 */
export async function takeVisitorTurn<A, T>(
    slot: GenerationSlot<A>,
    arg: A,
    readSaved: () => Promise<T | null>
): Promise<VisitorTurn<T>> {
    const claim = await slot.claimOrRead(arg);
    if (isLease(claim)) return { kind: 'generate', lease: claim };
    const saved = await readSaved();
    if (saved !== null) return { kind: 'stored', saved };
    if (claim.state !== COOLDOWN || claim.value === null)
        return claim.state === 'generating'
            ? { kind: 'join' }
            : { kind: 'stored', saved };
    const lease = await slot.takeOver(arg, claim.value);
    if (lease !== null) return { kind: 'generate', lease };
    // 읽은 뒤 값이 바뀌었다 — 다른 방문자가 먼저 넘겨받았으면 그 생성에 합친다.
    return (await slot.read(arg)).state === 'generating'
        ? { kind: 'join' }
        : { kind: 'stored', saved };
}
