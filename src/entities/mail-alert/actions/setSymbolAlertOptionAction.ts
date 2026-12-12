'use server';

import { readLinkAuth } from '../lib/linkAuth';
import { isMailAlertLaunched } from '../lib/mailAlertConstants';
import type { MailAlertLinkAuth, SymbolAlertOptionResult } from '../model';
import { createMailAlertDeps } from '../server/createMailAlertDeps';
import { guardMailAlertAction } from '../server/guardMailAlertAction';
import { setSymbolAlertOptionFlow } from '../server/mailAlertFlows';

const UNAVAILABLE: SymbolAlertOptionResult = { status: 'unavailable' };

/**
 * 종목 알림의 세부 선택 하나를 켜거나 끈다(`{ symbol, part, value, on }`): `part`가 `signals`면 `value`는 범주(추세, 가격대,
 * 매매 계획, 매수 신호, 매도 신호), `fearGreed`면 받을 공포 탐욕 구간이다. 소유자는 세션, 메일 속 서명 링크(`link`), 쿠키
 * 순으로 서버가 정하고, 링크로는 끄기만 된다.
 */
export async function setSymbolAlertOptionAction(
    input: unknown,
    link?: MailAlertLinkAuth
): Promise<SymbolAlertOptionResult> {
    if (!isMailAlertLaunched()) return UNAVAILABLE;
    return guardMailAlertAction(
        '[setSymbolAlertOptionAction] failed:',
        UNAVAILABLE,
        async () =>
            setSymbolAlertOptionFlow(
                await createMailAlertDeps(),
                input,
                readLinkAuth(link)
            )
    );
}
