'use server';

import { isMailAlertLaunched } from '../lib/mailAlertConstants';
import type { MailAlertChangeResult } from '../model';
import { createMailAlertDeps } from '../server/createMailAlertDeps';
import { guardMailAlertAction } from '../server/guardMailAlertAction';
import { setMailAlertIncludePortfolioFlow } from '../server/mailAlertFlows';

const UNAVAILABLE: MailAlertChangeResult = { status: 'unavailable' };

/** 보유종목과 관심종목 전체의 달라진 점을 받을지(회원 전용). 받는 항목이 없던 회원이 켜면 구독자 행을 만든다. */
export async function setMailAlertIncludePortfolioAction(
    value: boolean
): Promise<MailAlertChangeResult> {
    if (!isMailAlertLaunched()) return UNAVAILABLE;
    return guardMailAlertAction(
        '[setMailAlertIncludePortfolioAction] failed:',
        UNAVAILABLE,
        async () =>
            setMailAlertIncludePortfolioFlow(
                await createMailAlertDeps(),
                value === true
            )
    );
}
