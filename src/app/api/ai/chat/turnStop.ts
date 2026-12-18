import 'server-only';
import { getRedisClient } from '@/shared/cache/redisClient';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';

/**
 * 중지 표시 보관 시간. 턴 상한(600초)보다 길게 둬, 끊긴 턴이 끝날 때까지 표시가 남게 한다.
 * 표시는 멈출 턴을 가리킨다: 클라이언트가 그 턴의 시작 시각(`meta.startedAt`)을 알면 `turn:<시작 시각>`으로 그 턴만,
 * 모르면(`meta` 전에 중지) 요청 시각을 적어 그보다 먼저 시작한 턴만 멈춘다. 그래서 늦게 닿은 중지가 바로 다음에
 * 보낸 턴을 멈추지 않는다.
 */
const TURN_STOP_TTL_SECONDS = 900;

const stopKey = (subject: string): string => `agent:turn-stop:${subject}`;
const TURN_PREFIX = 'turn:';

/**
 * 사용자가 누른 중지를 남긴다. 연결이 끊긴 턴은 서버에서 계속 돌기 때문에(이어 받기), 스트림을 끊는 것만으로는
 * 멈추지 않는다 — 턴이 이 표시를 읽고 스스로 멈춘다. 다른 인스턴스가 턴을 돌릴 수 있어 Redis에 둔다.
 * 저장에 실패하면 `false`(턴은 끝까지 돌고, 사용자 화면은 이미 멈춰 있다).
 */
export async function requestTurnStop(
    subject: string,
    target: { readonly turnStartedAt: number } | { readonly now: number }
): Promise<boolean> {
    const redis = getRedisClient();
    if (redis === null) return false;
    const value =
        'turnStartedAt' in target
            ? `${TURN_PREFIX}${target.turnStartedAt}`
            : String(target.now);
    try {
        await redis.set(stopKey(subject), value, {
            ex: TURN_STOP_TTL_SECONDS,
        });
        return true;
    } catch (error) {
        console.warn(
            '[agent] turn stop save failed',
            redactDbErrorForLog(error)
        );
        return false;
    }
}

/**
 * `startedAt`(ms)에 시작한 턴에 중지가 걸렸는가. 표시가 다른 턴을 가리키거나, 시각만 적힌 표시가 그 턴보다 먼저
 * 남은 것이면 거짓.
 * 읽기 실패도 거짓이다 — 중지를 못 읽었다고 턴을 죽이지 않는다.
 */
export async function isTurnStopRequested(
    subject: string,
    startedAt: number
): Promise<boolean> {
    const redis = getRedisClient();
    if (redis === null) return false;
    try {
        const value = await redis.get<string | number>(stopKey(subject));
        if (value === null || value === undefined) return false;
        const text = String(value);
        return text.startsWith(TURN_PREFIX)
            ? Number(text.slice(TURN_PREFIX.length)) === startedAt
            : Number(text) >= startedAt;
    } catch (error) {
        console.warn(
            '[agent] turn stop read failed',
            redactDbErrorForLog(error)
        );
        return false;
    }
}
