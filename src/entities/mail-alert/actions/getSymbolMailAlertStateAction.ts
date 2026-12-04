'use server';

import { isMailAlertLaunched } from '../lib/mailAlertConstants';
import type { SymbolMailAlertState } from '../model';
import { createMailAlertDeps } from '../server/createMailAlertDeps';
import { guardMailAlertAction } from '../server/guardMailAlertAction';
import { getSymbolMailAlertState } from '../server/mailAlertFlows';

const UNAVAILABLE: SymbolMailAlertState = { status: 'unavailable' };

/**
 * 종목 화면의 알림 버튼과 패널이 읽는 이 종목의 상태(추세·신호, 공포 탐욕이 켜져 있는지). 공개 전에는 아무것도
 * 읽지 않고 `unavailable`이다. 소유자는 서버가 세션·쿠키로 정한다.
 */
export async function getSymbolMailAlertStateAction(
    symbolInput: unknown
): Promise<SymbolMailAlertState> {
    if (!isMailAlertLaunched()) return UNAVAILABLE;
    return guardMailAlertAction(
        '[getSymbolMailAlertStateAction] failed:',
        UNAVAILABLE,
        async () =>
            getSymbolMailAlertState(await createMailAlertDeps(), symbolInput)
    );
}
