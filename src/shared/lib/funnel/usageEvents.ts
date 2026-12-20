import { PRIVACY_POLICY_V19_EFFECTIVE_AT } from '@/shared/config/privacyPolicyV19';
import type { FunnelEvent, FunnelPath } from './funnelEvents';
import { trackFunnelEvent } from './trackFunnelEvent';

/**
 * `now`(ms)에 방침 v19가 적은 이용 행태 기록(`analysis_seen`·`path_clicked`)을 보내도 되는가. 코드 상수라 방침보다
 * 먼저 켜질 수 없다. 기존 퍼널 이벤트는 이 판정을 거치지 않는다.
 */
export function isUsageEventsEffective(now: number): boolean {
    return now >= Date.parse(PRIVACY_POLICY_V19_EFFECTIVE_AT);
}

/** 방침 v19가 새로 적은 이용 행태 이벤트. 시행 전에는 클라이언트가 보내지 않고, 수집 라우트도 받지 않는다. */
const USAGE_EVENTS: ReadonlySet<FunnelEvent> = new Set<FunnelEvent>([
    'analysis_seen',
    'path_clicked',
]);

/**
 * 이 이벤트를 `now`(ms)에 기록해도 되는가. v19 이전부터 있던 퍼널 이벤트는 늘 참이다. 수집 라우트가 서버 시각으로
 * 다시 판정한다 — 기기 시계가 틀렸거나 손으로 만든 요청이 방침보다 먼저 기록되지 않게 한다.
 */
export function isEventRecordable(event: FunnelEvent, now: number): boolean {
    return !USAGE_EVENTS.has(event) || isUsageEventsEffective(now);
}

/** 클릭 이벤트에서 판정에 쓰는 부분. React 합성 이벤트와 DOM 이벤트가 둘 다 맞는다. */
interface PathClickEvent {
    readonly isTrusted: boolean;
    readonly target: EventTarget | null;
    readonly currentTarget: EventTarget | null;
}

/**
 * 화면 사이를 잇는 링크 클릭을 `path_clicked`로 보낸다. 링크(`a[href]`)에 직접 단 `onClick`과, 링크 묶음을 감싼
 * `FunnelPathArea`가 같은 판정을 쓴다.
 *
 * - 스크립트가 만든 클릭(`isTrusted === false`)은 버린다. 클릭은 사건이라 중복 억제는 없다.
 * - 리스너를 단 요소(`currentTarget`) 안의 `a[href]`를 누른 클릭만 센다 — 묶음 안의 빈 곳이나 글자를 누른 것은
 *   이동이 아니다.
 * - 방침 v19 시행 전에는 보내지 않는다.
 */
export function trackPathClick(
    path: FunnelPath,
    event: PathClickEvent,
    now: number = Date.now()
): void {
    if (!event.isTrusted || !isUsageEventsEffective(now)) return;
    const { target, currentTarget } = event;
    if (!(target instanceof Element) || !(currentTarget instanceof Node))
        return;
    // 링크 밖 클릭이면 `closest`가 `null`이고 `contains(null)`은 거짓이라 여기서 함께 걸러진다.
    if (!currentTarget.contains(target.closest('a[href]'))) return;
    trackFunnelEvent('path_clicked', { path });
}
