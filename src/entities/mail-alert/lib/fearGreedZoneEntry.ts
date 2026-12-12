import {
    computeLabelTransitions,
    findExtremeZoneEntryOn,
    type FearGreedReading,
} from '@y0ngha/siglens-core';
import type { MailAlertSymbolFearGreedEntry } from './planMailAlertItems';

/**
 * 한 종목 또는 한 시장의 일별 공포·탐욕 기록에서 `sessionDate` 세션에 **새로 들어선 구간**을 찾는다. 들어선 구간이 없으면 `null`이다.
 *
 * - 극단 구간(극단적 공포, 극단적 탐욕)은 코어 `findExtremeZoneEntryOn` 그대로다. 20거래일 안의 재진입은 같은 구간의
 *   연장이라 진입이 아니고, 머무는 동안에도 진입이 아니다. 지금까지 보낸 판정과 같은 결과다.
 * - 그 밖의 구간(공포, 중립, 탐욕)은 그 세션에 라벨이 바뀌어 그 구간이 된 경우만이다(코어 `computeLabelTransitions`).
 *   구간에 머무는 동안은 라벨이 바뀌지 않으므로 반복하지 않는다. 극단 구간에서 한 칸 내려오는 것(극단적 공포 → 공포)도 그
 *   구간에 들어선 것이다.
 *
 * 같은 날짜가 두 번 나오는 기록은 어느 줄인지 알 수 없어 `findExtremeZoneEntryOn`처럼 닫힌 채(`null`)로 둔다. 점수가 없거나
 * 유한하지 않으면 줄에 점수를 쓸 수 없어 `null`이다.
 */
export function findFearGreedZoneEntryOn(
    history: readonly FearGreedReading[],
    sessionDate: string
): MailAlertSymbolFearGreedEntry | null {
    const extreme = findExtremeZoneEntryOn(history, sessionDate);
    if (extreme !== null) {
        return { zone: extreme.zone, date: extreme.date, score: extreme.score };
    }
    const sessions = history.filter(point => point.date === sessionDate);
    const point = sessions.length === 1 ? sessions[0] : undefined;
    // 극단 구간의 세션은 위 코어 판정이 이미 답했다(머무름·연장은 진입이 아니다). 아래 라벨 바뀜 판정으로 되살리지 않는다.
    if (
        point === undefined ||
        point.label === 'EXTREME_FEAR' ||
        point.label === 'EXTREME_GREED' ||
        // Stryker disable next-line ConditionalExpression: 결과가 같음 — 숫자가 아닌 점수는 바로 아래 `Number.isFinite`가 같이 걸러 `null`이 된다(타입 좁히기용이다)
        typeof point.score !== 'number' ||
        !Number.isFinite(point.score)
    ) {
        return null;
    }
    const entered = computeLabelTransitions(history, history.length).find(
        transition => transition.date === sessionDate
    );
    return entered === undefined
        ? null
        : { zone: entered.to, date: point.date, score: point.score };
}
