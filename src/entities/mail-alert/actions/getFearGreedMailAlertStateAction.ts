'use server';

import { isMailAlertLaunched } from '../lib/mailAlertConstants';
import type { FearGreedMailAlertState } from '../model';
import { createMailAlertDeps } from '../server/createMailAlertDeps';
import { guardMailAlertAction } from '../server/guardMailAlertAction';
import { getFearGreedMailAlertState } from '../server/mailAlertFlows';

const UNAVAILABLE: FearGreedMailAlertState = { status: 'unavailable' };

/**
 * 공포 탐욕 알림 패널이 읽는 시장별 상태(`{ markets }`). 공개 전에는 아무것도 읽지 않고 `unavailable`이다. 소유자는 서버가
 * 세션·쿠키로 정한다.
 */
export async function getFearGreedMailAlertStateAction(
    input: unknown
): Promise<FearGreedMailAlertState> {
    if (!isMailAlertLaunched()) return UNAVAILABLE;
    return guardMailAlertAction(
        '[getFearGreedMailAlertStateAction] failed:',
        UNAVAILABLE,
        async () =>
            getFearGreedMailAlertState(await createMailAlertDeps(), input)
    );
}
