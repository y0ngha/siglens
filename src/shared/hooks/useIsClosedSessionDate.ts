'use client';

import { useCallback, useSyncExternalStore } from 'react';
import { closedSessionDateAt } from '@/shared/api/market/usCloseWindow';
import { MS_PER_SECOND } from '@/shared/config/time';

/** 마감·개장 경계를 놓치지 않을 만큼 촘촘하되, 재렌더는 값이 바뀔 때만 일어난다(스냅샷이 불리언). */
const POLL_MS = 30 * MS_PER_SECOND;

function subscribe(onChange: () => void): () => void {
    const timer = setInterval(onChange, POLL_MS);
    return () => clearInterval(timer);
}

/**
 * 지금이 미국 증시 "마감 뒤 ~ 다음 개장 전"이고, 그 구간을 연 세션이 `sessionDate`인가.
 *
 * `/market`은 ISR이라 서버가 렌더한 HTML은 재생성 주기(5분)만큼, 방문이 없으면 그보다 오래 묵는다. 이 판정을 서버에서 하면 마감·개장 경계가 캐시에
 * 굳으므로 **클라이언트 시계**로 한다. 서버 렌더와 하이드레이션 렌더는 `serverInitial`(페이지가 재생성될 때의
 * 판정, 기본 `false`)이고, 마운트 뒤 실제 시각으로 한 번 맞춰진다. 재생성 시각과 방문 시각이 같은 구간이면
 * 하이드레이션 뒤에 바뀌는 게 없어 화면이 움직이지 않고, 경계를 넘긴 캐시일 때만 한 번 바뀐다. 열어 둔 탭도
 * 경계를 넘으면 `POLL_MS` 안에 바뀐다.
 */
export function useIsClosedSessionDate(
    sessionDate: string,
    serverInitial = false
): boolean {
    const getSnapshot = useCallback(
        () => closedSessionDateAt(new Date()) === sessionDate,
        [sessionDate]
    );
    const getServerSnapshot = useCallback(() => serverInitial, [serverInitial]);
    return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
